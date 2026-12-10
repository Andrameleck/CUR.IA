# Configuration

Everything lives in `config/providers.json`, editable from the ⚙ tab. `node lib/config.js` regenerates the dsh files
(`scripts/dsh.sh` and the extension do it for you).

## Providers

| Type | Fields | Example |
|---|---|---|
| `claude` | `configDir` | `~/.claude-work` |
| `codex` | `configDir` | `~/.codex` |
| `openai` (any API) | `baseURL`, `apiKeyEnv`, `api` | a hosted API, a local server |

See [providers.md](providers.md).

## Models

Each entry: `id`, `provider`, `model`, `cost` (`free` / `low` / `medium` / `high`), `short` (prefix of the agent name),
`strengths`, `weaknesses`, `tasks`, `parallel`, `contextWindow`. The orchestrator reads these entries to choose: free
models come first, `high` ones only as experts.

## Orchestrator

`orchestrator.agent`, `orchestrator.effort` (`low` / `medium` / `high`) and `orchestrator.mode`. Its policy is editable
in the ⚙ tab and saved in `dsh/orchestrator.md`; `dsh/orchestrator.default.md` is the default.

## The three modes

| Mode | How it works | Policy |
|---|---|---|
| **Team** (`squad`, default) | the orchestrator builds teams of agents that discuss on the forum and share a wiki | `dsh/orchestrator.md` |
| **Delegation** (`subagents`) | the orchestrator splits the goal into independent tasks and hands them, in parallel, to sub-agents it picks; no discussion, team, forum or wiki; it integrates and checks the results | `dsh/subagents.md` |
| **Solo** (`agent`) | the orchestrator works alone with its own tools; no sub-agent | `dsh/agent.md` |

See the comparison in the [README](../README.md#the-three-modes). In Delegation mode the forum server exposes no tool
to workers (`FORUM_OFF`), so they do not pay for tool descriptions they never use.

## Commenting while it works

The message box stays active during a turn: a comment reaches the orchestrator before its next step, without
interrupting the current model call or tool. The `plugins/dsh-steer` plugin reads it from the `HARNESS_STEER` file.
A comment that arrives after the last step is lost.

## Names

A single agent of a model is called after it (`sol`); several are numbered (`luna_1`, `luna_2`). Team names are random,
from 80s and 90s pop culture.
