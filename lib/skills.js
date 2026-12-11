// Agent skills: Matt Pocock's (vendor/) plus the user's own, one folder each in ~/.config/curia/skills.
// They are linked into every account and into ~/.agents/skills (read by the orchestrator).
const fs = require('fs')
const os = require('os')
const path = require('path')
const config = require('./config')

const CUSTOM = path.join(os.homedir(), '.config', 'curia', 'skills')
const VENDOR = path.join(__dirname, '..', 'vendor', 'mattpocock-skills')
const NAME = /^[a-z0-9][a-z0-9-]{0,63}$/

function describe(dir) {
  const text = fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8')
  return (/^description:\s*(.+)$/m.exec(text)?.[1] ?? '').trim().replace(/^(["'])(.*)\1$/, '$2').slice(0, 200)
}

// The user's own skills.
function list() {
  let names = []
  try { names = fs.readdirSync(CUSTOM).sort() } catch {}
  return names.filter(n => NAME.test(n) && fs.existsSync(path.join(CUSTOM, n, 'SKILL.md')))
    .map(name => ({ name, description: describe(path.join(CUSTOM, name)) }))
}

// name -> folder. A skill of the user replaces a bundled one with the same name.
function sources() {
  const all = new Map()
  try {
    for (const s of require(path.join(VENDOR, '.claude-plugin', 'plugin.json')).skills) all.set(path.basename(s), path.join(VENDOR, s))
  } catch {} // not downloaded yet
  for (const { name } of list()) all.set(name, path.join(CUSTOM, name))
  return all
}

const linkTarget = file => {
  try { return fs.lstatSync(file).isSymbolicLink() ? path.resolve(path.dirname(file), fs.readlinkSync(file)) : null } catch { return null }
}
const ours = target => [CUSTOM, VENDOR].some(root => target.startsWith(root + path.sep))

// How many skills the agents get: bundled ones (those not replaced) and the user's.
function count() {
  const total = sources().size
  const custom = list().length
  return { total, included: total - custom, custom }
}

// Only links that point to our folders are ever replaced or removed: anything else is the user's.
function linkInto(dir) {
  fs.mkdirSync(dir, { recursive: true })
  const wanted = sources()
  for (const name of fs.readdirSync(dir)) {
    const target = linkTarget(path.join(dir, name))
    if (target && ours(target) && target !== wanted.get(name)) fs.unlinkSync(path.join(dir, name))
  }
  let added = 0
  let kept = 0
  for (const [name, source] of wanted) {
    const file = path.join(dir, name)
    let exists = true
    try { fs.lstatSync(file) } catch { exists = false }
    if (exists) {
      if (linkTarget(file) !== source) kept++
      continue
    }
    // A junction needs no special right on Windows.
    fs.symlinkSync(source, file, process.platform === 'win32' ? 'junction' : 'dir')
    added++
  }
  return { added, kept }
}

// Every account already set up, and the orchestrator.
function linkAll() {
  for (const p of config.load().providers.filter(p => p.type !== 'openai')) {
    const dir = config.expand(p.configDir)
    if (fs.existsSync(dir)) linkInto(path.join(dir, 'skills'))
  }
  linkInto(path.join(os.homedir(), '.agents', 'skills'))
}

// Copies a folder containing SKILL.md; adding it again updates it.
function add(folder) {
  const source = path.resolve(folder)
  const name = path.basename(source)
  if (!fs.existsSync(path.join(source, 'SKILL.md'))) throw new Error(`no SKILL.md file in ${source}`)
  if (!NAME.test(name)) throw new Error(`invalid skill folder name "${name}" (lowercase, digits, dashes)`)
  const target = path.join(CUSTOM, name)
  if (source === target || source.startsWith(target + path.sep)) throw new Error('this skill is already in MYRMIND')
  fs.rmSync(target, { recursive: true, force: true })
  fs.cpSync(source, target, { recursive: true, dereference: true })
  linkAll()
  return name
}

function remove(name) {
  if (!NAME.test(name)) throw new Error(`invalid skill name: ${name}`)
  fs.rmSync(path.join(CUSTOM, name), { recursive: true, force: true })
  linkAll() // drops its links, and restores a bundled skill of the same name
}

module.exports = { CUSTOM, count, list, add, remove, linkInto, linkAll }
