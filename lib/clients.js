// The subscription providers (claude, codex) only work through their official client.
const fs = require('fs')
const os = require('os')
const path = require('path')

const EXE = process.platform === 'win32' ? '.exe' : ''
const CLIENTS = {
  claude: { name: 'Claude Code', command: 'claude', bundled: `@anthropic-ai/claude-agent-sdk-${process.platform}-${process.arch}/claude${EXE}`, install: 'npm install -g @anthropic-ai/claude-code', url: 'https://code.claude.com/docs/en/setup' },
  codex: { name: 'Codex', command: 'codex', bundled: '@openai/codex/bin/codex.js', install: 'npm install -g @openai/codex', url: 'https://github.com/openai/codex' },
}

// A .js file is run with node: it needs no executable bit.
const runnable = file => { try { if (!file.endsWith('.js')) fs.accessSync(file, fs.constants.X_OK); return fs.statSync(file).isFile() } catch { return false } }

// Path of the client: the copy installed with the dsh profiles, else the system command. null if absent.
function find(type) {
  const c = CLIENTS[type]
  if (!c) return null
  const profiles = path.join(process.env.DSH_HOME || path.join(os.homedir(), '.dsh'), 'profiles')
  const places = [...['agents', 'agents-cli'].map(p => path.join(profiles, p, 'node_modules', c.bundled)),
    ...(process.env.PATH || '').split(path.delimiter).filter(Boolean).map(d => path.join(d, c.command + EXE))]
  return places.find(runnable) ?? null
}

// How to start it: { file, args } to put before its own arguments. null if absent.
function command(type) {
  const found = find(type)
  if (!found) return null
  return found.endsWith('.js') ? { file: 'node', args: [found] } : { file: found, args: [] }
}

const status = () => Object.fromEntries(Object.entries(CLIENTS).map(([type, c]) => [type, { name: c.name, install: c.install, url: c.url, found: !!find(type) }]))
const missing = type => `${CLIENTS[type].name} client not installed: ${CLIENTS[type].install} (${CLIENTS[type].url})`

module.exports = { find, command, status, missing }
