// First launch: the configuration only holds the subscriptions found on this machine, none otherwise.
// Their models come from config/providers.example.json.
//   node lib/starter.js   writes config/providers.json if there is none
const fs = require('fs')
const os = require('os')
const path = require('path')

const CONFIG = path.join(__dirname, '..', 'config')
const example = () => JSON.parse(fs.readFileSync(path.join(CONFIG, 'providers.example.json'), 'utf8'))

// A subscription is there if its client is a command of the system or if it has its account folder. The clients
// that come with the engine do not count: everyone has them.
const FOLDERS = { claude: '.claude', codex: '.codex' }
function present(type) {
  const exts = process.platform === 'win32' ? ['.exe', '.cmd'] : ['']
  const onPath = (process.env.PATH || '').split(path.delimiter).filter(d => d && !d.includes('node_modules'))
    .some(d => exts.some(ext => fs.existsSync(path.join(d, type + ext))))
  return onPath || fs.existsSync(path.join(os.homedir(), FOLDERS[type]))
}

// The orchestrator by default: a mid-level model if there is one.
const pick = models => (models.find(m => !m.disabled && m.cost === 'medium') ?? models.find(m => !m.disabled))?.id ?? ''

// The usual models of a new subscription provider, named after it.
function modelsFor(provider, taken) {
  const { providers, models } = example()
  const ids = new Set(taken)
  return models.filter(m => providers.find(p => p.id === m.provider).type === provider.type).map(m => {
    const base = `${provider.id}-${m.short}`.slice(0, 28)
    let id = base, n = 2
    while (ids.has(id)) id = `${base}-${n++}`
    ids.add(id)
    return { ...m, id, provider: provider.id }
  })
}

function starter(has = present) {
  const { orchestrator, providers, models } = example()
  const kept = providers.filter(p => has(p.type))
  const usable = models.filter(m => kept.some(p => p.id === m.provider))
  const agent = usable.some(m => m.id === orchestrator.agent) ? orchestrator.agent : pick(usable)
  return { orchestrator: { ...orchestrator, agent }, providers: kept, models: usable }
}

module.exports = { present, pick, modelsFor, starter }

if (require.main === module) {
  const file = path.join(CONFIG, 'providers.json')
  if (fs.existsSync(file)) console.log('config/providers.json already exists: not changed')
  else {
    const config = starter()
    fs.writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`)
    console.log(config.providers.length ? `providers found: ${config.providers.map(p => p.id).join(', ')}` : 'no subscription found: add your providers in the settings tab')
  }
}
