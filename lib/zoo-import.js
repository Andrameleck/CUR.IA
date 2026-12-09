'use strict'
// Imports provider profiles from a Zoo Code / Roo Code settings export
// ({ providerProfiles: { apiConfigs: { name: { apiProvider, ... } } } }).
// Keys are NEVER read: only the name of an environment variable is derived.
const { PRESETS } = require('./config')

const MAP = { // apiProvider -> [preset id, field holding the base URL, model-id field]
  anthropic: ['anthropic', 'anthropicBaseUrl', 'apiModelId'],
  gemini: ['gemini', 'googleGeminiBaseUrl', 'apiModelId'],
  'openai-native': ['openai', 'openAiNativeBaseUrl', 'apiModelId'],
  openai: ['custom', 'openAiBaseUrl', 'openAiModelId'],
  deepseek: ['deepseek', 'deepSeekBaseUrl', 'apiModelId'],
  mistral: ['mistral', null, 'apiModelId'],
  xai: ['xai', null, 'apiModelId'],
  openrouter: ['openrouter', 'openRouterBaseUrl', 'openRouterModelId'],
  ollama: ['ollama', 'ollamaBaseUrl', 'ollamaModelId'],
  lmstudio: ['lmstudio', 'lmStudioBaseUrl', 'lmStudioModelId'],
  litellm: ['litellm', 'litellmBaseUrl', 'litellmModelId'],
  requesty: ['requesty', 'requestyBaseUrl', 'requestyModelId'],
  unbound: ['unbound', null, 'unboundModelId'],
  'vercel-ai-gateway': ['vercel', null, 'vercelAiGatewayModelId'],
  fireworks: ['fireworks', null, 'apiModelId'],
  sambanova: ['sambanova', null, 'apiModelId'],
  moonshot: ['moonshot', null, 'apiModelId'],
  zai: ['zai', null, 'apiModelId'],
  minimax: ['minimax', null, 'apiModelId'],
  baseten: ['baseten', null, 'apiModelId'],
  poe: ['poe', 'poeBaseUrl', 'apiModelId'],
  nanogpt: ['nanogpt', null, 'nanoGptModelId'],
}
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24)

// Returns { providers, models, skipped } to merge into config; never touches keys.
function fromZoo(json, existing = { providers: [], models: [] }) {
  const configs = json?.providerProfiles?.apiConfigs
  if (!configs || typeof configs !== 'object') throw new Error('export Zoo/Roo Code non reconnu (providerProfiles.apiConfigs absent)')
  const providers = [], models = [], skipped = []
  const ids = new Set([...existing.providers, ...existing.models].map(x => x.id))
  const free = base => { let id = base || 'x', n = 2; while (ids.has(id)) id = `${base}-${n++}`; ids.add(id); return id }
  for (const [name, c] of Object.entries(configs)) {
    const m = MAP[c?.apiProvider]
    if (!m) { skipped.push(`${name} (${c?.apiProvider}) : fournisseur non pris en charge`); continue }
    const preset = PRESETS.find(p => p.id === m[0])
    const baseURL = (m[1] && c[m[1]]) || preset.baseURL
    const model = c[m[2]] || c.apiModelId
    if (!baseURL) { skipped.push(`${name} : adresse absente`); continue }
    if (!model) { skipped.push(`${name} : aucun modèle choisi`); continue }
    let prov = [...existing.providers, ...providers].find(p => p.type === 'openai' && p.baseURL === baseURL)
    if (!prov) {
      prov = { id: free(slug(preset.id)), type: 'openai', api: preset.api, baseURL, apiKeyEnv: preset.apiKeyEnv }
      providers.push(prov)
    }
    const mm = { id: free(slug(name) || slug(model)), provider: prov.id, model: String(model), cost: preset.apiKeyEnv ? 'medium' : 'free' }
    const ctx = c.openAiCustomModelInfo?.contextWindow ?? c.ollamaNumCtx
    if (Number(ctx) >= 8192) mm.contextWindow = Number(ctx)
    models.push(mm)
  }
  return { providers, models, skipped }
}
module.exports = { fromZoo, MAP }
