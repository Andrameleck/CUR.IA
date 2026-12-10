// Reasoning levels each model offers. Codex lists them per model; Claude Code lists them in its help (neither costs a
// model call). APIs do not declare them: their server is probed once, or the provider's setting decides.
const fs = require('fs')
const { execFile } = require('child_process')
const { EFFORTS, LEVELS, EFFORT_CACHE: FILE, reasons, expand } = require('./config')
const clients = require('./clients')
const { loadKeys } = require('./keys')
const { codexCall } = require('./quota')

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

// A server takes a level if it refuses a meaningless one, naming it, and accepts a real one. A refused request costs
// nothing; the accepted one is cut after a few tokens.
async function probe(a) {
  const responses = a.api === 'openai-responses'
  const key = a.apiKeyEnv ? process.env[a.apiKeyEnv] : ''
  const ask = effort => fetch(`${a.baseURL.replace(/\/+$/, '')}/${responses ? 'responses' : 'chat/completions'}`, {
    method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify(responses ? { model: a.model, input: 'hi', max_output_tokens: 16, reasoning: { effort } }
      : { model: a.model, messages: [{ role: 'user', content: 'hi' }], max_tokens: 1, reasoning_effort: effort }),
  })
  const bad = await ask('nonsense')
  if (![400, 422].includes(bad.status)) return bad.status === 200 ? false : null // null: could not tell
  if (!/reasoning/i.test(await bad.text())) return false
  const good = await ask('low')
  return good.ok ? true : [400, 422].includes(good.status) ? false : null
}

async function apiLevels(a, before) {
  const key = `${a.baseURL} ${a.model} ${a.reasoning ?? ''}`
  const usable = (levels, extra) => ({ levels, default: 'medium', ...extra })
  if (a.reasoning === 'yes' || a.reasoning === 'no' || ['anthropic-messages', 'google-generative-ai'].includes(a.api)) return usable(reasons(a) ? LEVELS : [], { key })
  if (before?.key === key) return before
  const answer = await probe(a).catch(() => null)
  // An unreachable server is asked again next time.
  return usable(answer ? LEVELS : [], answer === null ? {} : { key })
}

// model id -> { levels, default }. An empty list: the level can not be chosen.
// force: probe the API servers again.
async function refresh(agents, { force = false } = {}) {
  loadKeys()
  const before = force ? {} : read()
  const once = new Map() // one question per client or account
  const ask = (key, run) => once.get(key) ?? once.set(key, run()).get(key)
  const entries = await Promise.all(agents.map(async a => {
    if (a.type === 'claude') return [a.id, { levels: await ask('claude', claudeLevels), default: 'low' }]
    if (a.type !== 'codex') return [a.id, await apiLevels(a, before[a.id])]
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
