// The subscription providers (claude, codex) only work through their official client.
const fs = require('fs')
const os = require('os')
const path = require('path')

const CLIENTS = {
  claude: { name: 'Claude Code', command: 'claude', bundled: `@anthropic-ai/claude-agent-sdk-${process.platform}-${process.arch}/claude`, install: 'npm install -g @anthropic-ai/claude-code', url: 'https://code.claude.com/docs/en/setup' },
  codex: { name: 'Codex', command: 'codex', bundled: '.bin/codex', install: 'npm install -g @openai/codex', url: 'https://github.com/openai/codex' },
}

const runnable = file => { try { fs.accessSync(file, fs.constants.X_OK); return fs.statSync(file).isFile() } catch { return false } }

// Path of the client: the copy installed with the dsh profiles, else the system command. null if absent.
function find(type) {
  const c = CLIENTS[type]
  if (!c) return null
  const profiles = path.join(process.env.DSH_HOME || path.join(os.homedir(), '.dsh'), 'profiles')
  const places = [...['agents', 'agents-cli'].map(p => path.join(profiles, p, 'node_modules', c.bundled)),
    ...(process.env.PATH || '').split(path.delimiter).filter(Boolean).map(d => path.join(d, c.command))]
  return places.find(runnable) ?? null
}

const status = () => Object.fromEntries(Object.entries(CLIENTS).map(([type, c]) => [type, { name: c.name, install: c.install, url: c.url, found: !!find(type) }]))
const missing = type => `client ${CLIENTS[type].name} non installé : ${CLIENTS[type].install} (${CLIENTS[type].url})`

module.exports = { find, status, missing }
