// What this machine already offers: local model servers that answer, API keys already set, and subscription
// accounts. No provider comes before another, and no key is sent anywhere.
const fs = require('fs')
const os = require('os')
const path = require('path')
const { loadKeys } = require('./keys')
const { listModels } = require('./models')
const PRESETS = require('./presets.json')

const SUBSCRIPTIONS = [
  { type: 'claude', label: 'Claude Code (subscription)', folder: '.claude' },
  { type: 'codex', label: 'Codex (subscription)', folder: '.codex' },
]
const local = p => /^http:\/\/localhost[:/]/.test(p.baseURL)

function subscribed({ type, folder }) {
  const exts = process.platform === 'win32' ? ['.exe', '.cmd'] : ['']
  const onPath = (process.env.PATH || '').split(path.delimiter).filter(d => d && !d.includes('node_modules'))
    .some(d => exts.some(ext => fs.existsSync(path.join(d, type + ext))))
  return onPath || fs.existsSync(path.join(os.homedir(), folder))
}

// [{ id, label, note, provider }], provider being the entry to put in config/providers.json.
async function providers() {
  loadKeys()
  const api = (p, baseURL, note) => ({ id: p.id, label: p.label, note, provider: { id: p.id, type: 'openai', api: p.api, baseURL, apiKeyEnv: p.apiKeyEnv } })
  const servers = await Promise.all(PRESETS.filter(local).map(async p => {
    try {
      const { baseURL, models } = await listModels(p.baseURL, p.apiKeyEnv, p.api)
      return api(p, baseURL, `${models.length} model${models.length > 1 ? 's' : ''}`)
    } catch { return null }
  }))
  const keys = PRESETS.filter(p => p.baseURL && !local(p) && process.env[p.apiKeyEnv]).map(p => api(p, p.baseURL, `key ${p.apiKeyEnv}`))
  const accounts = SUBSCRIPTIONS.filter(subscribed).map(s => ({ id: s.type, label: s.label, note: 'account found', provider: { id: s.type, type: s.type, configDir: `~/${s.folder}` } }))
  return [...servers.filter(Boolean), ...keys, ...accounts]
}

module.exports = { providers }
