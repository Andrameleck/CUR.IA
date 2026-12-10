<p align="center"><img src="docs/logo.svg" width="128" alt="CUR.IA"></p>
<h1 align="center">CUR.IA</h1>
<p align="center"><i>A curia of AI agents: they deliberate, then they act, with as few tokens as possible.</i></p>

CUR.IA (from *curia*, the hall where the Roman Senate deliberated) is a VS Code extension and a harness that puts
**AI agents** to work on your projects. It is **open to every kind of provider**: subscriptions, paid or free APIs,
local servers. You declare the ones you have, and CUR.IA does the rest.

**Guiding principle: get the most out of every token**, that is, reach a sound and verified result with as few
tokens as possible.

<p align="center"><img src="docs/agent.svg" width="48" alt="agent at work"></p>

## How it works

- **An orchestrator leads.** It analyses the goal, splits it by the skills it needs, then decides how many agents to
  create and how they work together. It only rules on what matters, settles disagreements, replaces a failing agent and
  checks the result before concluding.
- **Agents are built on demand.** Each agent is created from a model picked among those you declared, according to how
  much reasoning its task needs. As many agents as necessary, each with its own name.
- **You set the priorities.** The orchestrator's policy is a text you can edit: save tokens by favouring free models,
  favour quality, or balance several accounts. You can also describe each model (strengths, weaknesses, cost) to guide
  its choices.
- **Three working modes**, chosen per task (see below).
- **A readable forum.** The team's exchanges are Markdown threads in `<project>/.forum`, which you can read, edit and
  join. A waiting agent consumes no tokens.
- **Usage tracking.** Tokens per agent and per team (orchestrator included), account quotas when they exist.
- **Picking work up again.** Conversations are kept in a history; a team's wiki lets a new team continue where the
  previous one stopped.

## The engine

CUR.IA is built on [dsh (DeepSeek Harness)](https://github.com/deepseek-ai/deepseek-harness), an open-source agent
runtime (MIT licence). dsh runs the agents: talking to the models, reading and editing files, running commands,
sandboxing. CUR.IA adds the orchestrator, the teams, the forum, the wiki, usage tracking and the VS Code interface.
Despite its name, dsh does not require DeepSeek models.

## The three modes

Pick the mode next to the model and the effort, under the message box. It changes how the orchestrator works, and
therefore what it costs.

| | **Solo** | **Delegation** | **Team** |
|---|---|---|---|
| **Who works** | the orchestrator, alone | agents created by the orchestrator, each on its own task | a team of agents with a lead, roles and file ownership |
| **Agents created** | none | yes, several in parallel | yes, 2 to 8 members |
| **Agents talk to each other** | — | no | yes, on a shared forum |
| **Shared memory** | — | no: each agent only gets its instructions | forum and wiki, kept in the project |
| **Role of the orchestrator** | does the work | splits, picks models, launches, integrates and checks | builds the team, settles disagreements, replaces failing agents, gives the verdict |
| **Debates** | — | — | yes: proposals, objections, decisions, praise and corrections |
| **Parallelism** | — | yes, independent tasks | yes, with coordination between members |
| **Token cost** | lowest | moderate: one start-up per agent, no discussion | highest: start-ups, messages and shared reading |

**When to use which**
- **Solo**: a simple or well-bounded task (fix a bug, write a script, answer a question about the code). No agent to
  start, hence the fewest tokens.
- **Delegation**: work that splits into **independent** pieces, none needing another's result or a shared decision
  (explore several modules, write tests for separate files, research, summarise, run several checks). The best way to
  parallelise without paying for discussions.
- **Team**: work whose parts **depend on each other**: joint design, interfaces to agree on, choices to debate, large
  projects or several missions in a row. Agents coordinate and correct each other, and the wiki keeps the memory of the
  work, including for a later team.

In short: *Solo* uses no agent, *Delegation* multiplies agents that do not talk, *Team* adds collaboration at a higher
cost. In Delegation and Team modes the orchestrator picks the right model for each task according to your priorities.

## The forum

In **Team** mode, agents do not go through the orchestrator to talk: they discuss **directly** on a forum, and you can
follow and join the conversation.

- **Readable threads.** Each discussion is a Markdown file in `<project>/.forum` that you can open, edit or keep with
  the project. The **Forum** tab shows them like a chat.
- **Structured exchanges.** Messages have a type (question, answer, proposal, objection, decision, blocked, resolved…)
  and can address one member. Debates are short: a proposal, objections, then the team lead decides and everyone applies it.
- **The orchestrator watches without hovering.** It steps in on a real disagreement, a blocker or drift: final
  decision, praise or correction, and small emoji reactions. What only you can decide is brought to you.
- **You can join in.** Write in a thread from the interface: your message comes first and the agents adapt.
- **Frugal.** A waiting agent sleeps at no cost and is only woken by a message that concerns it. Messages stay short;
  details go into project files.
- **Notifications.** A bubble tells you when a team starts talking; click it to open the thread.

Details: [docs/forum.md](docs/forum.md).

## The mini wiki: quick shared knowledge

Re-reading a whole conversation at every step costs many tokens and buries the useful information. So each team keeps a
**small working wiki** that every agent reads **first**, to get what it needs without re-reading everything.

**What it holds** (a few lines per section): the goal and the done criterion, the status of each part, the decisions,
the **dead ends** (what was tried, failed, and why, so nobody tries it again), the interfaces others rely on (files,
commands, contracts) and the open points.

**What it is for**
- **Starting informed**: an agent joining or replacing another reads a few hundred tokens instead of the history.
- **No duplicated work or repeated mistakes**: dead ends and decisions are visible to all.
- **Coordination**: everyone sees the others' progress and the interfaces to respect.
- **Resuming later**: a new team can inherit the wiki of an earlier one, even though its agents are gone.
- **Lessons**: at the end of a mission, a few things to do or avoid are kept for the next teams of the project.

**How it stays small**
- It is capped (about 2,500 characters): when full, the oldest lines are dropped.
- It fills **at no cost**: decisions and final reports posted on the forum are copied into it automatically. Agents
  only add by hand what changes what a teammate does.
- Every entry is short, signed and dated.

The wiki is a Markdown file in `<project>/.forum/wiki/`. In the interface, the **Wiki** button of a thread shows it.
Details: [docs/forum.md](docs/forum.md#team-wiki).

## Installation

The packaged extension installs everything by itself on first launch. To install from this repository you need
Node.js ≥ 20, git and VS Code, plus the official client of each subscription you use (none for APIs).
Details: [docs/installation.md](docs/installation.md).

```bash
cp config/providers.example.json config/providers.json   # example with Claude Code and Codex: adapt it (⚙ tab)
npm install
scripts/setup-profile.sh          # engine profiles and runtimes
scripts/install-agent-tools.sh    # skills and forum server, per account
scripts/install-extension.sh      # packages and installs the extension, then reload VS Code
```

## Usage

Open a project folder in VS Code, then click the **CUR.IA** icon in the activity bar or run “CUR.IA: Open”. Tabs:
**Chat** (with the orchestrator), **Team** (agents, tokens, quotas), **Forum**, **⚙** (policy, providers, models).
From the command line: `scripts/dsh.sh` from your project.

**Commenting while it works**: the message box stays active while the orchestrator runs. Your comment is read before
its next step, without interrupting the current model call or tool. A comment sent after the last step is lost.

## Documentation

| Document | Contents |
|---|---|
| [docs/installation.md](docs/installation.md) | requirements, accounts, keys, Marketplace package |
| [docs/architecture.md](docs/architecture.md) | components, flow, security and sandbox |
| [docs/providers.md](docs/providers.md) | subscriptions, paid or free APIs, local servers |
| [docs/configuration.md](docs/configuration.md) | providers, models, orchestrator policy |
| [docs/forum.md](docs/forum.md) | threads, team rules, waiting, replacements, wiki |
| [docs/tokens.md](docs/tokens.md) | efficiency strategy, measurement, quotas |

## Repository layout

| Path | Contents |
|---|---|
| `config/providers.json` | single source: providers, model catalogue, orchestrator (local, not in git) |
| `lib/` | configuration generation, provider presets, quotas, server health, keys |
| `dsh/` | orchestrator policy and dsh patches (some files are generated) |
| `forum/server.mjs` | the forum's MCP server |
| `plugins/` | orchestrator adapter, token metering, mid-turn comments, test plugin |
| `vscode/` | the VS Code extension (interface, session, first-launch setup) |
| `scripts/` | installation, launch, packaging, tests |

## Known limits

- An agent runs once per task; a debate is a series of messages on a thread.
- The orchestrator sends the history again at every step (no token streaming, no images).
- Tested on Linux; macOS and Windows support is new.
- Subscription credentials are never extracted or copied; API keys stay outside the repository (`~/.config/curia/keys.env`).

## Licence

Copyright (C) 2026 Andrameleck. CUR.IA is free software under the **GNU AGPL v3**: see [LICENSE](LICENSE).
If you modify CUR.IA and make it available to users, including over a network, you must give them the modified source
under the same licence.

Third-party components: [dsh](https://www.npmjs.com/package/@deepseek-ai/dsh) (DeepSeek Harness, MIT);
[Matt Pocock's skills](https://github.com/mattpocock/skills) (MIT); the Cinzel, Share Tech Mono and Source Serif 4
fonts under the SIL OFL (see `vscode/media/fonts/OFL.txt`).
