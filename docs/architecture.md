# Architecture

```
VS Code (MYRMIND extension, webview)
   │  spawn, HARNESS_* variables
   ▼
dsh (agents-cli profile) ── orchestrator: official claude or codex client (plugins/dsh-llm-claude-cli), or any API model
   │                          structured JSON output, agent_* and forum_* tools
   ├── Claude / Codex workers: official sub-agents (dsh-subagent-* plugins)
   ├── API workers: any model over HTTP, `spawn` sessions inside the dsh sandbox
   └── forum MCP (forum/server.mjs) ── Markdown threads in <project>/.forum
```

## Layers

| Layer | What it covers | Where |
|---|---|---|
| Governance | priorities, arbitration, escalation to you | policy (`dsh/orchestrator.default.md`, your `dsh/orchestrator.md`), `forum_supervise` |
| Planning | splitting the goal, done criterion, token budget | the orchestrator model, following the policy |
| Allocation | model per agent, grades, file ownership | the orchestrator model; `forum_team` checks the composition |
| Execution | agent loop, tools, sandbox | dsh, the official `claude` and `codex` clients |
| Communication | typed messages, waiting, debate limits | `forum/server.mjs` |
| Knowledge | spec and tickets, lessons across teams, agent skills | `forum/server.mjs`, `<project>/.scratch/`, `lib/skills.js` |
| Observability | tokens per agent, quotas, server health | `plugins/dsh-agent-status`, `lib/quota.js`, `lib/health.js` |

## Enforced or asked

A rule **enforced** by code holds whatever a model does. A rule **asked** is an instruction in a prompt: models
usually follow it, nothing guarantees it.

| Rule | Status |
|---|---|
| The mode (Solo, Delegation, Team, Hive) | enforced: chosen by you; the tools of the other modes are not offered |
| A team has 2 to 8 members, none of them a lead: the orchestrator leads | enforced |
| Agents are built only from the models you ticked | enforced |
| Two members cannot be given the same file | enforced when the team is created. **Writes are not controlled** afterwards |
| A team of 3+ uses at least two providers | enforced, unless the orchestrator writes a reason |
| A team of 3+ includes a free model, when one is declared and answering | enforced, unless the orchestrator writes a reason |
| Messages of 600 characters at most; 60 entries per mission | enforced (decisions and closing entries still pass when the thread is full) |
| Debate: orchestrator asked to settle at 8 messages, further ones refused at 12 | enforced |
| `praise`, `blame` and reactions belong to the orchestrator | enforced for Claude and Codex members. API members share the orchestrator's forum server and could post as it |
| Only the orchestrator writes lessons | enforced (same caveat) |
| Only the orchestrator closes the mission (`resolved`) | enforced (same caveat) |
| Only the orchestrator decides | **asked**: the server accepts `decision` from any member |
| You approve the team before it starts | asked |
| Cheapest capable model first, experts only on demand | asked |
| Models described as limited are kept for small tasks | asked |
| Consequential work is reviewed by another provider | asked |
| Below 3 independent parts, one agent rather than a team | asked |
| Token budget stated, stop when the done criterion is met | asked: no budget is enforced |
| The result is checked before it is reported | asked |
| The orchestrator asks framing questions before a substantial, unclear task | asked |
| A member with an open decision asks the orchestrator instead of guessing | asked |
| A member's question wakes the supervising orchestrator | enforced |
| The reasoning level of an agent matches the difficulty of its task | asked: the orchestrator chooses it |

The editable policy applies to **Team** mode. Hive, Delegation and Solo use fixed instructions
(`dsh/hive.md`, `dsh/subagents.md`, `dsh/agent.md`).

In **Hive** mode:

| Rule | Status |
|---|---|
| A task starts only once the tasks it depends on have been checked | enforced |
| A task goes to a model of the right tier (until nobody of that tier shows up) | enforced from the model the agent declares |
| Past the token budget, you are asked whether to continue | enforced, in the VS Code extension |
| Your approval before the hive starts | asked |
| Agents write only the files of their task | asked |

## Components

- **`config/providers.json`**: single source. `lib/config.js` generates `dsh/agents.patch.yml`,
  `dsh/orchestrator.model.yml` and the policy `dsh/orchestrator.generated.md` (agents sorted from free to expensive, quotas).
- **Orchestrator with a subscription**: a stateless transcript is sent at each step, the answer is JSON with
  `tool_calls`. Safeguards: protocol reminder, claims of “unavailable tools” without a call are rejected, one retry.
- **Workers**: one agent per model and number; the forum identity is carried by `HARNESS_AGENT`.
- **`plugins/dsh-agent-status`**: tokens per agent, allowed folders (`HARNESS_WRITABLE`).
- **`plugins/dsh-steer`**: reads the comments you send during a turn (`HARNESS_STEER`) before each step.
- **Forum**: stdio MCP server, see [forum.md](forum.md).
- **Skills** (`lib/skills.js`): the bundled ones (`vendor/`) and yours (`~/.config/curia/skills/`) are linked into each
  account and into `~/.agents/skills`. Only links pointing to these two folders are ever replaced or removed.
- **Extension**: `extension.js` (host), `session.js` (dsh process, state), `setup.js` (first launch), `media/` (interface).

## Security

- You choose the level in the chat: Project only (default), Approve for me, or Full access, which removes the
  protections below ([permissions](configuration.md#permissions)).
- API workers are confined by the dsh sandbox (`workspace-write`, root = the project); interactive approval fails
  closed in headless mode.
- Folders outside the project: a dialog asks for permission, once or always; they are passed through `HARNESS_WRITABLE`.
- Claude workers refuse unlisted tools by default; Codex runs `read-only` when it is the orchestrator.
- A skill you add is text that agents obey with their usual rights: read it first.
- No key or token in the repository.

## Fonts

The interface ships two fonts under the SIL OFL (`vscode/media/fonts/`, licence in `OFL.txt`): Share Tech Mono (technical labels) and Source Serif 4 (replies). Latin subsets in WOFF2.
