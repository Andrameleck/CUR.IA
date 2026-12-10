// First launch: the configuration only holds the providers the user ticked among those detected (lib/detect.js),
// none otherwise.
//   node lib/starter.js   writes config/providers.json if there is none
const fs = require('fs')
const path = require('path')

const CONFIG = path.join(__dirname, '..', 'config')
const example = () => JSON.parse(fs.readFileSync(path.join(CONFIG, 'providers.example.json'), 'utf8'))

// The orchestrator by default: a mid-level model if there is one.
const pick = models => (models.find(m => !m.disabled && m.cost === 'medium') ?? models.find(m => !m.disabled))?.id ?? ''

// The usual models of a subscription provider the user adds, named after it (config/providers.example.json). An API
// provider needs none: its models are asked to the server.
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

// The models of API providers are asked to their server when the view opens.
function starter(providers = []) {
  const models = []
  for (const p of providers) if (p.type !== 'openai') models.push(...modelsFor(p, models.map(m => m.id)))
  return { orchestrator: { agent: pick(models), effort: 'low', mode: 'squad' }, providers, models }
}

module.exports = { pick, modelsFor, starter }

if (require.main === module) {
  const file = path.join(CONFIG, 'providers.json')
  if (fs.existsSync(file)) console.log('config/providers.json already exists: not changed')
  else {
    fs.writeFileSync(file, `${JSON.stringify(starter(), null, 2)}\n`)
    console.log('empty configuration created: add your providers in the settings tab')
  }
}
