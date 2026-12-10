// Marketplace install: the extension carries the engine (engine/) and sets it up in its own storage folder on
// first launch. Nothing of the user's is in engine/, so copying it again on an update keeps their configuration.
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const { spawn, execFile } = require('child_process')

const EMBEDDED = path.join(__dirname, 'engine')
const embedded = () => fs.existsSync(path.join(EMBEDDED, 'package.json'))
const version = require('./package.json').version
const marker = dir => path.join(dir, '.ready')
const ready = dir => { try { return fs.readFileSync(marker(dir), 'utf8').trim() === version } catch { return false } }
const installed = dir => fs.existsSync(marker(dir))

// Node.js and npm: the system ones if recent enough, otherwise a private copy downloaded from nodejs.org.
const NODE_VERSION = 'v22.24.0'
const NODE_ARCHIVES = {
  'linux-x64': ['linux-x64.tar.gz', '041b90ba23e6cdf953295aa9eb437e4eba1e161eb492d52b63c1860ae428a463'],
  'linux-arm64': ['linux-arm64.tar.gz', 'c43161714546e5d65752727747aa2cec49248b03429bc26d406a8c1b097cee85'],
  'darwin-x64': ['darwin-x64.tar.gz', 'c31d8e8e0312aa534472f9bbc08745cc00df11ec32038a29a52c34a486478741'],
  'darwin-arm64': ['darwin-arm64.tar.gz', '3c50870c74752340f1413be9b5005f1b1d71dbbe8e1a890a9425568614a75b5b'],
  'win32-x64': ['win-x64.zip', '4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366'],
  'win32-arm64': ['win-arm64.zip', '05f458a6f16a9f035b1ee8e007416892b081fc3e3ce89f8f60feba99a8efae61'],
}
const WINDOWS = process.platform === 'win32'
const archive = () => NODE_ARCHIVES[`${process.platform}-${process.arch}`]
// shell on Windows: npm is npm.cmd there. Only fixed arguments go through it.
const run = (command, args) => new Promise(resolve => execFile(command, args, { timeout: 15000, shell: WINDOWS }, (error, out) => resolve(error ? null : String(out).trim())))
const privateBin = storage => WINDOWS ? path.join(storage, 'node') : path.join(storage, 'node', 'bin')

// Puts the private copy, if there is one, first on the PATH of everything the extension starts.
function useNode(storage) {
  const bin = privateBin(storage)
  if (fs.existsSync(path.join(bin, WINDOWS ? 'node.exe' : 'node')) && !process.env.PATH.split(path.delimiter).includes(bin)) process.env.PATH = `${bin}${path.delimiter}${process.env.PATH}`
}

async function ensureNode(storage, progress, log) {
  useNode(storage)
  const [node, npm] = await Promise.all([run('node', ['--version']), run('npm', ['--version'])])
  if (npm && node && Number(node.slice(1).split('.')[0]) >= 20) return
  progress('Téléchargement de Node.js')
  const [suffix, sha256] = archive()
  const name = `node-${NODE_VERSION}-${suffix}`
  const response = await fetch(`https://nodejs.org/dist/${NODE_VERSION}/${name}`)
  if (!response.ok) throw new Error(`téléchargement de Node.js impossible (HTTP ${response.status})`)
  const data = Buffer.from(await response.arrayBuffer())
  if (crypto.createHash('sha256').update(data).digest('hex') !== sha256) throw new Error('l’archive de Node.js est corrompue')
  const target = path.join(storage, 'node')
  const file = path.join(storage, name)
  fs.rmSync(target, { recursive: true, force: true })
  fs.mkdirSync(target, { recursive: true })
  fs.writeFileSync(file, data)
  // Windows' own tar reads zip files; another one found on the PATH may not.
  const tar = WINDOWS ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar'
  try { await step(tar, ['-xf', file, '-C', target, '--strip-components=1'], storage, log) } finally { fs.rmSync(file, { force: true }) }
  useNode(storage)
}

const supported = () => !!archive()

function step(command, args, cwd, log) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], shell: WINDOWS && command === 'npm', windowsHide: true })
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', log)
    child.on('error', reject)
    child.on('close', code => code === 0 ? resolve() : reject(new Error(`« ${command} ${args.join(' ')} » a échoué (code ${code})`)))
  })
}

// progress(label) before each step, log(text) for the raw output.
async function install(dir, progress, log) {
  await ensureNode(path.dirname(dir), progress, log)
  progress('Copie du moteur')
  fs.rmSync(marker(dir), { force: true })
  fs.mkdirSync(dir, { recursive: true })
  fs.cpSync(EMBEDDED, dir, { recursive: true })
  const config = path.join(dir, 'config', 'providers.json')
  if (!fs.existsSync(config)) fs.copyFileSync(path.join(dir, 'config', 'providers.example.json'), config)
  progress('Téléchargement des dépendances (plusieurs minutes)')
  await step('npm', ['install', '--no-audit', '--no-fund'], dir, log)
  progress('Création des profils')
  await step('node', ['scripts/setup-profile.js'], dir, log)
  progress('Installation des skills et du forum')
  await step('node', ['scripts/install-agent-tools.js'], dir, log)
  fs.writeFileSync(marker(dir), `${version}\n`)
}

module.exports = { embedded, ready, installed, supported, useNode, install }
