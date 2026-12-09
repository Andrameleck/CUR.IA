// Which local agents really answer? A one-token request per model, with the
// server's default settings (what dsh will get). Result: config/health.json.
const fs = require('fs')
const path = require('path')

const FILE = path.join(__dirname, '..', 'config', 'health.json')
const FRESH_MS = 30 * 60 * 1000

function read() {
  try { return JSON.parse(fs.readFileSync(FILE, 'utf8')) } catch { return {} }
}

// Only free servers speaking chat-completions are probed (Ollama, vLLM, shared gateways...: they may be down or out of
// memory). A paid or other-protocol API is assumed available: probing it would spend money for nothing.
const needsProbe = a => a.type === 'openai' && (a.api ?? 'openai-completions') === 'openai-completions' && a.cost === 'free'

// A result only holds for the same server and model.
const keyOf = a => `${a.baseURL} ${a.model}`

async function probe(a) {
  const key = a.apiKeyEnv ? process.env[a.apiKeyEnv] : ''
  const headers = { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) }
  const root = a.baseURL.replace(/\/v1\/?$/, '')
  const messages = [{ role: 'user', content: 'ok' }]
  try {
    // Ollama: unload right after, unless somebody already had it loaded.
    const ps = await fetch(`${root}/api/ps`, { headers, signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : null).catch(() => null)
    const response = ps
      ? await fetch(`${root}/api/chat`, { method: 'POST', headers, signal: AbortSignal.timeout(180000),
        body: JSON.stringify({ model: a.model, messages, stream: false, options: { num_predict: 1 }, ...(ps.models?.some(m => m.name === a.model) ? {} : { keep_alive: 0 }) }) })
      : await fetch(`${a.baseURL.replace(/\/$/, '')}/chat/completions`, { method: 'POST', headers, signal: AbortSignal.timeout(180000),
        body: JSON.stringify({ model: a.model, messages, max_tokens: 1 }) })
    if (response.ok) return { ok: true }
    const text = await response.text()
    return { ok: false, error: /out of memory/i.test(text) ? 'mémoire GPU insuffisante' : `HTTP ${response.status}` }
  } catch (error) {
    return { ok: false, error: error.name === 'TimeoutError' ? 'pas de réponse' : error.cause?.code ?? error.message }
  }
}

let running = null

// One model at a time: loading several at once would fill the server's memory.
function check(agents, { force = false } = {}) {
  running ??= (async () => {
    const results = read()
    for (const a of agents.filter(x => needsProbe(x) && !x.disabled)) {
      const known = results[a.id]
      if (!force && known?.key === keyOf(a) && Date.now() - known.at < FRESH_MS) continue
      results[a.id] = { ...(await probe(a)), key: keyOf(a), at: Date.now() }
      fs.writeFileSync(FILE, `${JSON.stringify(results, null, 2)}\n`)
    }
    return results
  })().finally(() => { running = null })
  return running
}

const answers = (a, results = read()) => results[a.id]?.key === keyOf(a) && results[a.id].ok === true

module.exports = { read, check, answers, needsProbe }
if (require.main === module) {
  const config = require('./config')
  check(config.load().agents, { force: true }).then(r => {
    for (const [id, v] of Object.entries(r)) console.log(id, v.ok ? 'répond' : v.error)
    config.generate()
  })
}
