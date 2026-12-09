// Models offered by an API: OpenAI-compatible servers (Ollama, vLLM, OpenRouter...), Anthropic, Gemini.
const { loadKeys } = require('./keys')

const get = async (url, headers) => {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(8000) })
  if (!response.ok) throw new Error([401, 403].includes(response.status) ? 'clé API requise ou refusée' : `réponse HTTP ${response.status}`)
  return response.json()
}
const reason = error => error.name === 'TimeoutError' ? 'pas de réponse' : error.cause?.code ?? error.message

async function listModels(address, apiKeyEnv, api = 'openai-completions') {
  loadKeys()
  // A chat page address (Open WebUI: https://host/c/...) means its server.
  const base = String(address ?? '').trim().replace(/\/+$/, '').replace(/\/c(\/[\w-]+)?$/, '')
  if (!/^https?:\/\/[^\s/]+/.test(base)) throw new Error('adresse attendue : http(s)://…')
  const key = apiKeyEnv ? process.env[apiKeyEnv] : ''
  try {
    if (api === 'anthropic-messages') {
      if (!key) throw new Error('clé API requise : renseigne la variable d’environnement')
      const data = await get(`${base.replace(/\/v1$/, '')}/v1/models?limit=1000`, { 'x-api-key': key, 'anthropic-version': '2023-06-01' })
      return { baseURL: base, models: (data.data ?? []).map(m => m.id).filter(Boolean).sort() }
    }
    if (api === 'google-generative-ai') {
      if (!key) throw new Error('clé API requise : renseigne la variable d’environnement')
      const data = await get(`${base}/models?pageSize=1000`, { 'x-goog-api-key': key })
      return { baseURL: base, models: (data.models ?? []).filter(m => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent')).map(m => String(m.name).replace(/^models\//, '')).sort() }
    }
  } catch (error) { throw new Error(reason(error)) }
  const headers = key ? { authorization: `Bearer ${key}` } : {}
  let failure = ''
  // "http://host:11434" is accepted: the "/v1" is then added.
  for (const baseURL of /\/(v1|api)$/.test(base) ? [base] : [base, `${base}/v1`, `${base}/api`]) {
    try {
      const models = (await get(`${baseURL}/models`, headers)).data?.map(m => m.id).filter(id => typeof id === 'string').sort()
      if (models?.length) return { baseURL, models }
      failure = 'aucun modèle annoncé'
    } catch (error) { failure = reason(error) }
  }
  throw new Error(failure)
}

module.exports = { listModels }
