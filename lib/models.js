// Models offered by an OpenAI-compatible server (Ollama, vLLM, Open WebUI...).
const { loadKeys } = require('./keys')

async function listModels(address, apiKeyEnv) {
  loadKeys()
  // A chat page address (Open WebUI: https://host/c/...) means its server.
  const base = String(address ?? '').trim().replace(/\/+$/, '').replace(/\/c(\/[\w-]+)?$/, '')
  if (!/^https?:\/\/[^\s/]+/.test(base)) throw new Error('adresse attendue : http(s)://…')
  const key = apiKeyEnv ? process.env[apiKeyEnv] : ''
  const headers = key ? { authorization: `Bearer ${key}` } : {}
  let failure = ''
  // "http://host:11434" is accepted: the "/v1" is then added.
  for (const baseURL of /\/(v1|api)$/.test(base) ? [base] : [base, `${base}/v1`, `${base}/api`]) {
    try {
      const response = await fetch(`${baseURL}/models`, { headers, signal: AbortSignal.timeout(8000) })
      if (!response.ok) { failure = [401, 403].includes(response.status) ? 'clé API requise ou refusée' : `réponse HTTP ${response.status}`; continue }
      const models = (await response.json()).data?.map(m => m.id).filter(id => typeof id === 'string').sort()
      if (models?.length) return { baseURL, models }
      failure = 'aucun modèle annoncé'
    } catch (error) {
      failure = error.name === 'TimeoutError' ? 'pas de réponse' : error.cause?.code ?? error.message
    }
  }
  throw new Error(failure)
}

module.exports = { listModels }
