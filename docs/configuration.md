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
policy asks it to try free models first and to keep `high` ones as experts.

## Orchestrator

`orchestrator.agent`, `orchestrator.effort` (its [reasoning level](#reasoning-levels)) and
`orchestrator.mode`. The Team mode policy is editable in the ⚙ tab and saved in `dsh/orchestrator.md`;
`dsh/orchestrator.default.md` is the default. Delegation and Solo use fixed instructions.

## Complete example

One subscription to lead, a second one for variety, a hosted API and a local model. Keep only what you have: a single
provider with a single model is enough to start.

`config/providers.json`:

```json
{
  "orchestrator": { "agent": "claude-sonnet", "effort": "low", "mode": "hive" },
  "providers": [
    { "id": "claude", "type": "claude", "configDir": "~/.claude" },
    { "id": "codex", "type": "codex", "configDir": "~/.codex" },
    { "id": "mistral", "type": "openai", "baseURL": "https://api.mistral.ai/v1", "apiKeyEnv": "MISTRAL_API_KEY" },
    { "id": "ollama", "type": "openai", "baseURL": "http://localhost:11434/v1" }
  ],
  "models": [
    {
      "id": "claude-sonnet", "provider": "claude", "model": "claude-sonnet-5-5", "short": "sonnet",
      "cost": "medium",
      "strengths": "fast and reliable",
      "tasks": "team lead, design, code, debugging, review"
    },
    {
      "id": "claude-opus", "provider": "claude", "model": "claude-opus-5-5", "short": "opus",
      "cost": "high",
      "strengths": "complex architecture, scientific writing",
      "weaknesses": "costly: expert on demand only",
      "tasks": "hard design the team cannot settle"
    },
    {
      "id": "codex-sol", "provider": "codex", "model": "gpt-6.1-sol", "short": "sol",
      "cost": "medium",
      "strengths": "technical documentation, planning, math",
      "tasks": "implementation, documentation, review"
    },
    {
      "id": "mistral-large", "provider": "mistral", "model": "mistral-large-latest", "short": "mistral",
      "cost": "low",
      "tasks": "bounded implementation parts, tests"
    },
    {
      "id": "qwen-local", "provider": "ollama", "model": "qwen3-coder:30b", "short": "qwen",
      "cost": "free",
      "weaknesses": "slow; check its output",
      "tasks": "exploration, summaries, repetitive edits",
      "parallel": 1,
      "contextWindow": 32768
    }
  ]
}
```

| Setting | Meaning |
|---|---|
| `orchestrator.agent` | the `id` of the model that directs the work |
| `orchestrator.mode` | `hive` (default), `squad` (Team), `subagents` (Delegation) or `agent` (Solo) |
| `tier` | on a model, for Hive mode: `light`, `medium` or `expert`; otherwise deduced from `cost` ([details](forum.md#who-takes-what)) |
| `apiKeyEnv` | the **name** of the variable holding the key, never the key itself. In the ⚙ tab you paste the key and MYRMIND saves it; by hand, put `MISTRAL_API_KEY=…` in `~/.config/curia/keys.env` |
| `cost` | how sparingly the orchestrator should use the model |
| `strengths`, `weaknesses`, `tasks` | free text the orchestrator reads to choose who does what: be concrete |
| `parallel` | how many copies may run at once (useful for a local server) |

Model names change: use the ones your provider offers.

### Adding your own rules

The policy is plain text. In the ⚙ tab, add your rules to it, for example:

```markdown
## Project rules

- Teams of 3 members at most.
- A model from another provider reviews every change to the public API.
- Documentation goes to sol.
- Never call opus without asking me first.
- A task is done only when `npm test` passes.
```

These rules are instructions given to the orchestrator, not limits [enforced by the code](architecture.md#enforced-or-asked).
They apply to Team mode only.

## Permissions

The selector under the message box says what the orchestrator **and** every agent may do without you
(`"permissions"` in `config/providers.json`).

| Level | Orchestrator and API agents | Claude agents | Codex agents |
|---|---|---|---|
| **Project only** (`project`, default) | write in the project and the folders you allowed (dsh sandbox) | `acceptEdits`: edit files; other actions are refused unless their own settings allow them | `never` ask, sandbox pinned to `workspace-write` |
| **Approve for me** (`auto`) | same as above | `auto`: Claude Code's automatic review | `approve-for-me`: Codex's automatic review, in `workspace-write` |
| **Full access** (`full`) | no sandbox | `bypassPermissions` | approvals and sandbox bypassed |

No level asks you about each command: the agents run unattended, so what is not allowed is refused. The one question
you get is before they write in a folder outside the project that your message mentions. Full access asks for a
confirmation and applies to all projects until you change it.

## Models the agents may use

In the ⚙ tab, tick the models the orchestrator may build agents from (`"worker": false` on a model in
`config/providers.json` unticks it). An unticked model gets no delegation tool and the forum refuses it in a team. It
can still be chosen as the orchestrator, in the Chat tab.

## Reasoning levels

**The orchestrator**: you pick its level under the message box. The list follows the model.

**Its agents**: the orchestrator chooses the level of each one together with its model: `low` for mechanical work,
`medium` by default, `high` for hard problems. It is shown next to the model, in the **Team** tab and on the forum.
Technically, each model gets three delegation tools (`agent_x__low`, `agent_x`, `agent_x__high`), which makes the
orchestrator's tool list longer.

| Provider | Where the levels come from |
|---|---|
| Codex | listed by the client for each model |
| Claude Code | listed by the client, the same for all models |
| Anthropic and Gemini APIs | built into the protocol |
| Other APIs and local servers | detected: MYRMIND sends two tiny requests per model, once (**Refresh** in the Team tab asks again) |

If the detection is wrong, set **Reasoning level** to Yes or No on the provider in the ⚙ tab
(`"reasoning": "yes"` or `"no"`). A model without it simply runs with its own default. From the command line only
(`scripts/dsh.sh`), nothing is detected: set it to `"yes"`.

## Questions before the work

In all modes, the policy asks the orchestrator to load the `grilling` skill when a substantial request leaves
decisions open: one round of at most 5 numbered questions, each with a recommended answer, then a short restatement of
the task. To skip it, say so in your message (“go ahead without asking”), or edit the *Framing the task first* section
of the Team policy. If you saved your own policy before this was added, use **Default version** to get it.

## Your own skills

A skill is a folder containing a `SKILL.md` file: a name, a one-line description that tells agents when to use it, then
instructions.

```markdown
---
name: release-notes
description: Write release notes from the commits since the last tag. Use when asked for a changelog.
---

Group changes into Added, Changed and Fixed. One line each, written for users, not developers.
```

In the ⚙ tab, **Add a skill** copies the folder to `~/.config/curia/skills/` and links it into every account and the
orchestrator. The folder name (lowercase, digits, dashes) is the skill's name; yours replaces an included skill of the
same name. Add it again to update it. After adding a new account, use **Install skills and forum**.

Agents act on what a skill says, with their usual rights on your files: only add skills you have read.

## The four modes

| Mode | How it works | Policy |
|---|---|---|
| **Hive** (`hive`, default) | agents claim tasks from a shared graph, help and check each other ([details](forum.md#hive-mode)) | `dsh/hive.md` |
| **Team** (`squad`) | the orchestrator builds teams of agents that discuss on the forum and share a spec and tickets | `dsh/orchestrator.md` (editable) |
| **Delegation** (`subagents`) | the orchestrator splits the goal into independent tasks and hands them, in parallel, to sub-agents it picks; no discussion, team, forum or tickets; it integrates and checks the results | `dsh/subagents.md` |
| **Solo** (`agent`) | the orchestrator works alone with its own tools; no sub-agent | `dsh/agent.md` |

See the comparison in the [README](../README.md#the-four-modes). In Delegation mode the forum server exposes no tool
to workers (`FORUM_OFF`), so they do not pay for tool descriptions they never use.

Hive settings, as environment variables (defaults are fine for normal use): `HIVE_AGENT_BUDGET` (700000 tokens before you are asked whether to continue), `HIVE_MAX_AGENTS` (6).

## Commenting while it works

The message box stays active during a turn: a comment reaches the orchestrator before its next step, without
interrupting the current model call or tool. The `plugins/dsh-steer` plugin reads it from the `HARNESS_STEER` file.
A comment that arrives after the last step is lost.

## Names

A single agent of a model is called after it (`sol`); several are numbered (`luna_1`, `luna_2`). Team names are random,
from 80s and 90s pop culture.
