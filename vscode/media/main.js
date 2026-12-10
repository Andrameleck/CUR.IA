// All content is inserted as text nodes: agent output is never parsed as HTML.
const vscode = acquireVsCodeApi()
const $ = id => document.getElementById(id)
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children.filter(c => c !== null && c !== undefined))
  return node
}
const GRADES = { lead: 'Chef d’équipe', senior: 'Senior', junior: 'Exécutant' }
const TYPES = { reaction: 'réaction', question: 'question', answer: 'réponse', proposal: 'proposition', objection: 'objection', decision: '✔ décision', info: 'info', praise: '👏 bravo', blame: '🧐 recadrage', blocked: '⛔ bloqué', resolved: '✔ résolu' }
let state = {}
let draft = null // settings being edited; null = mirror of the saved config
let current = null // opened forum thread
const seen = {} // last rendered data per view, to keep scroll and selection

const changed = (key, data) => {
  const text = JSON.stringify(data)
  if (seen[key] === text) return false
  seen[key] = text
  return true
}
const color = text => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 6
const avatar = name => el('div', { className: `avatar c${color(name)}`, textContent: name[0]?.toUpperCase() ?? '?' })

// "claude-sonnet-5-5" -> "Sonnet 5.5", "gpt-6.1-sol" -> "Sol 6.1"
function modelTag(agent) {
  const model = state.config?.agents.find(a => a.id === agent)?.model
  if (!model) return null
  const cap = s => s[0].toUpperCase() + s.slice(1)
  let m = /^claude-([a-z]+)-([\d-]+)$/.exec(model)
  if (m) return `${cap(m[1])} ${m[2].replace(/-/g, '.')}`
  m = /^gpt-([\d.]+)-([a-z]+)$/.exec(model)
  return m ? `${cap(m[2])} ${m[1]}` : model
}
const tag = agent => modelTag(agent) ? el('span', { className: 'model', textContent: modelTag(agent) }) : null

// Minimal Markdown: code blocks, headings, lists, tables, bold, inline code.
function inline(text) {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*)/).filter(Boolean).map(part =>
    part.startsWith('`') && part.length > 1 && part.endsWith('`') ? el('code', { textContent: part.slice(1, -1) })
      : part.startsWith('**') && part.endsWith('**') && part.length > 4 ? el('b', {}, ...inline(part.slice(2, -2)))
        : document.createTextNode(part))
}
function markdown(text) {
  const out = []
  const lines = text.split('\n')
  const bullet = /^\s*([-*•]|\d+\.)\s+/
  const special = l => /^(```|#{1,6}\s|\|)/.test(l) || bullet.test(l)
  for (let i = 0; i < lines.length;) {
    const line = lines[i]
    if (line.startsWith('```')) {
      const code = []
      for (i++; i < lines.length && !lines[i].startsWith('```'); i++) code.push(lines[i])
      i++
      out.push(el('pre', {}, el('code', { textContent: code.join('\n') })))
    } else if (/^#{1,6}\s/.test(line)) {
      out.push(el('h4', {}, ...inline(line.replace(/^#+\s/, ''))))
      i++
    } else if (line.startsWith('|')) {
      const rows = []
      for (; i < lines.length && lines[i].startsWith('|'); i++) {
        if (!/^\|[\s:|-]+\|?$/.test(lines[i])) rows.push(lines[i].replace(/^\||\|$/g, '').split('|'))
      }
      out.push(el('div', { className: 'tablebox' }, el('table', {}, ...rows.map((r, n) => el('tr', {}, ...r.map(c => el(n ? 'td' : 'th', {}, ...inline(c.trim()))))))))
    } else if (bullet.test(line)) {
      const ordered = /^\s*\d/.test(line)
      const items = []
      for (; i < lines.length && bullet.test(lines[i]); i++) items.push(el('li', {}, ...inline(lines[i].replace(bullet, ''))))
      out.push(el(ordered ? 'ol' : 'ul', {}, ...items))
    } else if (!line.trim()) {
      i++
    } else {
      const parts = []
      for (; i < lines.length && lines[i].trim() && !special(lines[i]); i++) parts.push(...(parts.length ? [el('br')] : []), ...inline(lines[i]))
      out.push(el('p', {}, ...parts))
    }
  }
  return out
}

function parseThread(thread) {
  const [head, ...chunks] = thread.text.split(/^## (?=\[\d+\] )/m)
  const entries = chunks.map(chunk => {
    const [header, ...body] = chunk.split('\n')
    const m = /^\[(\d+)\] ([A-Z]+) — (.+) — (\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})\s*$/.exec(header)
    const [author, to] = (m?.[3] ?? '?').split(' → ')
    return { type: m?.[2] ?? 'INFO', author, to, date: m?.[4] ?? '', time: m?.[5] ?? '', body: body.join('\n').trim() }
  })
  const members = [...(entries[0]?.body ?? '').matchAll(/^- \*\*(.+?)\*\* \((.+?)\) — /gm)].map(m => m[1])
  return { id: thread.id, title: head.replace(/^# /, '').trim(), entries, members, wiki: thread.wiki ?? '' }
}

document.querySelectorAll('nav button').forEach(button => {
  button.onclick = () => {
    document.querySelectorAll('nav button, section').forEach(n => n.classList.remove('on'))
    button.classList.add('on')
    $(button.dataset.tab).classList.add('on')
    if (button.dataset.tab === 'team' && !state.quotas && !state.loadingQuotas) vscode.postMessage({ type: 'quotas' })
  }
})

const grow = () => { $('input').style.height = 'auto'; $('input').style.height = `${$('input').scrollHeight}px` }
const submit = () => {
  const text = $('input').value.trim()
  if (!text || !state.folder) return
  // While the orchestrator works, the text is a comment injected into the running turn.
  vscode.postMessage({ type: state.busy ? 'steer' : 'send', text })
  $('input').value = ''
  grow()
}
$('send').onclick = submit
$('input').oninput = grow
$('input').onkeydown = e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit() }
}
const choose = () => vscode.postMessage({ type: 'orchestrator', agent: $('model').value, effort: $('effort').value, mode: $('mode').value })
$('model').onchange = choose
$('effort').onchange = choose
$('mode').onchange = choose
for (const [id, type] of [['stop', 'stop'], ['reset', 'reset'], ['refresh', 'quotas'], ['install', 'install']]) {
  $(id).onclick = () => vscode.postMessage({ type })
}
$('addProvider').onclick = () => { draft.providers.push({ id: '', type: 'claude', configDir: '' }); renderSettings() }
$('save').onclick = () => vscode.postMessage({ type: 'save', config: draft })
const reply = () => {
  const text = $('reply').value.trim()
  if (text && current) vscode.postMessage({ type: 'forumPost', id: current, text })
}
$('replySend').onclick = reply
$('reply').onkeydown = e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); reply() }
}
$('back').onclick = () => { current = null; renderForum() }
$('openFile').onclick = () => vscode.postMessage({ type: 'openThread', id: current })

function renderChat() {
  const messages = state.session?.messages ?? []
  if (changed('chat', [messages, state.folder])) {
    $('messages').replaceChildren(...(messages.length
      ? messages.map(m => el('div', { className: `msg ${m.who}` }, ...(m.who === 'orchestrator' ? markdown(m.text) : [m.text])))
      : [el('p', { className: 'empty dim', textContent: state.folder ? 'Que la curie délibère : que veux-tu construire ?' : 'Ouvre un dossier de projet pour commencer.' })]))
    $('messages').scrollTop = $('messages').scrollHeight
  }
  const request = state.session?.requests.at(-1)
  const running = request?.agents.filter(a => a.status === 'en cours') ?? []
  $('working').hidden = !state.busy
  $('workingText').textContent = running.length ? `${running.map(a => a.name ?? a.id).join(', ')} au travail` : 'L’orchestrateur réfléchit'
  $('send').title = state.busy ? 'Commenter pendant le travail (Entrée)' : 'Envoyer (Entrée)'
  $('stop').hidden = !state.busy
  $('send').disabled = !state.folder
  $('reset').disabled = state.busy
}

function renderPicker() {
  const config = state.config
  if (!config) return
  const down = new Set((state.quotas?.list ?? []).filter(q => q.error).map(q => q.id))
  const silent = id => state.health?.[id]?.ok === false
  const absent = a => state.clients?.[a.type]?.found === false
  if (changed('picker', [config.agents, [...down], config.agents.map(a => silent(a.id)), state.clients])) {
    $('model').replaceChildren(...config.agents.filter(a => !a.disabled).map(a => el('option', { value: a.id, disabled: down.has(a.provider) || absent(a),
      textContent: `${a.id}${absent(a) ? ' (client non installé)' : silent(a.id) ? ' (ne répond pas)' : down.has(a.provider) ? ' (non connecté)' : a.cost === 'low' ? ' (léger : déconseillé pour piloter)' : ''}` })))
  }
  $('model').value = config.orchestrator.agent
  $('effort').value = config.orchestrator.effort
  $('model').disabled = state.busy
  $('effort').disabled = state.busy
  $('mode').value = config.orchestrator.mode ?? 'squad'
  $('mode').disabled = state.busy
}

const BADGES = { 'prévu': '', 'en cours': 'running', 'terminé': 'done', 'demandé': '', 'interrompu': 'failed', 'refusé': 'failed', error: 'failed' }
const short = n => n < 1000 ? `${n}` : n < 1e6 ? `${(n / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} k` : `${(n / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} M`
const total = list => list.reduce((t, u) => ({ in: t.in + u.in, cached: t.cached + (u.cached ?? 0), out: t.out + u.out }), { in: 0, cached: 0, out: 0 })
const spent = u => `${short(u.in + u.out)} tokens (${short(u.in)} lus${u.cached ? `, dont ${short(u.cached)} en cache` : ''} · ${short(u.out)} écrits)`
const sum = u => u.in + u.out
function memberRow(a, name, usage, teamSpent) {
  const role = a.grade ? GRADES[a.grade] ?? a.grade : 'Agent seul'
  const used = usage.length ? sum(total(usage)) : 0
  return el('div', { className: 'member', title: a.duty || a.task }, avatar(name),
    el('div', { className: 'who' },
      el('div', { className: 'line' }, el('b', { textContent: name }), tag(a.id)),
      el('div', { className: 'dim role', textContent: role }),
      el('progress', { className: 'share', max: Math.max(teamSpent, 1), value: used })),
    el('div', { className: 'stat' }, el('span', { className: `badge ${BADGES[a.status] ?? 'failed'}`, textContent: a.status }),
      el('div', { className: 'num', textContent: usage.length ? short(used) : '—', title: usage.length ? spent(total(usage)) : 'tokens non mesurés' })))
}

// Everything spent on the team's missions, including members who left it.
function teamSpent(t) {
  return sum(total([...Object.values(t.usage).flat(), total(t.orchestrator)]))
}

// One card per team: relaunches on the same thread update it.
function renderTeam() {
  const teams = new Map()
  for (const r of state.session?.requests ?? []) {
    // The team exists as soon as forum_team answers: members not launched yet show as "prévu".
    const planned = (r.team ?? []).filter(m => m.name && !r.agents.some(a => (a.name ?? a.id) === m.name))
      .map(m => ({ id: m.agent, name: m.name, grade: m.grade, duty: m.duty, task: m.duty, status: 'prévu' }))
    const members = [...r.agents, ...planned]
    if (!members.length) continue
    // One card per team; sub-agent and solo runs of the conversation share a single "Délégation" card.
    const key = r.squadThread ?? 'delegation'
    const team = teams.get(key) ?? { missions: [], usage: {}, orchestrator: [] }
    teams.delete(key) // most recently active last
    teams.set(key, team)
    team.name = r.squad ?? team.name
    if (!r.squadThread) team.delegation = true
    team.missions.push(r.title)
    team.members = r.squadThread ? members : [...(team.members ?? []), ...members] // a team: its current composition; delegation: every run
    for (const a of r.agents) (team.usage[a.name ?? a.id] ??= []).push(...Object.values(a.usage ?? {}))
    if (r.tokens) team.orchestrator.push(r.tokens)
  }
  $('teams').replaceChildren(...(teams.size ? [...teams.values()].reverse().map(t => {
    const all = teamSpent(t)
    const lead = total(t.orchestrator)
    return el('article', { className: 'team' },
      el('header', {},
        el('div', { className: 'title' }, el('h3', { textContent: t.name ?? 'Délégation' }),
          el('div', { className: 'dim mission', textContent: t.missions.length > 1 ? `${t.missions.length} missions · dernière : ${t.missions.at(-1)}` : t.missions[0] })),
        all ? el('div', { className: 'chip', title: spent(total([...Object.values(t.usage).flat(), lead])) }, el('b', { textContent: short(all) }), el('span', { textContent: 'tokens' })) : null),
      // One row per named agent: copies of a model are separate agents.
      ...[...Map.groupBy(t.members, a => a.name ?? a.id).entries()].map(([name, runs]) => {
        const a = runs.find(c => c.status === 'en cours') ?? runs.at(-1)
        return memberRow(a, runs.length > 1 && !a.name ? `${name} ×${runs.length}` : name, t.usage[name] ?? [], all)
      }),
      lead.in + lead.out ? el('footer', { className: 'dim', textContent: `dont orchestrateur : ${short(sum(lead))} tokens` }) : null)
  }) : [el('p', { className: 'dim empty', textContent: 'Aucun agent lancé pour l’instant.' })]))
}

// History: the running conversation first, then archived ones (consult, resume, delete).
let viewed = null
const when = at => new Date(at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
function missionsOf(st) {
  return st.requests.map(r => el('div', { className: 'mission-row' },
    el('div', { className: 'line' }, el('b', { textContent: r.title }), r.squad ? el('span', { className: 'model', textContent: r.squad }) : null),
    el('div', { className: 'dim role', textContent: r.agents.length ? r.agents.map(a => `${a.name ?? a.id} (${a.status})`).join(' · ') : 'sans agent' })))
}
function renderHistory() {
  const st = state.session
  const cards = []
  if (st?.messages.length) {
    const tok = st.requests.reduce((t, r) => t + (r.tokens ? r.tokens.in + r.tokens.out : 0) + r.agents.reduce((n, a) => n + Object.values(a.usage ?? {}).reduce((m, u) => m + u.in + u.out, 0), 0), 0)
    cards.push(el('article', { className: 'hist now' },
      el('div', { className: 'ht' }, el('b', { textContent: st.messages.find(m => m.who === 'user')?.text.slice(0, 100) ?? 'Conversation' }), el('span', { className: 'badge running', textContent: 'en cours' })),
      el('div', { className: 'dim hm', textContent: `${st.requests.length} mission${st.requests.length > 1 ? 's' : ''} · ${short(tok)} tokens` }),
      el('div', { className: 'row' }, el('button', { className: 'alt', textContent: 'Ouvrir', onclick: () => closeHistory() }))))
  }
  ;(state.history ?? []).forEach((h, i) => cards.push(el('article', { className: 'hist' },
    el('div', { className: 'ht' }, el('b', { textContent: h.title }), el('span', { className: 'dim when', textContent: when(h.at) })),
    el('div', { className: 'dim hm', textContent: `${h.missions} mission${h.missions > 1 ? 's' : ''}${h.squads.length ? ` · ${h.squads.join(', ')}` : ''} · ${short(h.tokens)} tokens` }),
    el('div', { className: 'row' },
      el('button', { className: 'alt', textContent: 'Consulter', onclick: () => vscode.postMessage({ type: 'historyView', index: i }) }),
      el('button', { className: 'alt', textContent: 'Reprendre', disabled: state.busy, onclick: () => vscode.postMessage({ type: 'historyResume', index: i }) }),
      el('button', { className: 'ghost', textContent: '✕', title: 'Supprimer', onclick: () => vscode.postMessage({ type: 'historyDelete', index: i }) })))))
  $('historyList').replaceChildren(...(cards.length ? cards : [el('p', { className: 'dim empty', textContent: 'Aucun travail archivé. Une conversation est archivée quand tu en commences une nouvelle (＋).' })]))
  $('chatTitle').textContent = st?.messages.find(m => m.who === 'user')?.text.slice(0, 60) ?? 'Nouvelle conversation'
  $('histBtn').classList.toggle('on', !$('historyPanel').hidden)
  $('historyList').hidden = !!viewed
  $('historyDetail').hidden = !viewed
}
function showHistory(index, st) {
  viewed = index
  $('historyBody').replaceChildren(
    el('h3', { textContent: 'Missions' }), ...missionsOf(st),
    el('h3', { textContent: 'Échanges' }),
    ...st.messages.map(m => el('div', { className: `msg ${m.who}` }, ...(m.who === 'orchestrator' ? markdown(m.text) : [m.text]))))
  renderHistory()
}
const closeHistory = () => { viewed = null; $('historyPanel').hidden = true; renderHistory() }
$('histBtn').onclick = () => { if ($('historyPanel').hidden) { viewed = null; $('historyPanel').hidden = false; renderHistory() } else closeHistory() }
$('historyBack').onclick = () => { viewed = null; renderHistory() }
$('historyResume').onclick = () => { if (viewed !== null) { vscode.postMessage({ type: 'historyResume', index: viewed }); viewed = null; closeHistory() } }

const SVG = 'http://www.w3.org/2000/svg'
// SVG attributes rather than inline styles, which the content security policy blocks.
function tube(w) {
  const used = Math.min(Math.max(w.used, 0), 100)
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', '0 0 100 8')
  svg.setAttribute('preserveAspectRatio', 'none')
  for (const [cls, width] of [['track', 100], [`fill${used >= 90 ? ' hot' : used >= 70 ? ' warn' : ''}`, used]]) {
    const rect = document.createElementNS(SVG, 'rect')
    for (const [k, v] of Object.entries({ class: cls, x: 0, y: 0, width, height: 8, rx: 1 })) rect.setAttribute(k, v)
    svg.append(rect)
  }
  return el('div', { className: 'tube', title: `${w.label} : ${w.used} %${w.resets ? ` — reset ${w.resets}` : ''}` },
    el('span', { className: 'lab', textContent: w.label }), svg, el('span', { className: 'pct', textContent: `${w.used} %` }))
}

// A server answers if at least one of its models does.
function localState(provider) {
  const mine = (state.config?.agents ?? []).filter(a => a.provider === provider)
  // Only free chat-completions servers are probed; a paid or other-protocol API is assumed available.
  if (!mine.some(a => (a.api ?? 'openai-completions') === 'openai-completions' && a.cost === 'free')) return 'API'
  const tested = mine.map(a => state.health?.[a.id]).filter(Boolean)
  return !tested.length ? 'à tester' : tested.some(h => h.ok) ? '● répond' : '○ muet'
}

function renderQuota() {
  $('refresh').disabled = state.loadingQuotas
  const t = state.session?.tokens
  $('tokens').textContent = t ? `Orchestrateur : ${t.in.toLocaleString('fr-FR')} tokens lus, ${t.out.toLocaleString('fr-FR')} écrits.` : ''
  if (!changed('quota', [state.quotas, state.loadingQuotas, state.health])) return
  $('quotas').replaceChildren(...(state.loadingQuotas ? [el('p', { className: 'dim', textContent: 'Interrogation des comptes…' })] : (state.quotas?.list ?? []).map(q =>
    el('div', { className: 'gauge', title: q.error ?? (q.local ?? q.plan ?? '') },
      el('div', { className: 'name', textContent: q.id }),
      el('div', { className: 'tubes' }, ...(q.windows ?? []).map(tube),
        q.windows ? null : el('div', { className: 'dim state', textContent: q.api ? localState(q.id) : '⚠' }))))))
}

// Bubble on the right when a team starts talking on the forum; a click opens that thread.
const announced = new Set()
let announcedInit = false
function toast(t, first, reaction) {
  const squad = /### Team: (.+)/.exec(t.entries[0]?.body ?? '')?.[1]?.trim()
  const name = first.author.replace(/ \(.*\)$/, '')
  const emoji = reaction ? [...first.body][0] : null
  const node = el('button', { className: 'toast', title: 'Ouvrir dans le forum', onclick: () => {
    node.remove()
    current = t.id
    document.querySelector('nav [data-tab=forum]').click()
    renderForum()
  } }, avatar(squad ?? t.title),
  el('div', { className: 'who' }, el('b', { textContent: squad ? `${squad} discute` : 'Nouvelle discussion' }),
    el('div', { className: 'dim', textContent: `${name} : ${first.body.replace(/[#*`\n]+/g, ' ').slice(0, 80)}` })),
  el('span', { className: 'x', textContent: '×', title: 'Fermer', onclick: e => { e.stopPropagation(); node.remove() } }))
  const box = $('toasts')
  box.append(node)
  while (box.children.length > 3) box.firstChild.remove()
  setTimeout(() => node.remove(), 9000)
}
const reacted = new Set()
function announce() {
  const away = () => !document.querySelector('nav [data-tab=forum]').classList.contains('on')
  for (const t of (state.threads ?? []).map(parseThread)) {
    for (const e of t.entries.filter(e => e.type === 'REACTION')) {
      const id = `${t.id}:${e.body}`
      if (reacted.has(id)) continue
      reacted.add(id)
      if (announcedInit && (away() || current !== t.id)) toast(t, e, true)
    }
    const first = t.entries.find(e => e.author !== 'orchestrator' && e.author !== 'humain')
    if (!first || announced.has(t.id)) continue
    announced.add(t.id)
    if (announcedInit && !document.querySelector('nav [data-tab=forum]').classList.contains('on')) toast(t, first)
  }
  announcedInit = true
}

let wikiOn = false, wikiFor = null
const WIKI_NAMES = { goal: 'Objectif', status: 'Avancement', decisions: 'Décisions', attempts: 'Essais et impasses', interfaces: 'Interfaces et fichiers', todo: 'À faire', lessons: 'Leçons' }
const wikiText = w => w.replace(/^# Wiki — .*$/m, '').replace(/^<!--.*-->$/gm, '').replace(/^## (\w+)$/gm, (_, k) => `### ${WIKI_NAMES[k] ?? k}`).replace(/\n{3,}/g, '\n\n').trim()
$('wikiBtn').onclick = () => { wikiOn = !wikiOn; renderForum() }
function renderForum() {
  const threads = (state.threads ?? []).map(parseThread)
  const thread = threads.find(t => t.id === current)
  $('threads').hidden = !!thread
  $('conversation').hidden = !thread
  if (!thread) {
    current = null
    seen.bubbles = ''
    $('threads').replaceChildren(...(threads.length ? threads.map(t => {
      const last = t.entries.at(-1)
      return el('button', { className: 'thread', onclick: () => { current = t.id; renderForum() } }, avatar(t.title),
        el('div', { className: 'who' }, el('b', { textContent: t.title }),
          el('div', { className: 'dim', textContent: last ? `${last.author.replace(/ \(.*\)$/, '')} : ${last.body.replace(/[#*`\n]+/g, ' ')}` : '' })),
        el('span', { className: 'dim', textContent: last?.time ?? '' }))
    }) : [el('p', { className: 'empty dim', textContent: 'Aucune discussion dans ce projet.' })]))
    return
  }
  if (wikiFor !== thread.id) { wikiFor = thread.id; wikiOn = false }
  $('wikiBtn').hidden = !thread.wiki
  $('wikiBtn').classList.toggle('on', wikiOn && !!thread.wiki)
  if ($('bubbles').dataset.thread !== thread.id) $('reply').value = ''
  $('threadTitle').textContent = thread.title
  $('threadMembers').textContent = thread.members.length ? thread.members.join(', ') : `${thread.entries.length} messages`
  if (!changed('bubbles', [thread, wikiOn])) return
  const box = $('bubbles')
  if (wikiOn && thread.wiki) { box.dataset.thread = thread.id; box.replaceChildren(el('div', { className: 'msg wiki' }, ...markdown(wikiText(thread.wiki)))); return }
  const first = box.dataset.thread !== thread.id
  const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 60
  box.dataset.thread = thread.id
  let day = ''
  box.replaceChildren(...thread.entries.flatMap(e => {
    if (e.type === 'REACTION') return [el('div', { className: 'react' }, el('span', { className: 'e', textContent: [...e.body][0] }), el('span', { textContent: [...e.body].slice(1).join('').trim() }), el('span', { className: 'dim', textContent: e.time }))]
    const right = e.author === 'orchestrator' || e.author === 'humain'
    const name = e.author.replace(/ \(.*\)$/, '')
    const account = /\((.*)\)$/.exec(e.author)?.[1]
    const bubble = el('div', { className: `bubble ${right ? 'right' : ''} ${e.type}` },
      el('div', { className: `author t${color(name)}` }, name, tag(account ?? name), e.to ? ` → ${e.to}` : null),
      el('div', { className: 'msg' }, ...markdown(e.body.split('### Team protocol')[0].replace('### Team:', '### 👥').replace('### Goal', '### Objectif').replace('### Done when', '### Terminé quand').replace('### Members', '### Équipe'))),
      el('div', { className: 'meta' }, el('span', { textContent: TYPES[e.type.toLowerCase()] ?? e.type }), el('span', { textContent: e.time })))
    const separator = e.date !== day ? el('div', { className: 'day', textContent: e.date }) : null
    day = e.date
    return separator ? [separator, bubble] : [bubble]
  }))
  if (first || atEnd) box.scrollTop = box.scrollHeight
}

// Roughly 4 characters per token.
const policySize = () => { $('policySize').textContent = `≈ ${Math.round($('policy').value.length / 4).toLocaleString('fr-FR')} tokens par appel.` }
const setPolicy = text => { $('policy').value = text; policySize() }
$('policy').oninput = policySize
$('policySave').onclick = () => vscode.postMessage({ type: 'savePolicy', text: $('policy').value })
$('policyDefault').onclick = () => vscode.postMessage({ type: 'defaultPolicy' })

function field(object, key, label, options) {
  const input = options ? el('select', {}, ...options.map(([value, text]) => el('option', { value, textContent: text }))) : el('input')
  input.value = object[key] ?? ''
  input.oninput = () => { object[key] = input.value }
  return el('label', {}, label, input)
}

const openCards = new WeakSet()
const catalogs = new Map() // address -> { models } | { error } | { loading }
const KNOWN = { claude: ['opus', 'sonnet', 'haiku'] }

function fetchModels(p) {
  const address = (p.baseURL ?? '').trim()
  if (p.type !== 'openai' || !address || catalogs.has(address)) return
  catalogs.set(address, { loading: true })
  vscode.postMessage({ type: 'models', address, apiKeyEnv: p.apiKeyEnv, api: p.api })
}

function receiveModels({ address, baseURL, models, error }) {
  catalogs.set(address, error ? { error } : { models })
  if (baseURL && baseURL !== address) catalogs.set(baseURL, { models })
  let added = 0
  if (!error) for (const p of draft?.providers ?? []) if (p.type === 'openai' && [address, baseURL].includes((p.baseURL ?? '').trim())) added += adopt(p, models)
  renderSettings()
  if (added) vscode.postMessage({ type: 'save', config: draft }) // new models are usable (and selectable) at once
}

// Every model a provider serves becomes usable by the orchestrator; the level is guessed from the name.
const LOW = /mini|small|flash|lite|haiku|nano|instant|\b(1|3|7|8|9)b\b/i, HIGH = /opus|large|\bpro\b|reason|think|ultra|max|\bo[134]\b|r1|(70|120|235|405)b/i
const levelOf = (p, name) => !p.apiKeyEnv ? 'free' : HIGH.test(name) ? 'high' : LOW.test(name) ? 'low' : 'medium'
function adopt(p, names) {
  let count = 0
  const have = new Set(draft.models.filter(m => m.provider === p.id).map(m => m.model))
  const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  for (const name of names.filter(n => !have.has(n)).slice(0, 25)) {
    const base = slug(`${p.id}-${name}`).slice(0, 26) || 'modele'
    let id = base, n = 2
    while (draft.models.some(m => m.id === id)) id = `${base}-${n++}`
    draft.models.push({ id, provider: p.id, model: name, cost: levelOf(p, name), strengths: '', weaknesses: '', tasks: '' })
    count++
  }
  return count
}

function providerModels(p) {
  const catalog = p.type === 'openai' ? catalogs.get((p.baseURL ?? '').trim()) : null
  const names = [...new Set([...draft.models.filter(m => m.provider === p.id).map(m => m.model), ...(catalog?.models ?? KNOWN[p.type] ?? [])])]
  const status = catalog?.loading ? ' — interrogation…' : catalog?.error ? ` — liste indisponible (${catalog.error})` : ''
  return el('div', { className: 'group' }, el('div', { className: 'dim', textContent: `${p.id}${status}` }),
    el('div', { className: 'modelbox', textContent: names.join('\n') || '—' }))
}

const check = (checked, onchange, text) => el('label', {}, el('input', { type: 'checkbox', className: 'check', checked, onchange: e => onchange(e.target.checked) }), ` ${text}`)

function card(object, title, list, ...content) {
  if (!object.id) openCards.add(object)
  const node = el('details', { className: 'card', open: openCards.has(object) }, el('summary', { textContent: title }), ...content.filter(Boolean),
    el('div', { className: 'row' }, el('button', { className: 'alt', textContent: 'Supprimer', onclick: () => { list.splice(list.indexOf(object), 1); renderSettings() } })))
  node.ontoggle = () => { node.open ? openCards.add(object) : openCards.delete(object) }
  return node
}

function providerCard(p) {
  const presets = state.presets ?? []
  const current = p.type !== 'openai' ? p.type : (presets.find(t => t.baseURL && t.baseURL === p.baseURL)?.id ?? 'custom')
  const type = el('label', {}, 'Type', el('select', { onchange: e => {
    const v = e.target.value
    if (v === 'claude' || v === 'codex') { p.type = v; delete p.baseURL; delete p.apiKeyEnv; delete p.api; p.configDir ||= v === 'codex' ? '~/.codex' : '~/.claude-perso' }
    else {
      const t = presets.find(x => x.id === v)
      p.type = 'openai'; delete p.configDir
      Object.assign(p, { api: t.api, baseURL: t.baseURL, apiKeyEnv: t.apiKeyEnv })
      if (!p.id) p.id = t.id
    }
    renderSettings()
  } }, el('option', { value: 'claude', textContent: 'Claude Code (abonnement)' }), el('option', { value: 'codex', textContent: 'Codex (abonnement)' }),
    ...presets.map(t => el('option', { value: t.id, textContent: t.label }))))
  type.querySelector('select').value = current
  let specific
  if (p.type === 'openai') {
    const protocol = field(p, 'api', 'Protocole', [['openai-completions', 'Compatible OpenAI (chat completions)'], ['openai-responses', 'OpenAI Responses'], ['anthropic-messages', 'Anthropic Messages'], ['google-generative-ai', 'Google Gemini']])
    protocol.querySelector('select').onchange = e => { p.api = e.target.value }
    specific = [protocol, field(p, 'baseURL', 'Adresse de l’API (ex. https://api.openai.com/v1 ou http://localhost:11434)'), field(p, 'apiKeyEnv', 'Nom de la variable qui contient la clé (vide si aucune)'),
      el('div', { className: 'dim', textContent: 'La clé elle-même ne se saisit pas ici : ajoute une ligne NOM=clé dans ~/.config/curia/keys.env.' })]
  } else {
    const c = state.clients?.[p.type]
    specific = [c ? el('div', { className: c.found ? 'dim' : 'failure', textContent: c.found ? `Ce fournisseur nécessite le client ${c.name} (installé).` : `Ce fournisseur nécessite le client ${c.name}, qui n’est pas installé. Dans un terminal : ${c.install}` }) : null,
      c && !c.found ? el('div', {}, el('a', { href: c.url, textContent: `Page d’installation de ${c.name} : ${c.url}` })) : null,
      field(p, 'configDir', 'Dossier du compte (ex. ~/.claude-perso)'),
      el('div', { className: 'row' }, el('button', { className: 'alt', textContent: 'Connexion', onclick: () => vscode.postMessage({ type: 'login', id: p.id }) }))]
  }
  return card(p, p.id || 'Nouveau fournisseur', draft.providers, field(p, 'id', 'Nom (minuscules et tirets)'), type, ...specific)
}

function renderSettings() {
  if (!draft) return
  const o = draft.orchestrator
  $('orchestrator').replaceChildren(`Orchestrateur : ${o.agent} (${o.effort}), à choisir dans Discussion.`,
    check(!!draft.claudeCommands, on => { draft.claudeCommands = on }, 'Autoriser les agents Claude à exécuter des commandes (mode « auto » de Claude Code)'))
  $('providers').replaceChildren(...draft.providers.map(providerCard))
  draft.models = draft.models.filter(m => draft.providers.some(p => p.id === m.provider))
  draft.providers.forEach(fetchModels)
  $('models').replaceChildren(...draft.providers.map(providerModels))
}

// First launch of a Marketplace install: nothing works until the engine is set up.
function renderSetup(s) {
  document.body.classList.add('needs-setup')
  $('setup').hidden = false
  $('setup').replaceChildren(
    el('h3', { textContent: s.update ? 'Mise à jour de CUR.IA' : 'Installation de CUR.IA' }),
    s.supported
      ? el('p', { className: 'dim', textContent: s.update ? 'Ta configuration est conservée.' : 'Une seule fois : CUR.IA télécharge son moteur (plus d’1 Go, quelques minutes). Tu n’as rien à faire.' })
      : el('p', { className: 'failure', textContent: 'CUR.IA ne fonctionne pas sur ce système (Linux, macOS ou Windows en x64 ou arm64 attendus).' }),
    s.error ? el('p', { className: 'failure', textContent: s.error }) : null,
    s.installing ? el('p', { textContent: `${s.installing.step}…` }) : null,
    s.installing ? el('pre', { className: 'setuplog', textContent: s.installing.log }) : null,
    s.error && !s.installing ? el('div', { className: 'row' }, el('button', { textContent: 'Réessayer', onclick: () => vscode.postMessage({ type: 'prepare' }) })) : null)
}

window.addEventListener('message', ({ data }) => {
  if (data.type === 'setup') return renderSetup(data)
  if (data.type === 'models') return receiveModels(data)
  if (data.type === 'policy') return setPolicy(data.text)
  if (data.type === 'restore') { if (!$('input').value) { $('input').value = data.text; grow() } return }
  if (data.type === 'forumPosted') return ($('reply').value = '') // kept if the post failed
  if (data.type === 'historyView') return showHistory(data.index, data.state)
  if (data.type !== 'state') return
  document.body.classList.remove('needs-setup')
  $('setup').hidden = true
  state = data
  renderChat()
  renderPicker()
  renderTeam()
  renderQuota()
  renderHistory()
  renderForum()
  announce()
  if (data.policy && changed('policy', data.policy)) setPolicy(data.policy)
  // Rebuild the form only when the saved file changes, not on every refresh.
  if (data.config && changed('config', data.config)) {
    draft = JSON.parse(JSON.stringify(data.config))
    renderSettings()
  }
})
vscode.postMessage({ type: 'ready' })
