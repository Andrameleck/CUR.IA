// Hive mode: agents coordinate through a shared environment (stigmergy) instead of being given a job each.
// The environment is a graph of tasks plus traces, kept in <project>/.scratch/<hive>/hive.json:
//   - edits to project files are observed here, by the code, and cost no token;
//   - agents drop short typed signals (discovery, deadend, need, objection, confirm);
//   - when a trace is not enough they talk it over (ask or objection, then reply, closed by agree), a few messages only;
//   - traces live: confirmed ones weigh more, and one about a file fades when that file changes;
//   - every answer of a hive tool carries what changed around the caller's own task;
//   - a task closes only when another agent than its author has checked it, with evidence.
// The same story is written, readable, in the forum thread of the hive.
import { appendFileSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'

const LEASE_MS = (Number(process.env.HIVE_LEASE_S) || 900) * 1000 // a claim left silent this long is free again
const GRACE_MS = (Number(process.env.HIVE_GRACE_S) || 120) * 1000 // time given to launched agents to show up
const WAIT_S = Number(process.env.HIVE_WAIT_S) || 540
const SIGNALS = ['discovery', 'deadend', 'need', 'ask', 'objection', 'reply', 'agree', 'confirm']
const TALK = ['ask', 'objection'] // these open a discussion
const MAX_TALK = Number(process.env.HIVE_MAX_TALK) || 6 // messages, opening included; then the orchestrator decides
const NEEDS_PROOF = ['deadend', 'objection']
const SKIP = new Set(['node_modules', '__pycache__', 'dist', 'build', 'venv', 'target', 'vendor', 'coverage'])
const MAX_FILES = 3000
const DIGEST = 8

const oneLine = s => String(s ?? '').replace(/\s+/g, ' ').trim()
const cut = (t, n) => t.length > n ? `${t.slice(0, n - 1)}…` : t
const stamp = () => new Date().toLocaleString('sv-SE').slice(0, 16)
const need = (value, name) => {
  const text = oneLine(value)
  if (!text) throw new Error(`"${name}" is required`)
  return text
}
const pause = ms => new Promise(r => setTimeout(r, ms))
const path_ = f => oneLine(f).replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '')
// A task file may be a file or a folder.
const covers = (a, b) => a === b || b.startsWith(`${a}/`) || a.startsWith(`${b}/`)
const overlap = (x, y) => x.some(a => y.some(b => covers(a, b)))

export function hiveTools({ dir, agent, locked, roles }) {
  const project = resolve(dir, '..')
  const home = id => {
    if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(String(id))) throw new Error(`invalid hive id: ${id}`)
    return join(project, '.scratch', id)
  }
  const stateOf = id => join(home(id), 'hive.json')
  const threadOf = id => join(dir, `${id}.md`)

  function snapshot() {
    const seen = {}
    let count = 0
    const walk = folder => {
      let list = []
      try { list = readdirSync(folder, { withFileTypes: true }) } catch { return }
      for (const e of list) {
        if (count >= MAX_FILES) return
        if (e.name.startsWith('.') || SKIP.has(e.name)) continue
        const full = join(folder, e.name)
        if (e.isDirectory()) walk(full)
        else if (e.isFile()) {
          try { const s = statSync(full); seen[relative(project, full).split(sep).join('/')] = `${s.mtimeMs}:${s.size}`; count++ } catch {}
        }
      }
    }
    walk(project)
    return seen
  }

  function say(id, type, author, text, to) {
    const file = threadOf(id)
    locked(file, () => {
      const n = (readFileSync(file, 'utf8').match(/^## \[\d+\] /gm)?.length ?? 0) + 1
      appendFileSync(file, `\n## [${n}] ${type.toUpperCase()} — ${author}${to ? ` → ${to}` : ''} — ${stamp()}\n\n${text.replace(/^(## \[)/gm, '\\$1')}\n`)
    })
  }

  const trace = (hive, t) => {
    const full = { n: ++hive.last, at: Date.now(), strength: 1, files: [], ...t }
    hive.traces.push(full)
    return full
  }

  // What the environment did on its own since the last call: edits, expired claims.
  function evolve(hive) {
    const now = snapshot()
    for (const file of new Set([...Object.keys(now), ...Object.keys(hive.files)])) {
      if (now[file] === hive.files[file]) continue
      const task = hive.tasks.find(t => t.status === 'claimed' && overlap(t.files, [file]))
      if (task) task.lease = Date.now() + LEASE_MS
      const what = !(file in now) ? 'deleted' : !(file in hive.files) ? 'created' : 'modified'
      // Evaporation: what was noted about a file may no longer hold once it changed.
      for (const t of hive.traces) if (['discovery', 'deadend'].includes(t.type) && t.by !== task?.owner && t.files.some(f => covers(f, file))) t.faded = true
      const same = hive.traces.findLast(t => t.type === 'edit' && t.files[0] === file)
      if (same && same.by === (task?.owner ?? 'someone')) Object.assign(same, { n: ++hive.last, at: Date.now(), text: `${what} ${file}` })
      else trace(hive, { type: 'edit', by: task?.owner ?? 'someone', task: task?.id, files: [file], text: `${what} ${file}` })
    }
    hive.files = now
    for (const t of hive.tasks) {
      if (t.status === 'claimed' && t.lease < Date.now()) {
        trace(hive, { type: 'deadend', by: 'hive', task: t.id, files: t.files, text: `${t.owner} went silent on ${t.id}: the task is free again, check what is already written` })
        Object.assign(t, { status: 'open', owner: undefined })
      }
    }
  }

  // Read, change and save the hive under a lock.
  function with_(id, change) {
    const file = stateOf(id)
    try { statSync(file) } catch { throw new Error(`no hive "${id}"`) }
    return locked(file, () => {
      const hive = JSON.parse(readFileSync(file, 'utf8'))
      evolve(hive)
      const result = change(hive)
      writeFileSync(file, JSON.stringify(hive, null, 1))
      return result
    })
  }

  const member = (hive, name) => {
    const who = oneLine(name)
    if (!/^[\p{L}\p{N}_.-]{1,40}$/u.test(who) || /^(orchestrator|human|hive|someone)$/i.test(who)) throw new Error('"as" is required: your agent name')
    const me = hive.agents[who] ??= { seen: 0 }
    Object.assign(me, { last: Date.now(), ended: false })
    for (const t of hive.tasks) if (t.owner === who && t.status === 'claimed') t.lease = Date.now() + LEASE_MS
    return who
  }
  const taskOf = (hive, id) => {
    const task = hive.tasks.find(t => t.id === oneLine(id))
    if (!task) throw new Error(`no task "${id}" (tasks: ${hive.tasks.map(t => t.id).join(', ')})`)
    return task
  }
  const over = hive => hive.tasks.every(t => ['done', 'dropped'].includes(t.status))
  const depsDone = (hive, t) => t.after.every(a => ['done', 'dropped'].includes(taskOf(hive, a).status))
  const openObjections = (hive, taskId) => hive.traces.filter(t => t.type === 'objection' && !t.resolved && (!taskId || t.task === taskId))
  const busy = (hive, t) => hive.tasks.some(o => o !== t && o.status === 'claimed' && overlap(o.files, t.files))
  const claimable = (hive, who) => [
    // Checking first: it unblocks the others.
    ...hive.tasks.filter(t => t.status === 'review' && t.author !== who && !t.checker && !openObjections(hive, t.id).length),
    ...hive.tasks.filter(t => t.status === 'open' && depsDone(hive, t) && !busy(hive, t)),
  ]

  const spoken = d => [{ by: d.by, text: d.text }, ...(d.replies ?? [])]
  const parties = d => [...new Set([d.by, ...[].concat(d.to ?? []), ...(d.replies ?? []).map(r => r.by)])]
  const talks = hive => hive.traces.filter(t => TALK.includes(t.type) && !t.resolved)
  // Discussions where someone else spoke last and the caller is expected to answer.
  const pending = (hive, who) => talks(hive).filter(d => parties(d).includes(who) && spoken(d).at(-1).by !== who && spoken(d).length < MAX_TALK)
  const talk = d => `#${d.n} ${d.type}${d.task ? ` on ${d.task}` : ''}\n${spoken(d).map(m => `  ${m.by}: ${m.text}`).join('\n')}`
  const answerHow = 'Answer with hive_signal type "reply" and ref=<number>. When you agree, close it with type "agree", ref=<number> and the conclusion in one sentence.'

  // The traces around the caller's work that it has not seen yet.
  function sense(hive, who) {
    const me = hive.agents[who]
    const mine = hive.tasks.filter(t => (t.owner === who && t.status === 'claimed') || t.checker === who)
    const around = mine.flatMap(t => [...t.files, ...t.after.flatMap(a => taskOf(hive, a).files)])
    const ids = new Set(mine.flatMap(t => [t.id, ...t.after]))
    const forMe = t => [].concat(t.to ?? []).includes(who)
    const fresh = hive.traces.filter(t => t.n > me.seen && t.by !== who && !t.faded && !(TALK.includes(t.type) && !t.resolved && parties(t).includes(who)) && t.type !== 'ask' && (
      t.type === 'decision' || forMe(t) || ids.has(t.task) || overlap(t.files, around) || (t.type === 'deadend' && !t.files.length)))
    me.seen = hive.last
    const waiting = pending(hive, who)
    const asked = waiting.length ? `\n\nWAITING FOR YOUR ANSWER:\n${waiting.map(talk).join('\n')}\n${answerHow}` : ''
    if (!fresh.length) return asked
    const weight = t => (t.type === 'decision' || forMe(t) ? 100 : t.type === 'objection' ? 50 : t.type === 'edit' ? 0 : 10) + t.strength
    const shown = fresh.sort((a, b) => weight(b) - weight(a) || b.n - a.n).slice(0, DIGEST)
    return `${asked}\n\nAROUND YOU (new):\n${shown.map(t => `#${t.n} ${t.type}${t.strength > 1 ? ` x${t.strength}` : ''} · ${t.by}${t.task ? ` · ${t.task}` : ''}: ${t.text}${t.evidence ? ` [${t.evidence}]` : ''}`).join('\n')}${fresh.length > shown.length ? `\n(${fresh.length - shown.length} weaker traces left out)` : ''}`
  }

  const brief = (hive, t) => {
    const role = roles.find(r => r.id === t.kind)
    return [`TASK ${t.id}: ${t.title}`, role && `Role: ${role.name}: delivers ${role.delivers}. It does not ${role.never}.`,
      `Goal of the hive: ${hive.goal}`, t.files.length ? `Files: ${t.files.join(', ')}` : 'Files: none declared',
      t.criteria.length && `Criteria:\n${t.criteria.map(c => `- ${c}`).join('\n')}`,
      ...t.after.map(a => { const d = taskOf(hive, a); return `Built on ${a} (${d.author ?? '-'}): ${d.summary ?? d.title}` }),
      t.failures.length && `Rejected before:\n${t.failures.map(f => `- ${f}`).join('\n')}`].filter(Boolean).join('\n')
  }

  function create({ title, goal, done_when, tasks }) {
    if (agent !== 'orchestrator') throw new Error('reserved to the orchestrator')
    if (!Array.isArray(tasks) || !tasks.length || tasks.length > 20) throw new Error('"tasks": 1 to 20 tasks')
    const list = tasks.map(t => ({
      id: need(t.id, 'task id'), title: need(t.title, 'task title'), kind: oneLine(t.kind) || undefined,
      files: (t.files ?? []).map(path_).filter(Boolean), after: (t.after ?? []).map(oneLine), criteria: (t.criteria ?? []).map(oneLine).filter(Boolean),
      status: 'open', failures: [],
    }))
    const ids = list.map(t => t.id)
    if (new Set(ids).size !== ids.length) throw new Error('two tasks have the same id')
    for (const t of list) {
      if (!/^[A-Za-z0-9_-]{1,30}$/.test(t.id)) throw new Error(`task id "${t.id}": letters, digits, - or _`)
      const unknown = t.after.find(a => !ids.includes(a))
      if (unknown) throw new Error(`${t.id} is after "${unknown}", which does not exist`)
    }
    const reached = new Set()
    for (let moved = true; moved;) {
      moved = false
      for (const t of list) if (!reached.has(t.id) && t.after.every(a => reached.has(a))) { reached.add(t.id); moved = true }
    }
    if (reached.size !== list.length) throw new Error(`circular dependencies between: ${ids.filter(i => !reached.has(i)).join(', ')}`)
    const name = need(title, 'title')
    const slug = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'hive'
    mkdirSync(dir, { recursive: true })
    let id
    for (let i = 1; ; i++) {
      id = `${stamp().slice(0, 10)}-${slug}${i > 1 ? `-${i}` : ''}`
      try { writeFileSync(threadOf(id), `# ${name}\n`, { flag: 'wx' }); break } catch (e) { if (e.code !== 'EEXIST') throw e }
    }
    mkdirSync(home(id), { recursive: true })
    const hive = { goal: need(goal, 'goal'), done: need(done_when, 'done_when'), created: Date.now(), last: 0, tasks: list, traces: [], agents: {}, files: snapshot() }
    writeFileSync(stateOf(id), JSON.stringify(hive, null, 1))
    say(id, 'info', 'orchestrator', `### Team: Hive\n\n### Goal\n${hive.goal}\n\n### Done when\n${hive.done}\n\n### Tasks\n${list.map(t => `- ${t.id}: ${t.title}${t.after.length ? ` (after ${t.after.join(', ')})` : ''}`).join('\n')}`)
    const ready = list.filter(t => !t.after.length).length
    return `opened thread ${id} (${threadOf(id)})\nteam: Hive\n${list.length} tasks, ${ready} ready now. Launch agents, each with the prompt: "You are <name> (<agent id>), an agent of hive ${id}. Call hive_next(hive="${id}", as="<name>") and do what it answers, again and again, until it answers HIVE DONE." Then call hive_watch.`
  }

  async function next({ hive: id, as, timeout_seconds }) {
    const end = Date.now() + Math.min(Math.max(Number(timeout_seconds) || WAIT_S, 1), WAIT_S) * 1000
    for (;;) {
      const answer = with_(id, hive => {
        const who = member(hive, as)
        // A teammate is waiting: that comes before new work, and wakes an idle agent.
        const waiting = pending(hive, who)
        if (waiting.length) return `ANSWER FIRST:\n${waiting.map(talk).join('\n')}\n${answerHow}\nThen call hive_next.`
        const held = hive.tasks.find(t => (t.owner === who && t.status === 'claimed') || (t.checker === who && t.status === 'review'))
        if (held) return `You already hold this one.\n${brief(hive, held)}${held.status === 'review' ? `\nCheck it, then hive_check.\nAuthor says: ${held.summary}` : '\nFinish it, then hive_done.'}${sense(hive, who)}`
        if (over(hive)) { hive.agents[who].ended = true; return 'HIVE DONE: nothing left. End now with a two-line report.' }
        const t = claimable(hive, who)[0]
        if (!t) return null
        if (t.status === 'review') {
          t.checker = who
          say(id, 'info', who, `I check ${t.id} (by ${t.author}).`)
          return `CHECK, do not rewrite. ${brief(hive, t)}\nAuthor ${t.author} says: ${t.summary}\nHow to check: ${t.how}\nRun or read what proves it, then hive_check with verdict "pass" or "fail" and the evidence.${sense(hive, who)}`
        }
        Object.assign(t, { status: 'claimed', owner: who, lease: Date.now() + LEASE_MS })
        say(id, 'info', who, `I take ${t.id}: ${t.title}`)
        // A newcomer to a task also gets what was said about it before.
        hive.agents[who].seen = 0
        return `${brief(hive, t)}\nWork on it. Share what others need with hive_signal; when finished, hive_done.${sense(hive, who)}`
      })
      if (answer) return answer
      if (Date.now() >= end) return 'WAIT: no task is ready for you yet. Call hive_next again.'
      await pause(1000)
    }
  }

  function signal({ hive: id, as, type, text, files, task, ref, evidence, to }) {
    if (!SIGNALS.includes(type)) throw new Error(`type: ${SIGNALS.join(', ')}`)
    const body = need(text, 'text')
    if (body.length > 300) throw new Error('300 characters max: put details in a file and name it')
    const proof = oneLine(evidence)
    if (NEEDS_PROOF.includes(type) && !proof) throw new Error(`a ${type} needs "evidence": the command and its output, or file and line`)
    return with_(id, hive => {
      const who = member(hive, as)
      if (['confirm', 'reply', 'agree'].includes(type)) {
        const target = hive.traces.find(t => t.n === Number(ref))
        if (!target) throw new Error('"ref": the number of the trace you answer')
        // The objector confirming its own objection withdraws it.
        const closing = type === 'agree' || (type === 'confirm' && target.type === 'objection' && target.by === who)
        if (type === 'reply') {
          if (![...TALK, 'need'].includes(target.type)) throw new Error('"reply" answers a question, an objection or a need')
          if (target.resolved) throw new Error('this discussion is closed')
          if (spoken(target).length >= MAX_TALK) throw new Error(`${MAX_TALK} messages reached: the orchestrator decides. Carry on with your task.`)
          target.replies = [...(target.replies ?? []), { by: who, text: body }]
          if (target.type === 'need') target.resolved = true
          say(id, 'answer', who, body, spoken(target).findLast(m => m.by !== who)?.by)
          const left = MAX_TALK - spoken(target).length
          return `sent${left ? ` (${left} messages left). hive_listen waits for the answer` : ': last message, the orchestrator will decide'}${sense(hive, who)}`
        }
        if (closing) {
          if (!TALK.includes(target.type) || target.resolved) throw new Error('no open discussion with this number')
          if (!parties(target).includes(who)) throw new Error('only those in the discussion can close it')
          if (target.type === 'objection' && target.by !== who) throw new Error('only the one who objected can close it: reply, and convince them')
          if (target.type === 'ask' && !target.replies?.length) throw new Error('nobody has answered yet')
          target.resolved = true
          const files_ = target.files
          // What stays in the environment is the conclusion, not the conversation.
          trace(hive, { type: 'conclusion', by: who, to: parties(target).filter(p => p !== who), task: target.task, files: files_, text: `${target.type === 'objection' ? `objection #${target.n} withdrawn` : `agreed (#${target.n})`}: ${body}` })
          say(id, 'info', who, `🤝 ${body}`)
          return `closed${sense(hive, who)}`
        }
        // Reinforcement: a trace another agent confirms weighs more.
        if (target.by === who) throw new Error('you can not confirm your own trace')
        if (!target.confirmed?.includes(who)) { target.confirmed = [...(target.confirmed ?? []), who]; target.strength++; target.faded = false; target.n = ++hive.last }
        say(id, 'info', who, `Confirmed (${target.by}): ${target.text}`)
        return `noted${sense(hive, who)}`
      }
      const t = task ? taskOf(hive, task) : TALK.includes(type) && (to || files?.length) ? undefined : hive.tasks.find(x => x.owner === who && x.status === 'claimed')
      if (type === 'objection' && !task) throw new Error('"task": the task you object to')
      const about = (files ?? []).map(path_).filter(Boolean)
      let aim = type === 'need' ? 'orchestrator' : undefined
      if (TALK.includes(type)) {
        const named = oneLine(to)
        if (named && !hive.agents[named]) throw new Error(`no agent "${named}" (agents: ${Object.keys(hive.agents).join(', ')})`)
        // Whoever made the task, or works on those files.
        const around = named ? [named] : type === 'objection' || task ? [t.author ?? t.owner]
          : hive.tasks.filter(x => overlap(x.files, about)).map(x => x.owner ?? x.author)
        aim = [...new Set(around)].filter(n => n && n !== who)
        if (!aim.length) throw new Error('nobody to ask about this: name an agent with "to", or send a "need" to the orchestrator')
      }
      const added = trace(hive, { type, by: who, to: aim, task: t?.id, files: about.length ? about : t?.files ?? [], text: body, evidence: proof })
      say(id, type === 'objection' ? 'objection' : ['need', 'ask'].includes(type) ? 'question' : 'info', who, `${type === 'deadend' ? '⛔ Dead end: ' : type === 'discovery' ? '🔎 ' : ''}${body}${proof ? `\nEvidence: ${proof}` : ''}`, [].concat(aim ?? []).join(', ') || undefined)
      return `trace #${added.n} left${TALK.includes(type) ? ` for ${aim.join(', ')}. hive_listen waits for the answer, or carry on meanwhile` : ''}${sense(hive, who)}`
    })
  }

  // Sleep until a teammate answers.
  async function listen({ hive: id, as, timeout_seconds }) {
    const end = Date.now() + Math.min(Math.max(Number(timeout_seconds) || 120, 1), WAIT_S) * 1000
    for (;;) {
      const answer = with_(id, hive => {
        const who = member(hive, as)
        const news = hive.traces.some(t => t.n > hive.agents[who].seen && ['conclusion', 'decision'].includes(t.type) && t.by !== who)
        return pending(hive, who).length || news ? sense(hive, who).trim() : null
      })
      if (answer) return answer
      if (Date.now() >= end) return 'no answer yet: carry on with your task, you will see it later'
      await pause(1000)
    }
  }

  function finish({ hive: id, as, task, summary, how_to_check }) {
    return with_(id, hive => {
      const who = member(hive, as)
      const t = taskOf(hive, task)
      if (t.owner !== who || t.status !== 'claimed') throw new Error(`${t.id} is not yours (${t.status}${t.owner ? `, ${t.owner}` : ''})`)
      Object.assign(t, { status: 'review', author: who, owner: undefined, checker: undefined, summary: cut(need(summary, 'summary'), 500), how: cut(need(how_to_check, 'how_to_check'), 300) })
      trace(hive, { type: 'delivered', by: who, task: t.id, files: t.files, text: t.summary })
      say(id, 'info', who, `${t.id} delivered, to be checked: ${t.summary}`)
      return `delivered: another agent will check it. Call hive_next.${sense(hive, who)}`
    })
  }

  function check({ hive: id, as, task, verdict, evidence }) {
    if (!['pass', 'fail'].includes(verdict)) throw new Error('verdict: pass or fail')
    const proof = cut(need(evidence, 'evidence'), 500)
    return with_(id, hive => {
      const who = member(hive, as)
      const t = taskOf(hive, task)
      if (t.status !== 'review') throw new Error(`${t.id} is not waiting for a check (${t.status})`)
      if (t.author === who) throw new Error('you can not check your own work')
      if (verdict === 'pass' && openObjections(hive, t.id).length) throw new Error(`${t.id} has an open objection: it must be withdrawn or decided first`)
      t.checker = undefined
      if (verdict === 'pass') {
        Object.assign(t, { status: 'done', proof })
        trace(hive, { type: 'verified', by: who, to: t.author, task: t.id, files: t.files, text: `${t.id} checked: ${proof}` })
        say(id, 'info', who, `✅ ${t.id} checked: ${proof}`, t.author)
      } else {
        Object.assign(t, { status: 'open', failures: [...t.failures, `${who}: ${proof}`] })
        trace(hive, { type: 'rejected', by: who, to: t.author, task: t.id, files: t.files, text: `${t.id} rejected: ${proof}` })
        say(id, 'objection', who, `❌ ${t.id} rejected: ${proof}`, t.author)
      }
      return `recorded. Call hive_next.${sense(hive, who)}`
    })
  }

  const look = ({ hive: id, as }) => with_(id, hive => {
    const who = member(hive, as)
    return sense(hive, who).trim() || 'nothing new around you'
  })

  const board = hive => hive.tasks.map(t => `${t.id} [${t.status}${t.owner ? ` ${t.owner}` : ''}${t.status === 'review' ? ` by ${t.author}` : ''}] ${t.title}`).join('\n')

  async function watch({ hive: id }) {
    if (agent !== 'orchestrator') throw new Error('reserved to the orchestrator')
    const end = Date.now() + WAIT_S * 1000
    for (;;) {
      const answer = with_(id, hive => {
        // A discussion that used all its messages, or went quiet without agreement: the orchestrator decides.
        for (const d of talks(hive)) if (spoken(d).length !== d.count) Object.assign(d, { count: spoken(d).length, moved: Date.now() })
        const dispute = talks(hive).find(d => !d.told && (spoken(d).length >= MAX_TALK || Date.now() - d.moved > GRACE_MS * 2))
        if (dispute) {
          dispute.told = true
          return `ARBITRATE ${talk(dispute)}${dispute.evidence ? `\n  evidence: ${dispute.evidence}` : ''}\nSettle it with hive_decide(trace=${dispute.n}, ...), then call hive_watch.`
        }
        const asked = hive.traces.find(t => t.type === 'need' && !t.resolved && !t.told)
        if (asked) { asked.told = true; return `NEED from ${asked.by} (${asked.task ?? '-'}): ${asked.text}\nAnswer with hive_decide(trace=${asked.n}, ...), then call hive_watch.` }
        const stuck = hive.tasks.find(t => t.status === 'open' && t.failures.length >= 2 && t.reported !== t.failures.length)
        if (stuck) { stuck.reported = stuck.failures.length; return `FAILING: ${stuck.id} was rejected ${stuck.failures.length} times.\n${stuck.failures.join('\n')}\nGuide it with hive_decide, or launch a stronger model. Then call hive_watch.` }
        if (over(hive)) return `ALL DONE: every task is checked.\n${hive.tasks.map(t => `${t.id}: ${t.summary ?? t.status} | proof: ${t.proof ?? '-'}`).join('\n')}\nVerify the done criterion (${hive.done}), then close with hive_decide(close=true, ...).`
        const alive = Object.entries(hive.agents).filter(([, a]) => !a.ended && Date.now() - a.last < LEASE_MS).map(([n]) => n)
        const waiting = hive.tasks.filter(t => t.status === 'review' && !t.checker && alive.every(n => n === t.author))
        const ready = hive.tasks.filter(t => t.status === 'open' && depsDone(hive, t))
        if (Date.now() - hive.created > GRACE_MS && (waiting.length || (!alive.length && ready.length)) && Date.now() - (hive.asked ?? 0) > GRACE_MS) {
          hive.asked = Date.now()
          return `LAUNCH one more agent: ${waiting.length ? `${waiting.map(t => t.id).join(', ')} waits for a checker other than its author` : `${ready.map(t => t.id).join(', ')} ready and nobody working`}. Then call hive_watch.`
        }
        return null
      })
      if (answer) return answer
      if (Date.now() >= end) return with_(id, hive => `QUIET: the agents are working.\n${board(hive)}\nCall hive_watch again.`)
      await pause(1000)
    }
  }

  function decide({ hive: id, text, trace: ref, reopen, drop, close }) {
    if (agent !== 'orchestrator') throw new Error('reserved to the orchestrator')
    const body = cut(need(text, 'text'), 500)
    return with_(id, hive => {
      if (close && !over(hive)) throw new Error(`not every task is checked or dropped:\n${board(hive)}`)
      const target = ref ? hive.traces.find(t => t.n === Number(ref)) : undefined
      if (ref && !target) throw new Error(`no trace #${ref}`)
      if (target) target.resolved = true
      if (reopen) {
        const t = taskOf(hive, reopen)
        Object.assign(t, { status: 'open', owner: undefined, checker: undefined, failures: [...t.failures, `orchestrator: ${body}`] })
      }
      if (drop) Object.assign(taskOf(hive, drop), { status: 'dropped', owner: undefined, checker: undefined })
      trace(hive, { type: 'decision', by: 'orchestrator', task: target?.task ?? reopen ?? drop, text: body })
      say(id, close ? 'resolved' : 'decision', 'orchestrator', body)
      return close ? 'hive closed' : 'decided'
    })
  }

  const str = description => ({ type: 'string', description })
  const list = (items, description) => ({ type: 'array', items, description })
  const schema = (properties, required) => ({ type: 'object', properties, required })
  const mine = { hive: str('hive id'), as: str('your agent name') }

  return {
    hive_create: ['Orchestrator: create a hive: a graph of tasks that agents claim by themselves. Call BEFORE launching them.',
      schema({ title: str('short title'), goal: str('self-contained goal'), done_when: str('checkable completion criterion'),
        tasks: list(schema({ id: str('short id, e.g. parser'), title: str('what to deliver'), kind: { type: 'string', enum: roles.map(r => r.id) }, files: list(str('path'), 'files or folders it writes, relative to the project'), after: list(str('task id'), 'tasks that must be checked first'), criteria: list(str('checkable'), 'acceptance criteria') }, ['id', 'title']), '1 to 20 tasks') },
      ['title', 'goal', 'done_when', 'tasks']), create],
    hive_next: ['Agent: get your next task, or a delivery of another agent to check. Waits (free) until one is ready.',
      schema({ ...mine, timeout_seconds: { type: 'integer' } }, ['hive', 'as']), next],
    hive_signal: ['Agent: leave a trace, or talk with a teammate. discovery: a fact others need; deadend: an approach that fails (needs evidence); need: only the orchestrator can help; ask: a question to a teammate (name it with "to", or give the task or files); objection: a task is wrong (needs task and evidence); reply: answer discussion "ref"; agree: close it with the conclusion; confirm: trace "ref" is right.',
      schema({ ...mine, type: { type: 'string', enum: SIGNALS }, text: str('300 characters max'), files: list(str('path'), 'files it is about'), task: str('task id it is about'), ref: { type: 'integer', description: 'trace number you reply to, agree on or confirm' }, to: str('ask / objection: the agent you talk to'), evidence: str('command and output, or file:line') }, ['hive', 'as', 'type', 'text']), signal],
    hive_listen: ['Agent: wait (free of tokens) for the answer of a teammate.',
      schema({ ...mine, timeout_seconds: { type: 'integer' } }, ['hive', 'as']), listen],
    hive_look: ['Agent: what changed around your task (edits by others, signals, decisions). Call it before touching something shared.',
      schema(mine, ['hive', 'as']), look],
    hive_done: ['Agent: deliver your task. Another agent will check it.',
      schema({ ...mine, task: str('task id'), summary: str('what you did'), how_to_check: str('command to run or what to read') }, ['hive', 'as', 'task', 'summary', 'how_to_check']), finish],
    hive_check: ['Agent: verdict on a delivery of another agent.',
      schema({ ...mine, task: str('task id'), verdict: { type: 'string', enum: ['pass', 'fail'] }, evidence: str('what you ran or read, and what came out') }, ['hive', 'as', 'task', 'verdict', 'evidence']), check],
    hive_watch: ['Orchestrator: wait (free of tokens) until the hive needs you: arbitration, a need, repeated failure, a missing agent, or all done.',
      schema({ hive: str('hive id') }, ['hive']), watch],
    hive_decide: ['Orchestrator: settle something. Optionally resolve a trace, reopen or drop a task, or close the finished hive.',
      schema({ hive: str('hive id'), text: str('the decision, short'), trace: { type: 'integer' }, reopen: str('task id'), drop: str('task id'), close: { type: 'boolean' } }, ['hive', 'text']), decide],
  }
}
