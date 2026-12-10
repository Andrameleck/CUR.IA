// API keys, kept out of the repository: ~/.config/curia/keys.env (the former ~/.config/agent-harness/keys.env is still read)
// (NAME=value lines). Read into the environment that dsh inherits. A key typed in the settings is saved there too:
// the configuration only holds the name of its variable.
const fs = require('fs')
const os = require('os')
const path = require('path')

const NEW = path.join(os.homedir(), '.config', 'curia', 'keys.env')
const OLD = path.join(os.homedir(), '.config', 'agent-harness', 'keys.env')
const FILE = !fs.existsSync(NEW) && fs.existsSync(OLD) ? OLD : NEW

function loadKeys() {
  let text = ''
  try { text = fs.readFileSync(FILE, 'utf8') } catch { return }
  for (const line of text.split('\n')) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=\s*(.*?)\s*$/)
    const value = match?.[2].replace(/^(["'])(.*)\1$/, '$2')
    if (value) process.env[match[1]] = value
  }
}

// Writes one key, keeping the other lines. The file is readable by its owner only.
function saveKey(name, value) {
  const key = String(value).trim()
  if (!/^[A-Za-z_]\w*$/.test(name)) throw new Error(`invalid variable name: ${name}`)
  if (!key || /\s/.test(key)) throw new Error('an API key has no spaces or line breaks: paste only the key')
  let lines = []
  try { lines = fs.readFileSync(FILE, 'utf8').split('\n') } catch {}
  const mine = new RegExp(`^\\s*(?:export\\s+)?${name}\\s*=`)
  lines = lines.filter(l => !mine.test(l))
  while (lines.at(-1) === '') lines.pop()
  fs.mkdirSync(path.dirname(FILE), { recursive: true, mode: 0o700 })
  fs.writeFileSync(FILE, `${[...lines, `${name}=${key}`].join('\n')}\n`, { mode: 0o600 })
  fs.chmodSync(FILE, 0o600)
  process.env[name] = key
}

// Moves the keys typed in the settings out of the configuration, before it is saved. A provider keeps its variable
// name, unless it has none or shares it with another: then it gets its own.
function storeTyped(providers) {
  for (const p of providers) {
    const typed = p.key
    delete p.key
    if (!typed?.trim() || p.type !== 'openai') continue
    const shared = providers.some(o => o !== p && o.apiKeyEnv === p.apiKeyEnv)
    if (!p.apiKeyEnv || shared) p.apiKeyEnv = `CURIA_${String(p.id).toUpperCase().replace(/[^A-Z0-9]/g, '_')}_KEY`
    saveKey(p.apiKeyEnv, typed)
  }
}

module.exports = { FILE, loadKeys, saveKey, storeTyped }
