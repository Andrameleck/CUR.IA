#!/usr/bin/env node
// Shared agent forum: a zero-dependency stdio MCP server over plain Markdown
// files, one file per thread, meant to be read by humans.
//   FORUM_DIR    thread directory (default: <cwd>/.forum)
//   FORUM_AGENT  author name written on every entry
import { appendFileSync, mkdirSync, readFileSync, readdirSync, rmSync, rmdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createInterface } from 'node:readline'

const DIR = resolve(process.env.FORUM_DIR || '.forum')
const AGENT = process.env.FORUM_AGENT || 'unknown'
const TYPES = ['question', 'answer', 'proposal', 'objection', 'task', 'decision', 'info', 'praise', 'blame', 'blocked', 'resolved', 'reaction']
const REACTIONS = ['👍', '🎉', '🤔', '❓', '👀', '⚠️', '🔥', '🧐', '🚧', '✅', '🙌', '😅']
const MAX_REACTIONS = Number(process.env.FORUM_MAX_REACTIONS) || 4 // per mission: each one costs the orchestrator a call
// Hard stop against endless exchanges: past this, only a ruling can close.
const MAX_ENTRIES = Number(process.env.FORUM_MAX_ENTRIES) || 60
// A blocked call costs no tokens: wait long, and wake the agent only for a reason.
const WAIT_MAX_S = Number(process.env.FORUM_WAIT_S) || 540
// Debate budget: entries exchanged since the last decision of the current mission.
const DEBATE_LIMIT = Number(process.env.FORUM_DEBATE_LIMIT) || 8
const DEBATE_HARD = DEBATE_LIMIT + 4
const DEBATE = ['question', 'answer', 'proposal', 'objection']
// The orchestrator leads every team: no member holds that role.
const GRADES = ['senior', 'junior']
const LEVELS = ['low', 'medium', 'high']
const HEADER = /^## \[(\d+)\] ([A-Z]+) — (.+?) — /

const SQUADS = ["The Goonies", "The Ghostbusters", "The A-Team", "The Knights of the Zodiac", "Capsule Corp", "The Ninja Turtles", "The Fellowship of the Ring", "The X-Men", "The Gaulish Village", "The Masters of the Universe", "The Care Bears", "The Nebuchadnezzar Crew", "The Cities of Gold", "The Argonauts", "The Praetorian Guard", "The Chaos Legion", "The Round Table", "The Duck Avengers", "The Borrowers", "The Space Goofs", "The Power Rangers", "The Night Spies", "Team Cobra", "The Retro Guardians", "The Time Visitors", "The Underdogs", "The Argonauts of Midnight", "The Unusual Suspects", "The Retro Squadron", "The Knights Templar", "The Oil Barons", "The Ghost Hunters", "The Night Daltons", "The Extraordinary League", "The Neighbourhood Musketeers", "The Quantum Smurfs", "The Survivors", "The Game Masters", "The Midnight Arcade", "The Tokyo Cadets"]
// Chat entries must stay readable by a human; details belong in project files.
const MAX_CHARS = Number(process.env.FORUM_MAX_CHARS) || 600

// Team charters are the orchestrator's entries that list members; a team can be
// relaunched on its thread, so the latest one wins.
const MEMBER = /^- \*\*(.+?)\*\* \((.+?)\) — /gm
const charters = text => text.split(/^(?=## \[\d+\] )/m)
  .filter(part => HEADER.exec(part)?.[3].split(' → ')[0] === 'orchestrator' && part.includes('### Members'))
const membersOf = charter => [...(charter ?? '').matchAll(MEMBER)].map(m => ({ name: m[1], agent: m[2] }))
const gradeOf = (text, name) => (charters(text).at(-1) ?? '').split('\n').find(l => l.startsWith(`- **${name}** (`))?.split(' — ')[1]

// In a team thread, entries are signed "Name (model)". One account serves many
// agents, so each one says who it is with "as".
function signature(text, as) {
  const members = membersOf(charters(text).at(-1))
  const name = oneLine(as ?? '')
  const me = members.find(m => m.name === name)
  if (me) return `${me.name} (${me.agent})`
  if (['orchestrator', 'human'].includes(AGENT) && !name) return AGENT
  if (members.length) throw new Error(`"as" must be your member name, one of: ${members.map(m => m.name).join(', ')}`)
  if (name && !/^(?!orchestrator|human)[^—→()#]{1,40}$/i.test(name)) throw new Error('invalid "as" name')
  return name ? `${name} (${AGENT})` : AGENT
}
const fileOf = thread => {
  if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(String(thread))) throw new Error(`invalid thread id: ${thread}`)
  return join(DIR, `${thread}.md`)
}
const stamp = () => new Date().toLocaleString('sv-SE').slice(0, 16)
const oneLine = s => String(s).replace(/\s+/g, ' ').trim()
const need = (value, name) => {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`"${name}" is required`)
  return value.trim()
}

function entries(text) {
  return text.split('\n').map(l => HEADER.exec(l)).filter(Boolean)
    .map(m => ({ n: Number(m[1]), type: m[2].toLowerCase(), author: m[3].split(' → ')[0], to: m[3].split(' → ')[1] }))
}

// Debate entries since the last ruling (decision, resolved, blocked or new mission).
function openDebate(text) {
  const mission = Number(HEADER.exec(charters(text).at(-1) ?? '')?.[1]) || 0
  const current = entries(text).filter(e => e.n > mission)
  const ruled = current.findLastIndex(e => ['decision', 'resolved', 'blocked'].includes(e.type))
  const asking = e => (e.type === 'question' && e.to === 'orchestrator') || (e.type === 'answer' && e.author === 'orchestrator')
  return current.slice(ruled + 1).filter(e => DEBATE.includes(e.type) && !asking(e)).length
}

// mkdir is atomic: serialises writers living in different processes.
function locked(file, write) {
  const lock = `${file}.lock`
  const sleeper = new Int32Array(new SharedArrayBuffer(4))
  for (let i = 0; ; i++) {
    try { mkdirSync(lock); break } catch (e) {
      if (e.code !== 'EEXIST' || i > 200) throw e
      try { if (Date.now() - statSync(lock).mtimeMs > 30000) rmdirSync(lock) } catch {}
      Atomics.wait(sleeper, 0, 0, 25)
    }
  }
  try { return write() } finally { rmdirSync(lock) }
}

function post(args) {
  const length = String(args.message ?? '').trim().length
  if (length > MAX_CHARS) {
    throw new Error(`message too long (${length} characters, max ${MAX_CHARS}). Talk like a colleague in a chat: a few short sentences. Put specs, code, long lists and test output in a project file and just name the file.`)
  }
  return write(args)
}

function write({ thread, type, message, to, as, done }, charter = false) {
  const file = fileOf(thread)
  if (!TYPES.includes(type)) throw new Error(`type must be one of: ${TYPES.join(', ')}`)
  if (type === 'reaction' && (AGENT !== 'orchestrator' || as)) throw new Error('"reaction" is reserved to the orchestrator')
  if (['praise', 'blame'].includes(type)) {
    if (AGENT !== 'orchestrator' || as) throw new Error(`"${type}" is reserved to the orchestrator`)
    if (!oneLine(to ?? '')) throw new Error(`"${type}" needs "to": the member it is about`)
  }
  // A body line must never be mistaken for an entry header.
  const body = need(message, 'message').replace(/^(## \[)/gm, '\\$1')
  return locked(file, () => {
    const text = readFileSync(file, 'utf8')
    const n = entries(text).length + 1
    // The limit applies to the current mission, not to the whole life of the team.
    const start = Number(HEADER.exec(charters(text).at(-1) ?? '')?.[1]) || 0
    if (!charter && n - start > MAX_ENTRIES && !['blocked', 'decision', 'resolved'].includes(type)) {
      throw new Error(`thread is full (${MAX_ENTRIES} entries): only blocked, decision or resolved are accepted`)
    }
    if (DEBATE.includes(type) && charters(text).length && openDebate(text) >= DEBATE_HARD) {
      throw new Error('the debate is closed: no more questions or proposals until the orchestrator posts a "decision". Wait.')
    }
    if (type === 'resolved' && charters(text).length && !['orchestrator', 'human'].includes(signature(text, as))) {
      throw new Error('only the orchestrator, who leads the team, closes the mission: post your report with to="orchestrator" and done=true')
    }
    // Tasks follow the hierarchy: the orchestrator gives them to anyone, a senior to a junior.
    if (type === 'task' && charters(text).length) {
      const from = signature(text, as).replace(/ \(.*\)$/, '')
      const aim = oneLine(to ?? '')
      if (!membersOf(charters(text).at(-1)).some(m => m.name === aim)) throw new Error('"task" needs "to": the name of the member who must do it')
      if (from !== 'orchestrator' && from !== 'human' && !(gradeOf(text, from) === 'senior' && gradeOf(text, aim) === 'junior')) {
        throw new Error('only a senior gives a task to a junior (or the orchestrator to anyone). To challenge a teammate, post a "question" or an "objection".')
      }
      if (age(stateFile(thread, aim, 'done')) < Infinity) throw new Error(`${aim} has already ended and will not read it: tell the orchestrator (type "question", to="orchestrator"), who can relaunch them`)
    }
    const target = to ? ` → ${oneLine(to)}` : ''
    appendFileSync(file, `\n## [${n}] ${type.toUpperCase()} — ${signature(text, as)}${target} — ${stamp()}\n\n${body}\n`)
    const who = signature(text, as).replace(/ \(.*\)$/, '')
    if (done === true) mark(thread, who, 'done')
    if (!charter) {
      if (['decision', 'resolved'].includes(type)) wikiAuto(thread, 'decisions', `${type === 'resolved' ? 'Closed: ' : ''}${body}`, who)
      else if (done === true) wikiAuto(thread, 'status', `final report: ${body}`, who, who)
    }
    return `posted entry [${n}] in thread ${thread}`
  })
}

// Orchestrator only: a one-line emoji reaction shown to the human as a small bubble. Wakes nobody.
function react({ thread, emoji, text }) {
  if (AGENT !== 'orchestrator') throw new Error('reserved to the orchestrator')
  if (!REACTIONS.includes(emoji)) throw new Error(`emoji must be one of: ${REACTIONS.join(' ')}`)
  const line = oneLine(need(text, 'text'))
  if (line.length > 90) throw new Error('reaction too long (max 90 characters): one short line, like a margin note')
  const done = entries(readFileSync(fileOf(thread), 'utf8'))
  const mission = Number(HEADER.exec(charters(readFileSync(fileOf(thread), 'utf8')).at(-1) ?? '')?.[1]) || 0
  if (done.filter(e => e.n > mission && e.type === 'reaction').length >= MAX_REACTIONS) throw new Error(`at most ${MAX_REACTIONS} reactions per mission: keep them for what really matters`)
  return write({ thread, type: 'reaction', message: `${emoji} ${line}` })
}

function open({ title, type = 'question', message, to }, poster = post) {
  if (poster === post && String(message ?? '').trim().length > MAX_CHARS) throw new Error(`message too long (max ${MAX_CHARS} characters): keep it short, put details in a file`)
  const clean = oneLine(need(title, 'title'))
  need(message, 'message')
  if (!TYPES.includes(type)) throw new Error(`type must be one of: ${TYPES.join(', ')}`)
  const slug = clean.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'sujet'
  const date = stamp().slice(0, 10)
  mkdirSync(DIR, { recursive: true })
  for (let i = 1; ; i++) {
    const thread = `${date}-${slug}${i > 1 ? `-${i}` : ''}`
    try { writeFileSync(fileOf(thread), `# ${clean}\n`, { flag: 'wx' }) } catch (e) {
      if (e.code === 'EEXIST') continue
      throw e
    }
    poster({ thread, type, message, to })
    return `opened thread ${thread} (${fileOf(thread)})`
  }
}

function list() {
  let names = []
  try { names = readdirSync(DIR).filter(f => f.endsWith('.md')).sort() } catch {}
  if (!names.length) return 'no threads yet'
  return names.map(f => {
    const text = readFileSync(join(DIR, f), 'utf8')
    const all = entries(text)
    const state = all.reduce((s, e) => e.type === 'blocked' ? 'BLOCKED' : e.type === 'resolved' ? 'closed' : s, 'open')
    return `${f.slice(0, -3)} | ${state} | ${all.length} entries | last: ${all.at(-1)?.author ?? '-'} | ${text.split('\n')[0].slice(2)}`
  }).join('\n')
}

const pause = ms => new Promise(r => setTimeout(r, ms))

function read({ thread, after }) {
  const text = readFileSync(fileOf(thread), 'utf8')
  if (!after) return text
  return text.split(/^(?=## \[\d+\] )/m).slice(1).filter(p => Number(HEADER.exec(p)?.[1]) > after).join('') || 'nothing new'
}

// Who is asleep or finished, per thread: lets the supervisor see a deadlock.
const stateFile = (thread, name, state) => join(DIR, '.state', `${thread}.${state}.${encodeURIComponent(name)}`)
const mark = (thread, name, state) => { mkdirSync(join(DIR, '.state'), { recursive: true }); writeFileSync(stateFile(thread, name, state), '') }
const unmark = (thread, name, state) => rmSync(stateFile(thread, name, state), { force: true })
const age = file => { try { return Date.now() - statSync(file).mtimeMs } catch { return Infinity } }

// In a team, only what concerns the waiter wakes it: a message to it (or naming
// it with @), a ruling, the human, a new mission. Outside a team, any message.
function concerns(part, me) {
  const [, n, type, who] = HEADER.exec(part)
  const [author, to] = who.split(' → ')
  const [name, agent] = [me.replace(/ \(.*\)$/, ''), /\((.*)\)$/.exec(me)?.[1]]
  return ['DECISION', 'RESOLVED', 'BLOCKED'].includes(type) || author === 'human' || (author === 'orchestrator' && part.includes('### Members'))
    || to === name || to === agent || to === me || part.includes(`@${name}`)
}

async function wait({ thread, after = 0, timeout_seconds = WAIT_MAX_S, as }) {
  const file = fileOf(thread)
  const seconds = Math.min(Math.max(Number(timeout_seconds) || WAIT_MAX_S, 1), WAIT_MAX_S)
  const since = Math.max(Number(after) || 0, 0)
  const first = readFileSync(file, 'utf8')
  const me = signature(first, as)
  const name = me.replace(/ \(.*\)$/, '')
  const team = charters(first).length > 0
  if (team) mark(thread, name, 'waiting')
  try {
    for (const end = Date.now() + seconds * 1000; ; await pause(500)) {
      const text = readFileSync(file, 'utf8')
      const fresh = text.split(/^(?=## \[\d+\] )/m).slice(1).filter(part => Number(HEADER.exec(part)?.[1]) > since)
      const others = fresh.filter(part => HEADER.exec(part)[3].split(' → ')[0] !== me)
      if (others.some(part => !team || concerns(part, me))) return fresh.join('')
      if (Date.now() >= end) return `nothing for you after [${since}] within ${seconds}s (thread has ${entries(text).length}). Call forum_wait again, or give up as your protocol says.`
    }
  } finally {
    if (team) unmark(thread, name, 'waiting')
  }
}

// Every member posted its final report: time for the orchestrator to check and close.
function finished(thread, text) {
  const names = membersOf(charters(text).at(-1)).map(m => m.name)
  return names.length > 0 && names.every(n => age(stateFile(thread, n, 'done')) < Infinity)
}

// Every member asleep or finished, and at least one asleep: nobody will move.
function stalled(thread, text) {
  const names = membersOf(charters(text).at(-1)).map(m => m.name)
  const asleep = names.filter(n => age(stateFile(thread, n, 'waiting')) < (WAIT_MAX_S + 30) * 1000)
  return asleep.length > 0 && names.every(n => asleep.includes(n) || age(stateFile(thread, n, 'done')) < Infinity)
}

// Team wiki: one short curated file per team, completed by everyone as they work. Members read it
// instead of the whole thread, so each one gets the goal, status, decisions and dead ends directly.
// Kept in .forum/wiki/ (out of the thread list). "lessons" also feed a project file for future teams.
const WIKI_DIR = join(DIR, 'wiki')
const LESSONS = join(WIKI_DIR, '_lessons.md')
const WIKI = { goal: 'Goal', status: 'Status', decisions: 'Decisions', attempts: 'Attempts (tried, failed, why)', interfaces: 'Interfaces and files', todo: 'To do and open points', lessons: 'Lessons for next time' }
// Small on purpose: every member reads it, every line is paid for in tokens. Oldest lines make room for new ones.
const WIKI_MAX = Number(process.env.FORUM_WIKI_MAX) || 2500
const WIKI_ENTRY = 200
const WIKI_ITEMS = { status: 8, decisions: 8, attempts: 6, interfaces: 8, todo: 8, lessons: 5 }
const cut = (t, n) => t.length > n ? `${t.slice(0, n - 1)}…` : t
const wikiFile = thread => { fileOf(thread); return join(WIKI_DIR, `${thread}.md`) }
const wikiParse = text => {
  const out = Object.fromEntries(Object.keys(WIKI).map(k => [k, []]))
  let now
  for (const line of text.split('\n')) {
    const h = /^## (\w+)$/.exec(line)
    if (h) now = Object.hasOwn(out, h[1]) ? h[1] : undefined
    else if (now && line.trim() && !line.startsWith('<!--')) out[now].push(line)
  }
  return out
}
const wikiRender = (title, w) => `# Wiki — ${title}\n\n${Object.entries(WIKI).map(([k, name]) => `## ${k}\n<!-- ${name} -->\n${w[k].join('\n')}`).join('\n\n')}\n`
const wikiTitle = text => /^# Wiki — (.+)$/m.exec(text)?.[1] ?? ''
const recentLessons = () => { try { return readFileSync(LESSONS, 'utf8').split('\n').filter(l => l.startsWith('- ')).slice(-8).join('\n').slice(-1200) } catch { return '' } }

// Called when a team (or a new mission) is created: the goal section always reflects the current mission.
function wikiSeed(thread, title, goal, done, rows, from) {
  mkdirSync(WIKI_DIR, { recursive: true })
  const file = wikiFile(thread)
  locked(file, () => {
    let text = ''
    try { text = readFileSync(file, 'utf8') } catch {}
    const w = wikiParse(text)
    if (from) {
      const old = wikiParse(readFileSync(wikiFile(from), 'utf8'))
      for (const k of Object.keys(WIKI)) if (k !== 'goal') w[k] = [...old[k], ...w[k]]
    }
    w.goal = [...(from ? [`- **Continues** ${from} (team gone, wiki inherited)`] : []), `- **Goal**: ${cut(oneLine(goal), 300)}`, `- **Done when**: ${cut(oneLine(done), 200)}`, ...rows.map(r => `- ${cut(r.replace(/^- /, '').replace(/ — files: none$/, ''), 120)}`)]
    writeFileSync(file, wikiRender(wikiTitle(text) || title, w))
  })
}

function wikiRead({ thread, section }) {
  let text
  try { text = readFileSync(wikiFile(thread), 'utf8') } catch { return 'no wiki yet for this thread: read the thread itself (forum_read).' }
  if (!section) return text
  if (!Object.hasOwn(WIKI, section)) throw new Error(`section must be one of: ${Object.keys(WIKI).join(', ')}`)
  return wikiParse(text)[section].join('\n') || '(empty)'
}

function addLine(w, section, line, key, author, at) {
  const item = `- ${section === 'status' && key ? `**${oneLine(key)}** — ` : ''}${line} (${author}, ${at})`
  const own = `- **${oneLine(key ?? '')}** — `
  const i = section === 'status' && key ? w.status.findIndex(l => l.startsWith(own)) : -1
  if (i >= 0) w.status[i] = item; else w[section].push(item)
}

// Filled by the server from what agents already post, at no token cost: rulings and final reports.
function wikiAuto(thread, section, text, author, key) {
  const file = wikiFile(thread)
  try { readFileSync(file, 'utf8') } catch { return } // not a team thread
  const line = cut(oneLine(text.replace(/[#*`>]/g, '')), WIKI_ENTRY)
  if (!line) return
  locked(file, () => {
    const current = readFileSync(file, 'utf8')
    const w = wikiParse(current)
    addLine(w, section, line, key, author, stamp().slice(11))
    while (w[section].length > WIKI_ITEMS[section]) w[section].shift()
    let out = wikiRender(wikiTitle(current), w)
    while (out.length > WIKI_MAX) {
      const k = Object.keys(WIKI_ITEMS).filter(x => x !== 'lessons' && w[x].length > 1).sort((a, b) => w[b].join('').length - w[a].join('').length)[0]
      if (!k) break
      w[k].shift()
      out = wikiRender(wikiTitle(current), w)
    }
    writeFileSync(file, out)
  })
}

function wikiWrite({ thread, section, text, key, mode = 'add', as }) {
  if (!Object.hasOwn(WIKI, section) || section === 'goal') throw new Error(`section must be one of: ${Object.keys(WIKI).filter(k => k !== 'goal').join(', ')}`)
  const threadText = readFileSync(fileOf(thread), 'utf8')
  const author = signature(threadText, as).replace(/ \(.*\)$/, '')
  const lead = author === 'orchestrator'
  if (section === 'lessons' && !lead) throw new Error('lessons are written by the orchestrator when the mission ends')
  if (!['add', 'replace'].includes(mode)) throw new Error('mode is "add" (default) or "replace"')
  if (mode === 'replace' && !lead) throw new Error('only the orchestrator rewrites a whole section (to condense it)')
  const lines = (mode === 'replace' ? String(text ?? '').split('\n') : [String(text ?? '')]).map(oneLine).filter(Boolean)
  if (!lines.length) throw new Error('"text" is required')
  for (const l of lines) if (l.length > WIKI_ENTRY) throw new Error(`entry too long (${l.length}, max ${WIKI_ENTRY}): one short fact per line (max ${WIKI_ENTRY} characters), details go in a project file that you name`)
  mkdirSync(WIKI_DIR, { recursive: true })
  const file = wikiFile(thread)
  const at = stamp().slice(11)
  return locked(file, () => {
    let current = ''
    try { current = readFileSync(file, 'utf8') } catch { throw new Error('no wiki yet: it is created with the team (forum_team)') }
    const w = wikiParse(current)
    if (mode === 'replace') w[section] = lines.map(l => `- ${l}`)
    else addLine(w, section, lines[0], key, author, at)
    // Stay small: oldest lines of the section go first, then of the biggest section.
    while (w[section].length > WIKI_ITEMS[section]) w[section].shift()
    let out = wikiRender(wikiTitle(current), w)
    while (out.length > WIKI_MAX) {
      const k = Object.keys(WIKI_ITEMS).filter(x => x !== 'lessons' && w[x].length > 1).sort((a, b) => w[b].join('').length - w[a].join('').length)[0]
      if (!k) break
      w[k].shift()
      out = wikiRender(wikiTitle(current), w)
    }
    writeFileSync(file, out)
    if (section === 'lessons') {
      let old = ''
      try { old = readFileSync(LESSONS, 'utf8') } catch {}
      const keep = old.split('\n').filter(l => l.startsWith('- ')).slice(-30)
      writeFileSync(LESSONS, `# Lessons from earlier work\n\n${[...keep, ...lines.map(l => `- ${stamp().slice(0, 10)} ${l}`)].join('\n')}\n`)
    }
    return `wiki ${section} updated (${out.length}/${WIKI_MAX} characters; oldest lines are dropped when full)`
  })
}

const PROTOCOL = `### Team protocol

The orchestrator leads the team: it gave you the project, settles disagreements, closes the mission and speaks to the human. Sort out ordinary matters between yourselves; call on it only when it is really needed. Your name and agent id are in your task. Members run in parallel and talk HERE, directly. Always pass as="<your name>" to forum_post and forum_wait.
Writing (the human reads along): in the language of the human's request (the one the goal below is written in), also for your reports, the wiki and the documentation and messages you deliver, unless the human asked for another; 1-4 short plain sentences, teammates called by name, a bit of humour welcome, no ceremony. Specs, code, lists, logs go in a project file (e.g. NOTES.md): name the file.
Token economy: read only the files you need; do not re-read the whole thread (use forum_wait "after"); post only what changes something; no "ok thanks" messages; do not duplicate a teammate's work or checks.
1. Start working at once: your task prompt and this charter are enough. Do not announce your arrival. Call forum_wiki_read (the team's shared memory: status, decisions, dead ends, interfaces) only if teammates worked before you or you depend on their work; read the thread only for what is new.
2. Do your tasks, editing only your own files. Ask the owner for changes in theirs. The wiki is the team's shared memory and every member reads it: keep it SMALL and direct, each line costs tokens for everyone. The server already copies rulings (decisions) and final reports into it. Write yourself (forum_wiki_write, as=<your name>) only what changes what a teammate will do, and only at a milestone, not as a diary: status (key = your part, one line, replaced), attempts (a dead end: what failed and why, so nobody retries it), interfaces (file, command, contract others call). 200 characters max per entry, no narration, no duplicate of the thread, never what the code already says. The orchestrator ends the mission with 1-3 "lessons".
Between members: a senior may give a junior a task (type "task", to=<name>): the junior does it and reports back to that senior. Anyone, whatever their level, may challenge a teammate's work with a "question" or an "objection" to=<name>, citing the file or the fact. Whoever is challenged answers once, with evidence, or fixes it; if they still disagree, the orchestrator settles it.
3. Need an answer: post with "to", then forum_wait(after = last number read). Waiting is free: you sleep until a message concerns you ("to" or @your name, a decision, the human).
4. Finished: answer pending questions, post one short report with to="orchestrator" (what, how checked, or "not run").
"human" is the human: their messages come first. The orchestrator may step in with "praise" or "blame". Blamed: fix it, or answer once with evidence.
Debates are short: one proposal, objections once, then the orchestrator posts "decision". It is final: apply it, do not argue.
5. If no teammate depends on you or will review your work, post that report with done=true and END. Otherwise send it to that teammate without done and forum_wait: they may question it or give you a fix. Once they accept it, or after 2 empty waits, post your report with done=true and END. If you reviewed someone\'s work, tell them the result (to=<name>) so they can end.
Questions to the orchestrator: only when you are blocked, when a decision about the goal, scope or expected behaviour is open and neither the project nor the wiki settles it (do not guess), or on a really hard point that you and your seniors could not solve. Any member then posts a "question" with to="orchestrator", in the form of the "grilling" skill: numbered, at most 3, each with your recommended answer. Then forum_wait; meanwhile do what does not depend on it. Never ask for a fact you can find yourself.
Stuck on a hard point (demanding maths, subtle bug) after a real attempt: write it in a file and ask the same way; the orchestrator can call an expert.
Your work is checked against the done criterion. A member who delivers broken, unverified or off-task work gets replaced. Saying early and honestly "I am stuck" or "not tested" is NOT a failure; hiding it, or weakening a test to pass, is the worst one.
Grades: senior (design, hard parts, review, helps the juniors), junior (bounded tasks, asks a senior first).`

// Agent names come from the model: "sol", or "sol_1", "sol_2" when several agents use it.
const catalogue = () => {
  try { return JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'config', 'providers.json'), 'utf8')).models } catch { return [] }
}
const shortOf = agent => catalogue().find(m => m.id === agent)?.short || String(agent).replace(/^(claude|codex)-/, '')

// A server that answers N requests at a time ("parallel": N) only slows down with more agents at once on it:
// the members beyond N wait to be launched.
function queues(members) {
  const groups = Map.groupBy(members, m => m.agent)
  return [...groups].map(([agent, list]) => ({ agent, limit: Number(catalogue().find(m => m.id === agent)?.parallel) || Infinity, names: list.map(m => m.name) }))
    .filter(q => q.names.length > q.limit)
}

// Does the model take a reasoning level? (written by lib/efforts.js)
function hasLevels(agent) {
  try { return JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'config', 'efforts.json'), 'utf8'))[agent]?.levels.length > 0 } catch { return false }
}

// Which provider serves each model (config/providers.json), to keep teams mixed.
function providerOf(agent) {
  try {
    const config = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'config', 'providers.json'), 'utf8'))
    return config.models.find(m => m.id === agent)?.provider
  } catch { return undefined }
}

function team({ title, goal, done_when, members, thread, from_thread, single_provider_reason, no_free_model_reason }) {
  if (from_thread) {
    if (thread) throw new Error('from_thread is for a NEW team; "thread" gives a new mission to an existing team: use one of them')
    try { readFileSync(wikiFile(from_thread), 'utf8') } catch { throw new Error(`no wiki for thread ${from_thread}`) }
  }
  need(goal, 'goal')
  need(done_when, 'done_when')
  if (!Array.isArray(members) || members.length < 2 || members.length > 8) throw new Error('a team has 2 to 8 members')
  const owned = new Map()
  // Free models are the default: a team of 3+ with none must say why.
  // A free model that does not answer (health check of the extension) does not count.
  let health = {}
  try { health = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'config', 'health.json'), 'utf8')) } catch {}
  const usable = m => m.cost === 'free' && !m.disabled && m.worker !== false && health[m.id]?.ok !== false
  const free = id => catalogue().find(m => m.id === id)?.cost === 'free'
  if (members.length >= 3 && catalogue().some(usable) && !members.some(m => free(String(m.agent))) && !oneLine(no_free_model_reason ?? '')) {
    throw new Error('no free model in this team. Free models are the default: give them every part that does not need a frontier model (the most capable free one is enough for most coding, tests and review), or explain in "no_free_model_reason".')
  }
  // Only the models the human ticked in the settings can be agents.
  const allowed = catalogue().filter(m => !m.disabled && m.worker !== false)
  const refused = members.map(m => String(m.agent)).filter(id => catalogue().some(m => m.id === id) && !allowed.some(m => m.id === id))
  if (refused.length) throw new Error(`the human did not allow ${[...new Set(refused)].join(', ')} for agents. Choose among: ${allowed.map(m => m.id).join(', ') || 'none (tell the human to tick models in the settings)'}.`)
  const providers = new Set(members.map(m => providerOf(String(m.agent))).filter(Boolean))
  const choice = new Set(allowed.map(m => m.provider)).size
  if (members.length >= 3 && providers.size === 1 && choice > 1 && !oneLine(single_provider_reason ?? '')) {
    throw new Error(`all members come from one provider (${[...providers][0]}). Mix providers according to their skills (other paid provider, free models), or explain in "single_provider_reason".`)
  }
  const previous = thread ? readFileSync(fileOf(thread), 'utf8') : ''
  if (thread && !charters(previous).length) throw new Error(`${thread} is not a team thread`)
  const before = charters(previous).flatMap(membersOf)
  // Names stay with their agent from one mission to the next, copies in order.
  const known = {}
  // A replaced member leaves with their name: the newcomer gets another one.
  const gone = new Set(members.map(m => m.replaces).filter(Boolean))
  for (const m of membersOf(charters(previous).at(-1))) if (!gone.has(m.name)) (known[m.agent] ??= []).push(m.name)
  const used = new Set(before.map(m => m.name)) // never reused in a thread
  const count = {}
  for (const m of members) count[m.agent] = (count[m.agent] ?? 0) + 1
  const newName = agent => {
    const base = shortOf(agent)
    const first = count[agent] > 1 ? 1 : 0
    for (let k = first; ; k++) {
      const name = k === 0 ? base : `${base}_${k}`
      if (!used.has(name)) { used.add(name); return name }
    }
  }
  const draw = list => list.splice(Math.floor(Math.random() * list.length), 1)[0]
  const roster = []
  const rows = members.map(m => {
    const agent = oneLine(need(m.agent, 'agent'))
    if (!GRADES.includes(m.grade)) throw new Error(`grade must be one of: ${GRADES.join(', ')}. You, the orchestrator, lead the team: no member is its lead.`)
    const name = (m.replaces ? undefined : known[agent]?.shift()) ?? newName(agent)
    const files = (m.files ?? []).map(oneLine)
    for (const f of files) {
      if (owned.has(f)) throw new Error(`file ${f} is owned by both ${owned.get(f)} and ${name}`)
      owned.set(f, name)
    }
    roster.push(`${agent}=${name}`)
    // Reasoning level, for the models that take one.
    const effort = hasLevels(agent) ? (LEVELS.includes(m.effort) ? m.effort : 'medium') : ''
    return `- **${name}** (${agent}) — ${m.grade} — ${oneLine(need(m.role, 'role'))}: ${oneLine(need(m.tasks, 'tasks'))}${effort ? ` — reasoning: ${effort}` : ''} — files: ${files.join(', ') || 'none'}${m.replaces ? ` — replaces ${oneLine(m.replaces)}` : ''}`
  })
  const squad = /^### Team: (.+)$/m.exec(previous)?.[1] ?? draw([...SQUADS])
  const lessons = recentLessons()
  const charter = `### Team: ${squad}\n\n### Goal\n${goal}\n\n### Done when\n${done_when}\n\n### Members\n${rows.join('\n')}\n\n${lessons ? `### Lessons from earlier work\n${lessons}\n\n` : ''}${PROTOCOL}`
  // A new mission: nobody is finished yet.
  if (thread) for (const m of roster) unmark(thread, m.slice(m.indexOf('=') + 1), 'done')
  let result
  if (thread) {
    const n = write({ thread, type: 'info', message: charter }, true)
    wikiSeed(thread, title || thread, goal, done_when, rows)
    result = `updated thread ${thread}: new mission ${n.replace('posted ', 'is ')}. Members read from that entry (forum_read after = its number - 1).`
  } else {
    result = open({ title, type: 'info', message: charter }, write)
    wikiSeed(/opened thread (\S+)/.exec(result)[1], title, goal, done_when, rows, from_thread)
  }
  const order = queues(roster.map(r => ({ agent: r.slice(0, r.indexOf('=')), name: r.slice(r.indexOf('=') + 1) })))
    .map(q => `\none at a time: ${q.agent} answers ${q.limit} request(s) at once. Of ${q.names.join(', ')}, launch only ${q.limit} now (whoever produces what the others need first); forum_supervise will tell you when to launch the next.`)
  return `${result}\nteam: ${squad}\nnames: ${roster.join(', ')}${order.join('')}`
}

// Objections already shown to the orchestrator, per thread and mission. Each
// wake-up costs an orchestrator call, hence the cap.
const seen = new Map()
const MAX_WAKES = 6
const FOLLOW_EVERY = 4

// Orchestrator only. One blocking call, so watching a team costs no tokens.
async function supervise({ thread }) {
  if (AGENT !== 'orchestrator') throw new Error('reserved to the orchestrator')
  const file = fileOf(thread)
  const maxMs = (Number(process.env.FORUM_SUPERVISE_S) || 540) * 1000
  const end = Date.now() + maxMs
  const mission = Number(HEADER.exec(charters(readFileSync(file, 'utf8')).at(-1) ?? '')?.[1]) || 0
  for (; ; await pause(1000)) {
    const text = readFileSync(file, 'utf8')
    const current = entries(text).filter(e => e.n > mission)
    if (current.some(e => e.type === 'resolved')) return 'OVER: the mission is closed. Do not post; report to the human.'
    const blocked = current.some(e => e.type === 'blocked')
    const debate = openDebate(text)
    const key = `${thread}:${mission}`
    const watch = seen.get(key) ?? { n: mission, wakes: 0 }
    // Wake it on a disagreement at once, otherwise every few new messages.
    const fresh = current.filter(e => e.n > watch.n && e.author !== 'orchestrator')
    const objection = fresh.some(e => e.type === 'objection')
    const closed = current.some(e => e.type === 'resolved')
    const help = fresh.some(e => e.type === 'question' && e.to === 'orchestrator')
    if (!help && !blocked && !closed && finished(thread, text)) {
      return 'ALL DONE: every member delivered its report. Read them, check the done criterion, then close with type "resolved" (or relaunch who must fix something).'
    }
    // Queued members: once those launched are finished or asleep, the model is free for the next one.
    for (const q of help || blocked || closed ? [] : queues(membersOf(charters(text).at(-1)))) {
      const idle = n => age(stateFile(thread, n, 'done')) < Infinity || age(stateFile(thread, n, 'waiting')) < (WAIT_MAX_S + 30) * 1000
      const started = q.names.filter(n => idle(n) || current.some(e => e.author.startsWith(`${n} (`)))
      const held = q.names.filter(n => !started.includes(n))
      const told = `${key}:next:${held.join()}`
      if (held.length && started.length && started.every(idle) && !seen.has(told)) {
        seen.set(told, true)
        return `NEXT: ${q.agent} is free. Launch the next member you have not launched yet (${held.join(', ')}), saying what is already delivered. Then call forum_supervise again.`
      }
    }
    // A member waiting for the orchestrator's answer is not a stalled team.
    if (!help && !blocked && !closed && !watch.stalled && stalled(thread, text)) {
      seen.set(key, { ...watch, stalled: true })
      return 'STALLED: every member is waiting or finished and the mission is not closed. Read the thread, then post one "decision" with "to" naming who must act, and call forum_supervise again.'
    }
    if (!blocked && !closed && debate < DEBATE_LIMIT && (help || (watch.wakes < MAX_WAKES && (objection || fresh.length >= FOLLOW_EVERY || fresh.some(e => e.author === 'human'))))) {
      seen.set(key, { ...watch, n: current.at(-1).n, wakes: watch.wakes + 1 })
      const news = text.split(/^(?=## \[\d+\] )/m).slice(1).filter(p => Number(HEADER.exec(p)?.[1]) > watch.n).join('')
      if (help) return `QUESTION: a member asks you, and waits. Answer on the thread with type "answer" and "to" set to its name. Then call forum_supervise again.\n\n${news}`
      return `${objection ? 'DIVERGENCE' : 'FOLLOW'}: new messages below. Step in only if useful: "blame" (wrong or off track) or "praise" (right), with "to", or a "decision". Otherwise post nothing. Then call forum_supervise again.\n\n${news}`
    }
    if (blocked || debate >= DEBATE_LIMIT) {
      const recent = text.split(/^(?=## \[\d+\] )/m).slice(-Math.min(debate || 3, DEBATE_LIMIT)).join('')
      return blocked ? `BLOCKED: bring the question to the human.\n\n${recent}`
        : `ARBITRATE: ${debate} messages without a decision. Post ONE short "decision" now (pick an option, do not discuss), then call forum_supervise again.\n\n${recent}`
    }
    if (Date.now() >= end) return 'QUIET: nothing to arbitrate so far. If members are still working, call forum_supervise again: they may ask you a question.'
  }
}

const str = description => ({ type: 'string', description })
const schema = (properties, required = []) => ({ type: 'object', properties, required })
const kind = { type: 'string', enum: TYPES, description: 'Entry type. Use "blocked" when only the human can unblock you.' }
const TOOLS = {
  forum_supervise: ['Orchestrator: after launching a team, wait (free of tokens) until there are new messages to follow, members disagree, its debate needs arbitration, it is blocked, or it closes.',
    schema({ thread: str('team thread id') }, ['thread']), supervise],
  forum_wait: ['Sleep (free of tokens, up to 9 min) until a message concerns you, then return the new entries.',
    schema({ thread: str('thread id'), after: { type: 'integer', description: 'last entry number you have read' }, timeout_seconds: { type: 'integer' }, as: str('your member name, in a team') }, ['thread', 'after']), wait],
  forum_team: ['Create the thread of a team of 2 to 8 members that YOU lead (do not list yourself; the same agent may be listed several times, one entry per job) (charter, grades, tasks, file ownership, protocol) BEFORE delegating to them.',
    schema({ from_thread: str('ONLY to start a NEW team that continues earlier work (e.g. after a conversation was resumed): the old team thread; its wiki is copied into the new team\'s wiki'), thread: str('ONLY to give a new mission to an existing team: its thread id (keeps team and member names)'), title: str('short title'), single_provider_reason: str('only if a team of 3+ must use one provider: why'), no_free_model_reason: str('only if a team of 3+ has no free model: why none can do any part'), goal: str('self-contained goal'), done_when: str('checkable completion criterion'),
      members: { type: 'array', items: schema({ agent: str('agent id from the Workers list'), grade: { type: 'string', enum: GRADES }, role: str('the role you defined for this member, a few words, in the language of the human'), tasks: str('what this member does'), effort: { type: 'string', enum: LEVELS, description: 'reasoning level, matching the delegation tool used' }, replaces: str('name of the member this one replaces after a failure'), files: { type: 'array', items: { type: 'string' } } }, ['agent', 'grade', 'role', 'tasks']) } },
      ['title', 'goal', 'done_when', 'members']), team],
  forum_wiki_read: ['Read the team wiki: goal, status, decisions, dead ends, interfaces, open points in a few lines. Use it instead of re-reading the whole thread.',
    schema({ thread: str('team thread id'), section: { type: 'string', enum: Object.keys(WIKI), description: 'optional: only this section' } }, ['thread']), wikiRead],
  forum_wiki_write: ['Add to the team wiki (shared memory). One short fact per entry, 200 characters max; only what changes what a teammate does. status: your part ("key"), replaced at each update; decisions; attempts (tried, failed, why); interfaces (files, commands, contracts); todo; lessons (orchestrator only, end of mission). mode="replace" (orchestrator) rewrites a section to condense it.',
    schema({ thread: str('team thread id'), section: { type: 'string', enum: Object.keys(WIKI).filter(k => k !== 'goal') }, text: str('one short fact, 200 characters max (replace: one line per entry)'), key: str('status only: the part this line is about, e.g. your name or module'), mode: { type: 'string', enum: ['add', 'replace'] }, as: str('your member name, in a team') }, ['thread', 'section', 'text']), wikiWrite],
  forum_react: ['Orchestrator: react to what happens in a team thread with ONE emoji and a short line (90 characters), shown to the human as a small bubble. Wakes nobody, costs the team nothing. Sparingly (4 per mission): a question you wonder about (🤔 ❓), a warning (⚠️ 🚧), a milestone (🎉 ✅ 🙌), noticing something (👀 🔥 🧐 😅 👍).',
    schema({ thread: str('team thread id'), emoji: { type: 'string', enum: REACTIONS }, text: str('one short line, 90 characters max; name members without @') }, ['thread', 'emoji', 'text']), react],
  forum_list: ['List discussion threads with their state (open, BLOCKED, closed).', schema({}), list],
  forum_read: ['Read a thread (only entries after number "after" if given).', schema({ thread: str('thread id'), after: { type: 'integer' } }, ['thread']), read],
  forum_open: ['Open a new thread to ask other agents a question or to think a problem through.',
    schema({ title: str('short title'), message: str('short and plain, max 600 characters'), type: kind, to: str('addressee agent, optional') }, ['title', 'message']), open],
  forum_post: ['Append an entry to an existing thread.',
    schema({ thread: str('thread id'), type: kind, message: str('a few short sentences, max 600 characters'), to: str('addressee: required to wake a sleeping teammate'), done: { type: 'boolean', description: 'true on your final report: you will not act again' }, as: str('your member name, in a team') }, ['thread', 'type', 'message']), post],
}

const send = msg => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...msg })}\n`)
createInterface({ input: process.stdin }).on('line', async line => {
  let req
  try { req = JSON.parse(line) } catch { return send({ id: null, error: { code: -32700, message: 'parse error' } }) }
  const { id, method, params = {} } = req ?? {}
  if (id === undefined || id === null) return // notification
  if (method === 'initialize') {
    send({ id, result: { protocolVersion: params.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'forum', version: '0.1.0' } } })
  } else if (method === 'ping') {
    send({ id, result: {} })
  } else if (method === 'tools/list') {
    send({ id, result: { tools: process.env.FORUM_OFF ? [] : Object.entries(TOOLS).map(([name, [description, inputSchema]]) => ({ name, description, inputSchema })) } })
  } else if (method === 'tools/call') {
    try {
      if (!Object.hasOwn(TOOLS, params.name)) throw new Error(`unknown tool: ${params.name}`)
      send({ id, result: { content: [{ type: 'text', text: await TOOLS[params.name][2](params.arguments ?? {}) }] } })
    } catch (e) {
      send({ id, result: { content: [{ type: 'text', text: `error: ${e.message}` }], isError: true } })
    }
  } else {
    send({ id, error: { code: -32601, message: `method not found: ${method}` } })
  }
})
