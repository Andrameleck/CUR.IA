// Reasoning levels each model offers as orchestrator, asked to the official CLIs (no model call).
// Codex lists them per model; Claude Code lists them in its help; APIs declare none.
const fs = require('fs')
const path = require('path')
const { execFile } = require('child_process')
const { ROOT, EFFORTS, expand } = require('./config')
const clients = require('./clients')
const { codexCall } = require('./quota')

const FILE = path.join(ROOT, 'config', 'efforts.json')
const USUAL = ['low', 'medium', 'high'] // when the client can not be asked
const known = list => list.filter(e => EFFORTS.includes(e))

function claudeLevels() {
  const client = clients.command('claude')
  if (!client) return Promise.resolve(USUAL)
  return new Promise(resolve => {
    execFile(client.file, [...client.args, '--help'], { timeout: 30000 }, (error, out) => {
      const found = known((/--effort <level>[^(]*\(([^)]*)\)/.exec(out ?? '')?.[1] ?? '').split(',').map(s => s.trim()))
      resolve(found.length ? found : USUAL)
    })
  })
}

// model id -> { levels, default }. An empty list: the level can not be chosen.
async function refresh(agents) {
  const once = new Map() // one question per client or account
  const ask = (key, run) => once.get(key) ?? once.set(key, run()).get(key)
  const entries = await Promise.all(agents.map(async a => {
    if (a.type === 'claude') return [a.id, { levels: await ask('claude', claudeLevels), default: 'low' }]
    if (a.type !== 'codex') return [a.id, { levels: [] }]
    const reply = clients.command('codex') ? await ask(a.provider, () => codexCall(expand(a.configDir), 'model/list')) : {}
    const model = reply.result?.data?.find(m => (m.model ?? m.id) === a.model)
    const levels = known((model?.supportedReasoningEfforts ?? []).map(e => e.reasoningEffort))
    return [a.id, levels.length ? { levels, default: model.defaultReasoningEffort } : { levels: USUAL, default: 'low' }]
  }))
  const all = Object.fromEntries(entries)
  fs.writeFileSync(FILE, JSON.stringify(all))
  return all
}

const read = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')) } catch { return {} } }

// The wanted level if the model offers it, else its default.
function fit(wanted, info) {
  const levels = info?.levels ?? []
  if (!levels.length || levels.includes(wanted)) return wanted
  return levels.includes(info.default) ? info.default : levels[0]
}

module.exports = { refresh, read, fit }
