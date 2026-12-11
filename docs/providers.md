# Model providers

MYRMIND accepts every kind of provider: subscription or API, free or paid, hosted or local. They are declared in the ⚙
tab of the extension or in `config/providers.json` (a local file, never published).

## No particular model is required

MYRMIND depends on no brand or subscription: **one declared model is enough** for all three modes. The orchestrator can
be any model of your list, and it builds its agents from the available models, including copies of the same one. The
`claude` and `codex` clients are only needed if you declare such a subscription.

Minimal example, with a single model served by an OpenAI-compatible API:

```json
{
  "orchestrator": { "agent": "my-model", "effort": "medium", "mode": "squad" },
  "providers": [{ "id": "my-api", "type": "openai", "api": "openai-completions", "baseURL": "https://my-api.example/v1", "apiKeyEnv": "MY_API_KEY" }],
  "models": [{ "id": "my-model", "provider": "my-api", "model": "model-name", "cost": "medium", "short": "model",
    "strengths": "…", "weaknesses": "…", "tasks": "…" }]
}
```

## Two families

| Type | Access | Authentication | Examples |
|---|---|---|---|
| `claude`, `codex` | subscription, through the official client | client sign-in in an account folder (`configDir`) | Claude Code, Codex |
| `openai` (“API”) | HTTP, whatever the brand | environment variable holding the key (`apiKeyEnv`) | OpenAI, Anthropic, Gemini, Mistral, DeepSeek, Groq, xAI, OpenRouter, Together, Ollama, LM Studio, vLLM, llama.cpp, Open WebUI |

The type name `openai` is historical: it means any API, not only OpenAI's.

## An API provider

| Field | Role |
|---|---|
| `api` | protocol: `openai-completions` (default, the most common), `openai-responses`, `anthropic-messages`, `google-generative-ai` |
| `baseURL` | address of the API |
| `apiKeyEnv` | **name** of the environment variable holding the key (never the key); empty for a server without key |

In the ⚙ tab, paste the key: MYRMIND saves it in `~/.config/curia/keys.env`, readable by you only. By hand, add one
`NAME=key` line to that file (for example `OPENAI_API_KEY=…`).

In the ⚙ tab, the **Type** list fills in protocol, address and variable name for the known providers. The addresses
come from `lib/presets.json`: they are the usual values, worth checking with your provider. The provider's models are
then fetched automatically (25 at most per provider).

## A model

Each model names its provider, its identifier, its usage level (`cost`: `free`, `low`, `medium`, `high`) and a
profile (strengths, weaknesses, suited tasks) that the orchestrator reads to build its agents. Fetched models get a
level guessed from their name. Useful settings:
- `contextWindow`: context size. Default 128,000 for a paid model, 32,768 for a free one (local server).
- `parallel`: maximum number of simultaneous agents (for a server that handles one request at a time).

## Availability and quotas

- **Free** servers speaking `openai-completions` (Ollama, vLLM, shared gateways) are probed with a one-token request:
  a silent server gets no task.
- **Paid** APIs and other protocols are **not** probed (it would cost money for nothing): they are assumed available;
  a failure shows at the first call.
- Quota gauges exist only for Claude and Codex subscriptions.
- A paid API is billed by use: keep an eye on it with the provider.

## Not supported

A subscription whose client is neither `claude` nor `codex` (Gemini CLI, for example) cannot be plugged in directly:
it needs its own adapter (see `plugins/dsh-llm-claude-cli`). If the service also offers an API, use that.

## Importing from Zoo Code / Roo Code

```
node scripts/import-zoo.js export.json           # preview
node scripts/import-zoo.js export.json --apply   # merge into config/providers.json
```

The `settings.json` export of Zoo/Roo Code (`providerProfiles.apiConfigs`) is read profile by profile: the provider is
converted to a MYRMIND preset, with its address, model and context size when given. **Keys in the export are ignored**:
the script prints the environment variable to set. Providers with no equivalent (Bedrock, Vertex, VS Code LM, OAuth…)
are listed as skipped.
