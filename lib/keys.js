// API keys, kept out of the repository: ~/.config/curia/keys.env (the former ~/.config/agent-harness/keys.env is still read)
// (NAME=value lines). Read into the environment that dsh inherits.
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

module.exports = { FILE, loadKeys }
