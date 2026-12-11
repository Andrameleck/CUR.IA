// Marketplace install: the extension carries its own files (engine/) and sets them up in its storage folder. Node.js
// and dsh belong to the user: it never installs them by itself, it offers a button that runs the command in a
// terminal. Nothing of the user's is in engine/, so copying it again on an update keeps their configuration.
const fs = require('fs')
const path = require('path')
const { spawn, execFile } = require('child_process')

const EMBEDDED = path.join(__dirname, 'engine')
const embedded = () => fs.existsSync(path.join(EMBEDDED, 'package.json'))
const version = require('./package.json').version
const marker = dir => path.join(dir, '.ready')
const ready = dir => { try { return fs.readFileSync(marker(dir), 'utf8').trim() === version } catch { return false } }
// Set up before, with a dsh of the user's: an update can go ahead by itself.
const installed = dir => fs.existsSync(marker(dir)) && fs.existsSync(path.join(dir, 'config', 'dsh.json'))

const WINDOWS = process.platform === 'win32'
const supported = () => ['linux', 'darwin', 'win32'].includes(process.platform)
// shell on Windows: npm is npm.cmd there. Only fixed arguments go through it.
const run = (command, args) => new Promise(resolve => execFile(command, args, { timeout: 15000, shell: WINDOWS }, (error, out) => resolve(error ? null : String(out).trim())))

const MIN_NODE = 20
const recent = node => Number(node?.slice(1).split('.')[0]) >= MIN_NODE

// The version of Node.js, or null if there is none recent enough (with npm).
async function nodeVersion() {
  const [node, npm] = await Promise.all([run('node', ['--version']), run('npm', ['--version'])])
  return npm && recent(node) ? node : null
}

// How to get Node.js: a command where the system has a package manager for it without sudo, else its download page.
async function nodeFix() {
  if (await nodeVersion()) return null
  const old = await run('node', ['--version'])
  const action = old && !recent(old) ? 'Update' : 'Install'
  const verb = action === 'Update' ? 'upgrade' : 'install'
  let command = null
  if (WINDOWS && await run('winget', ['--version'])) command = `winget ${verb} -e --id OpenJS.NodeJS.LTS`
  else if (process.platform === 'darwin' && await run('brew', ['--version'])) command = `brew ${verb} node`
  const why = old && !recent(old) ? `Node.js ${old.slice(1)} is too old, MYRMIND needs ${MIN_NODE} or later` : old ? 'npm is not found' : 'Node.js is not installed'
  return { name: 'Node.js', action, why, command, url: 'https://nodejs.org/en/download' }
}

function dshFix(found, tested) {
  if (found?.compatible) return null
  const why = found ? `dsh ${found.version} is installed, MYRMIND needs ${tested}` : 'dsh is not installed'
  return { name: 'dsh', action: found ? 'Update' : 'Install', why, command: `npm install -g @deepseek-ai/dsh@${tested}` }
}

// What is missing or outdated among Node.js and dsh. Node.js comes first: dsh is installed with its npm.
async function requirements() {
  const dsh = require(path.join(EMBEDDED, 'lib', 'dsh.js'))
  const [node, forNode] = await Promise.all([nodeVersion(), nodeFix()])
  const found = dsh.find(), version = dsh.TESTED.at(-1)
  return { node, found, version, fixes: [forNode, dshFix(found, version)].filter(Boolean) }
}

function step(command, args, cwd, log) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], shell: WINDOWS && command === 'npm', windowsHide: true })
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', log)
    child.on('error', reject)
    child.on('close', code => code === 0 ? resolve() : reject(new Error(`“${command} ${args.join(' ')}” failed (code ${code})`)))
  })
}

// What the machine has: Node.js, dsh and model providers.
async function check() {
  const [needs, providers] = await Promise.all([requirements(), require(path.join(EMBEDDED, 'lib', 'detect.js')).providers()])
  return { ...needs, providers }
}

// choices: { dsh: folder of the user's dsh; providers: those to configure } on a first setup; absent on an update,
// which keeps what was chosen. progress(label) before each step, log(text) for the raw output.
async function install(dir, choices, progress, log) {
  progress('Copying MYRMIND')
  fs.rmSync(marker(dir), { force: true })
  fs.mkdirSync(dir, { recursive: true })
  fs.cpSync(EMBEDDED, dir, { recursive: true })
  const config = path.join(dir, 'config', 'providers.json')
  if (choices) {
    fs.writeFileSync(path.join(dir, 'config', 'dsh.json'), JSON.stringify({ dir: choices.dsh }))
    // An existing configuration is kept.
    if (!fs.existsSync(config)) fs.writeFileSync(config, `${JSON.stringify(require(path.join(EMBEDDED, 'lib', 'starter.js')).starter(choices.providers), null, 2)}\n`)
  }
  await step('node', ['lib/starter.js'], dir, log)
  // dsh is the user's: only the package manager its profiles need is downloaded.
  const manifest = path.join(dir, 'package.json')
  fs.writeFileSync(manifest, JSON.stringify({ ...JSON.parse(fs.readFileSync(manifest, 'utf8')), dependencies: {} }, null, 2))
  fs.rmSync(path.join(dir, 'package-lock.json'), { force: true })
  progress('Downloading the package manager')
  await step('npm', ['install', '--no-audit', '--no-fund'], dir, log)
  progress('Creating profiles')
  await step('node', ['scripts/setup-profile.js'], dir, log)
  progress('Installing skills and forum')
  await step('node', ['scripts/install-agent-tools.js'], dir, log)
  fs.writeFileSync(marker(dir), `${version}\n`)
}

// Downloads the runtimes of providers added since the first install, then gives their accounts the skills and forum.
async function addRuntimes(dir, log) {
  await step('node', ['scripts/setup-profile.js'], dir, log)
  await step('node', ['scripts/install-agent-tools.js'], dir, log)
}

// Makes the next check show the install screen again.
const invalidate = dir => fs.rmSync(marker(dir), { force: true })

module.exports = { embedded, ready, installed, invalidate, supported, nodeVersion, requirements, check, install, addRuntimes }
