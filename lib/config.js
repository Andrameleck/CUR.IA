// Single source of truth for the agents: config/providers.json -> dsh patch.
const fs = require('fs')
const path = require('path')
const os = require('os')
const health = require('./health')
const { loadKeys } = require('./keys')

const ROOT = path.resolve(__dirname, '..')
// Last quota reading of the extension, given to the orchestrator while recent.
const QUOTAS = path.join(ROOT, 'config', 'quotas.json')
function quotaNote() {
  try {
    const { at, list } = JSON.parse(fs.readFileSync(QUOTAS, 'utf8'))
    if (Date.now() - at > 3 * 3600 * 1000) return ''
    const lines = list.filter(q => q.windows).map(q => `- ${q.id}: ${q.windows.map(w => `${w.label} ${w.used}% used`).join(', ')}`)
    return lines.length ? `\n## Quotas\n\n${lines.join('\n')}\n` : ''
  } catch { return '' }
}
const saveQuotas = quotas => fs.writeFileSync(QUOTAS, JSON.stringify(quotas))
const FILE = path.join(ROOT, 'config', 'providers.json')
// claude, codex: subscription accounts driven by their official CLI. openai: any API served over HTTP (the historical
// name of the type, kept so that saved files stay valid): OpenAI, Anthropic, Gemini, Mistral, OpenRouter, Ollama...
const TYPES = ['claude', 'codex', 'openai']
const PROTOCOLS = ['openai-completions', 'openai-responses', 'anthropic-messages', 'google-generative-ai']
const PRESETS = JSON.parse(fs.readFileSync(path.join(__dirname, 'presets.json'), 'utf8'))
// agent: the orchestrator works alone; subagents: it hands parallel tasks to sub-agents that do not talk to each other; squad: teams of agents with the forum.
const MODES = ['agent', 'subagents', 'squad']
// Every reasoning level a client may offer; which ones apply depends on the model (lib/efforts.js).
const EFFORTS = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra']
const modeOf = config => config.orchestrator?.mode ?? 'squad'
const COSTS = { free: 'free', low: 'low', medium: 'medium', high: 'high' }
const expand = p => p.replace(/^~(?=[\\/]|$)/, os.homedir())
// Local servers usually load far less than the model maximum.
const LOCAL_CONTEXT = 32768
// Paid hosted APIs have large windows: compacting at 32k would waste tokens.
const contextOf = a => Number(a.contextWindow) || (a.cost === 'free' ? LOCAL_CONTEXT : 128000)
const active = config => config.agents.filter(a => !a.disabled)
const isWorker = a => a.worker !== false && (!health.needsProbe(a) || health.answers(a))
const workersOf = config => active(config).filter(isWorker)
const toolName = id => `agent_${id.replace(/-/g, '_')}`

// A provider is an account or a server; a model is a catalogue entry served by a
// provider. "agents" (derived, never saved) is each model with its provider's access.
function validate(config) {
  const text = (v, what) => { if (typeof v !== 'string' || !v.trim()) throw new Error(`${what} is required`) }
  const o = config.orchestrator ?? {}
  if (!EFFORTS.includes(o.effort)) throw new Error(`effort: ${EFFORTS.join(', ')}`)
  if (o.mode !== undefined && !MODES.includes(o.mode)) throw new Error('mode: agent, subagents or squad')
  const unique = (id, seen) => {
    if (!/^[a-z][a-z0-9-]{1,30}$/.test(id)) throw new Error(`invalid identifier: "${id}" (lowercase, digits, dashes)`)
    if (seen.has(id) || ['spawn', 'fork', 'claude-cli', 'orchestrator'].includes(id)) throw new Error(`identifier already used: ${id}`)
  }
  const providers = new Map()
  for (const p of config.providers ?? []) {
    unique(p.id, providers)
    if (!TYPES.includes(p.type)) throw new Error(`unknown type: ${p.type}`)
    if (p.type === 'openai') {
      if (!/^https?:\/\/\S+$/.test(p.baseURL ?? '')) throw new Error(`address of ${p.id}: http(s)://… expected`)
      if (p.api !== undefined && !PROTOCOLS.includes(p.api)) throw new Error(`protocol of ${p.id}: ${PROTOCOLS.join(', ')}`)
      if (p.apiKeyEnv && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(p.apiKeyEnv)) throw new Error('give the NAME of an environment variable, not the key')
    } else text(p.configDir, `account folder of ${p.id}`)
    providers.set(p.id, p)
  }
  const models = new Map()
  for (const m of config.models ?? []) {
    unique(m.id, models)
    if (!providers.has(m.provider)) throw new Error(`unknown provider for ${m.id}: ${m.provider}`)
    text(m.model, `model of ${m.id}`)
    if (m.short && !/^[a-z][a-z0-9-]{0,19}$/.test(m.short)) throw new Error(`short name of ${m.id}: lowercase, digits, dashes (20 max)`)
    if (!Object.hasOwn(COSTS, m.cost)) throw new Error(`usage level of ${m.id}: ${Object.keys(COSTS).join(', ')}`)
    if (m.contextWindow && !(Number(m.contextWindow) >= 8192)) throw new Error('context size: 8192 tokens at least')
    models.set(m.id, m)
  }
  if (!models.has(o.agent)) throw new Error('choose the orchestrator among the declared models')
  if (models.get(o.agent).disabled) throw new Error('the chosen orchestrator is disabled')
  return config
}

const resolve = config => ({ ...config, agents: config.models.map(m => {
  const { type, configDir, baseURL, apiKeyEnv, api } = config.providers.find(p => p.id === m.provider)
  return { ...m, type, configDir, baseURL, apiKeyEnv, api }
}) })

const load = () => {
  loadKeys()
  return resolve(validate(JSON.parse(fs.readFileSync(FILE, 'utf8'))))
}

// JSON is valid YAML, so no value can break out of the generated patch.
function patch(config) {
  const rows = []
  const alone = modeOf(config) === 'agent'
  const noForum = modeOf(config) !== 'squad'
  const routes = {}
  for (const a of active(config)) {
    const tool = { provider: a.id, toolName: toolName(a.id), maxDepth: 'provider-managed' }
    if (a.type === 'openai') {
      routes[a.id] = { api: a.api || 'openai-completions', baseURL: a.baseURL, models: [{ id: a.model, contextWindow: contextOf(a) }], defaultMaxTokens: Math.min(32768, Math.floor(contextOf(a) / 4)), apiKeyEnv: a.apiKeyEnv || 'HARNESS_LOCAL_KEY' }
      if (alone || !isWorker(a)) continue
      Object.assign(tool, { provider: 'spawn', maxDepth: 1, agentOptions: { provider: a.id, model: a.model } })
    } else {
      if (alone || a.worker === false) continue
      const claude = a.type === 'claude'
      const env = { HARNESS_AGENT: a.id, ...(noForum ? { FORUM_OFF: '1' } : {}), ...(claude ? { CLAUDE_CONFIG_DIR: expand(a.configDir), CCO_TEAM_MEMBER: '1', MCP_TOOL_TIMEOUT: '600000' } : { CODEX_HOME: expand(a.configDir) }) }
      rows.push({
        id: `subagent-${a.id}`,
        name: `@deepseek-ai/dsh-subagent-${claude ? 'claude-code' : 'codex'}`,
        config: { providerName: a.id, model: a.model, permissionMode: claude ? (config.claudeCommands ? 'auto' : 'acceptEdits') : 'approve-for-me', env },
      })
    }
    rows.push({ id: `tool-subagent-${a.id}`, name: '@deepseek-ai/dsh-tool-subagent', config: tool })
  }
  const off = ['subagent-claude-code', 'tool-subagent-claude-code', 'subagent-codex', 'tool-subagent-codex'].map(id => ({ id, disabled: true }))
  if (alone) off.push(...['subagent-spawn-in-process', 'subagent-fork-in-process', 'tool-subagent', 'tool-subagent-fork', 'tool-subagent-control', 'tool-agent-team'].map(id => ({ id, disabled: true })))
  const pi = Object.keys(routes).length ? [{ id: 'llm-pi-ai', config: { providers: routes } }] : []
  return [...off, ...pi, { insert: rows }]
}

function generate() {
  const config = load()
  const out = path.join(ROOT, 'dsh', 'agents.patch.yml')
  fs.writeFileSync(out, `# GENERATED from config/providers.json — do not edit.\n${JSON.stringify(patch(config), null, 2)}\n`)
  const profile = a => [`consumption: ${a.cost}`, a.strengths && `strong: ${a.strengths}`, a.weaknesses && `weak: ${a.weaknesses}`, a.tasks && `best for: ${a.tasks}`, Number(a.parallel) > 0 && `parallel: ${Number(a.parallel)}`]
    .filter(Boolean).join('; ').replace(/\s+/g, ' ')
  const order = { free: 0, low: 1, medium: 2, high: 3 }
  const workers = workersOf(config).sort((x, y) => order[x.cost] - order[y.cost]).map(a => `- ${toolName(a.id)} — member agent id "${a.id}", agent name "${a.short || a.id}" (${a.model}) — ${profile(a)}`).join('\n')
  const rules = policy()
  const mode = modeOf(config)
  const note = workersOf(config).some(a => a.type === 'openai') ? '\nFree workers (no quota) take the parts they can do and whose result you can check. A free worker marked "parallel: N" can have at most N copies at once.\n' : ''
  fs.writeFileSync(path.join(ROOT, 'dsh', 'orchestrator.generated.md'), mode === 'agent' ? fs.readFileSync(path.join(ROOT, 'dsh', 'agent.md'), 'utf8') : mode === 'subagents' ? `${fs.readFileSync(path.join(ROOT, 'dsh', 'subagents.md'), 'utf8')}\n## Workers\n\n${workers}\n${note}${quotaNote()}` : `${rules}\n## Workers\n\n${workers}\n${workersOf(config).some(a => a.type === 'openai') ? '\nFree workers (no quota) can be team members like the others; check their output cheaply. A free worker marked "parallel: N" can have at most N copies at once.\n' : ''}${quotaNote()}`)
  const { agent, effort } = config.orchestrator
  const chosen = config.agents.find(x => x.id === agent)
  const instructions = path.join(ROOT, 'dsh', 'orchestrator.generated.md')
  const cli = chosen.type !== 'openai'
  const provider = cli ? `${chosen.type}-cli` : chosen.id
  const model = [
    // A subscription model gets the instructions from the adapter; a local one from the system prompt.
    cli
      ? { id: 'llm-claude-cli', config: { provider, runtime: chosen.type, model: chosen.model, effort, configDir: expand(chosen.configDir), instructionsFile: instructions,
          // Deep reasoning can think for longer than the usual five minutes.
          timeoutMs: ['xhigh', 'max', 'ultra'].includes(effort) ? 900000 : 300000 } }
      : { id: 'system-prompt', config: { personaPrefix: fs.readFileSync(instructions, 'utf8').replace(/\{\{|\}\}/g, '') } },
    { id: 'agent-default-model', config: { provider, model: chosen.model } },
    // Compact early (the CLI adapter resends the whole history); small local
    // windows need their own policy.
    { id: 'compaction-basic', config: {
      thresholdRatio: 0.2, retainTokens: 8000,
      modelPolicies: active(config).filter(a => a.type === 'openai').map(a => ({
        provider: a.id, model: a.model, thresholdRatio: 0.7, headroomTokens: 2048, maxTokens: 4096, retainTokens: Math.round(contextOf(a) * 0.15),
      })),
    } },
  ]
  // The forum plugin comes from orchestrator.patch.yml, applied before this file.
  if (modeOf(config) !== 'squad') model.push({ id: 'mcp-forum', disabled: true })
  fs.writeFileSync(path.join(ROOT, 'dsh', 'orchestrator.model.yml'), `${JSON.stringify(model, null, 2)}\n`)
  return config
}

// The orchestrator policy: free text, edited from the settings tab.
const POLICY = path.join(ROOT, 'dsh', 'orchestrator.md')
const defaultPolicy = () => fs.readFileSync(path.join(ROOT, 'dsh', 'orchestrator.default.md'), 'utf8')
// orchestrator.md is the user's own copy (not in the repository): a fresh install has only the default.
const policy = () => fs.existsSync(POLICY) ? fs.readFileSync(POLICY, 'utf8') : defaultPolicy()

function savePolicy(text) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('the policy cannot be empty (use “Default version”)')
  if (text.length > 20000) throw new Error('policy too long (20,000 characters max): it is read again at every call')
  fs.writeFileSync(POLICY, `${text.trimEnd()}\n`)
  return generate()
}

function save({ agents, ...config }) {
  validate(config)
  fs.writeFileSync(FILE, `${JSON.stringify(config, null, 2)}\n`)
  return generate()
}

module.exports = { PRESETS, PROTOCOLS, EFFORTS, saveQuotas, ROOT, policy, defaultPolicy, savePolicy, load, save, generate, patch, expand, toolName }
if (require.main === module) generate()
