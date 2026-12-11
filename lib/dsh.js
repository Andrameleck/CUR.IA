// The engine MYRMIND runs on (dsh), installed by the user, and the runtimes of the subscriptions, which are only
// downloaded for the providers in use.
const { execSync } = require('child_process')
const fs = require('fs')
const os = require('os')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
// dsh is a release candidate: MYRMIND accepts the versions it was tested with, not whatever comes next.
const TESTED = ['0.2.2-rc.5']
const OWN = path.join(ROOT, 'node_modules', '@deepseek-ai', 'dsh')
// {"dir": "..."}: the dsh of the user, found at setup. Without it, the one of the repository (npm install).
const CHOICE = path.join(ROOT, 'config', 'dsh.json')

const versionOf = dir => {
  try {
    const p = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'))
    return p.name === '@deepseek-ai/dsh' ? p.version : null
  } catch { return null }
}

const chosen = () => { try { return JSON.parse(fs.readFileSync(CHOICE, 'utf8')).dir } catch { return null } }
const dir = () => chosen() ?? OWN
const bin = () => path.join(dir(), 'lib', 'bin.js')

// The dsh installed on this machine: { dir, version, compatible }, or null.
function find() {
  const at = place => { const version = versionOf(place); return version ? { dir: place, version, compatible: TESTED.includes(version) } : null }
  for (const d of (process.env.PATH || '').split(path.delimiter).filter(d => d && !d.includes('node_modules'))) {
    // npm on Unix: the command is a link into the package. On Windows: the package is beside dsh.cmd.
    const places = [path.join(d, 'node_modules', '@deepseek-ai', 'dsh')]
    try { places.unshift(path.dirname(path.dirname(fs.realpathSync(path.join(d, 'dsh'))))) } catch {}
    for (const place of places) if (at(place)) return at(place)
  }
  // An editor started from the desktop may not have npm's global commands on its PATH.
  try { return at(path.join(execSync('npm root -g', { encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'ignore'] }).trim(), '@deepseek-ai', 'dsh')) } catch { return null }
}

// Why the dsh found at setup cannot be used any more, or '' if all is well.
function problem() {
  const mine = chosen()
  if (!mine) return ''
  const version = versionOf(mine)
  if (!version) return `dsh is no longer in ${mine}`
  return TESTED.includes(version) ? '' : `your dsh is now version ${version}; MYRMIND was tested with ${TESTED.join(', ')}`
}

const RUNTIMES = {
  claude: { name: 'Claude Code', plugin: 'dsh-subagent-claude-code', size: 'about 420 MB' },
  codex: { name: 'Codex', plugin: 'dsh-subagent-codex', size: 'about 430 MB' },
}

const installed = type => {
  const profiles = path.join(process.env.DSH_HOME || path.join(os.homedir(), '.dsh'), 'profiles')
  return fs.existsSync(path.join(profiles, 'agents-cli', 'node_modules', '@deepseek-ai', RUNTIMES[type].plugin))
}

// The runtimes the providers need and that are not there yet.
const missing = providers => [...new Set(providers.map(p => p.type))].filter(t => RUNTIMES[t] && !installed(t))

module.exports = { TESTED, CHOICE, RUNTIMES, dir, bin, find, problem, installed, missing }
