<p align="center"><img src="docs/logo.svg" width="128" alt="MYRMIND"></p>
<h1 align="center">MYRMIND</h1>
<p align="center"><i>A colony of AI agents: they coordinate through the traces they leave, with as few tokens as possible.</i></p>

MYRMIND (from *myrmex*, ant in Greek, and *mind*) takes its inspiration from **stigmergy**: ants organise
by leaving traces in their environment that guide the others. Here the traces are the forum, the spec and the tickets.
An orchestrator still leads the team.

MYRMIND is an open-source **multi-agent orchestrator** with a
VS Code extension. An orchestrator model, guided by a policy you can edit, splits your goal into tasks, picks a model
for each among **those you declared** (subscriptions, paid or free APIs, local servers), organises the agents, and
checks the result.

**Design goal: get the most out of every token**, that is, reach a sound and verified result with as few tokens as
possible. It is a goal the design aims at, not a measured result: [MYRMIND has no benchmark yet](docs/benchmark.md).

<p align="center"><img src="docs/agent.svg" width="48" alt="agent at work"></p>

## What is it for?

A single model that reviews its own work can be unreliable, and using a strong model for every chore is expensive.
MYRMIND explores one answer: **adapt the organisation of the agents to the task**.

- **A second opinion.** The policy asks that consequential work be reviewed by a model from another provider, which
  may fail in different ways.
- **A model per task.** Each agent gets a model chosen for the expected difficulty, the model's profile and its cost.
- **No more organisation than needed.** One agent for a simple task, parallel agents for independent parts, a team only
  when parts depend on each other. More agents are not automatically better.

## How it is organised

```mermaid
%%{init: {"themeVariables": {"fontSize": "12px"}, "flowchart": {"nodeSpacing": 20, "rankSpacing": 30, "padding": 6}}}%%
flowchart LR
  YOU(["👤 You"]) == goal ==> O{{"🧠 Orchestrator"}}
  O == tasks ==> TEAM

  subgraph TEAM["🤝 Team"]
    L("🛠️ Member · model A")
    M1("🛠️ Member · model B")
    M2("🔍 Member · model C")
  end

  TEAM <== discuss ==> F[("💬 Forum")]
  F -- decisions --> W[("📋 Spec and tickets")]
  W -. read first .-> TEAM
  F -. alerts .-> O
  O == result ==> YOU

  classDef you fill:#f59e0b,stroke:#b45309,color:#1f1300
  classDef boss fill:#7c3aed,stroke:#4c1d95,color:#fff
  classDef agent fill:#2563eb,stroke:#1e3a8a,color:#fff
  classDef memory fill:#0d9488,stroke:#115e59,color:#fff
  class YOU you
  class O boss
  class L,M1,M2 agent
  class F,W memory
  style TEAM fill:#3b82f61a,stroke:#3b82f6,stroke-dasharray:6 4
```

You approve the team before it starts, and you can read and write on the forum at any time. The orchestrator follows a
policy you can edit.

This is **Team** mode; the two other modes are [simpler](#the-three-modes).

| Mechanism | What it does | Research term |
|---|---|---|
| Orchestrator and policy | splits the goal and decides who does what, following a text you can edit | task decomposition, policy-guided orchestration |
| Model catalogue | picks a model per task, and its reasoning level, from its cost and described skills | model selection by an LLM (not a trained router) |
| Teams | 2 to 8 members led by the orchestrator; from 3 members, several providers | dynamic team formation, heterogeneous agents, hierarchy |
| Forum | agents write to each other directly, in typed Markdown messages | structured communication, shared workspace |
| Spec and tickets | one spec per team, one ticket per member, in Markdown | shared external memory |
| Waiting | an idle agent is blocked until a message concerns it | event-driven activation |

How far each term applies, with sources: [docs/science.md](docs/science.md#vocabulary). What the code **enforces** and
what the policy only **asks**: [docs/architecture.md](docs/architecture.md#enforced-or-asked).

## “Why not just use dsh?”

You can. MYRMIND is built on [dsh (DeepSeek Harness)](https://github.com/deepseek-ai/deepseek-harness), an excellent
open-source agent runtime (MIT licence) that already runs models, edits files, sandboxes commands, launches
sub-agents and offers agent teams with a shared task board. MYRMIND does not replace any of that. It is a **layer of
method on top**: who should do what, how agents challenge each other, and what it costs.

```mermaid
%%{init: {"themeVariables": {"fontSize": "12px"}, "flowchart": {"nodeSpacing": 20, "rankSpacing": 25, "padding": 6}}}%%
flowchart TB
  MYRMIND("✨ <b>MYRMIND</b>, the method<br/>policy · forum · tickets · token tracking · VS Code")
  DSH("⚙️ <b>dsh</b>, the engine<br/>agent loop · tools · sandbox · sub-agents")
  MODELS(["🤖 Models: subscriptions · APIs · local servers"])
  MYRMIND --> DSH --> MODELS

  classDef method fill:#7c3aed,stroke:#4c1d95,color:#fff
  classDef engine fill:#2563eb,stroke:#1e3a8a,color:#fff
  classDef models fill:#0d9488,stroke:#115e59,color:#fff
  class MYRMIND method
  class DSH engine
  class MODELS models
```

| You want… | dsh alone | MYRMIND |
|---|---|---|
| Run an agent that edits code in a sandbox | yes | yes (through dsh) |
| Delegate to sub-agents | yes | yes |
| Run a team with a shared task board | yes (agent teams, off by default) | teams with a forum, a spec and tickets instead |
| Have the model chosen for each task from cost and described skills | you configure and decide | the orchestrator does it, following a policy you can edit |
| Have agents exchange **typed** messages (proposal, objection, decision) that you can read and join | not built in | forum |
| Require a team to mix providers (or say why not), cap debates | not built in | forum server |
| Hand decisions and dead ends from one team to the next | not built in | spec, tickets and lessons |
| See tokens per agent and subscription quotas in VS Code | not built in | yes |
| Set it up | command line, web interface, configuration files | VS Code extension |

If you are comfortable configuring dsh and need none of the rest, use dsh directly.

## “Isn't this useless?”

- **For a small task, yes.** Use Solo mode, or just your usual assistant. Starting a team costs tokens for nothing.
- **“Several agents just burn tokens.”** They can: one published system used about 15 times more tokens than a chat
  ([source](docs/science.md#evidence-against)). That is why debates are capped, a waiting agent makes no model call,
  and the policy sends bulk work to cheap models.
- **“Does it really give better results?”** For MYRMIND specifically, **we have not measured it yet**. Published work
  suggests when it may help; [here is how to test it](docs/benchmark.md).

## The three modes

You pick the mode, next to the model and the effort under the message box. The orchestrator does not switch modes by
itself. The mode changes how the work is organised, and therefore what it costs.

| | **Solo** | **Delegation** | **Team** (default) |
|---|---|---|---|
| **Who works** | the orchestrator, alone | agents created by the orchestrator, each on its own task | a team of agents led by the orchestrator, with roles and file ownership |
| **Agents created** | none | yes, several in parallel | yes, 2 to 8 members |
| **Agents talk to each other** | — | no | yes, on a shared forum |
| **Shared memory** | — | no: each agent only gets its instructions | forum, spec and tickets, kept in the project |
| **Role of the orchestrator** | does the work | splits, picks models, launches, integrates and checks | builds and leads the team, settles disagreements, replaces failing agents, gives the verdict |
| **Debates** | — | — | yes: proposals, objections, decisions, praise and corrections |
| **Parallelism** | — | yes, independent tasks | yes, with coordination between members |
| **Coordination overhead** | none | one start-up per agent | start-ups, messages and shared reading |
| **Policy you can edit** | no | no | yes (⚙ tab) |

**When to use which**
- **Solo**: a simple or well-bounded task (fix a bug, write a script, answer a question about the code). No agent to
  start and nothing to coordinate.
- **Delegation**: work that splits into **independent** pieces, none needing another's result or a shared decision
  (explore several modules, write tests for separate files, research, summarise, run several checks). Parallel work
  without paying for discussions.
- **Team**: work whose parts **depend on each other**: joint design, interfaces to agree on, choices to debate, large
  projects or several missions in a row. Agents coordinate and correct each other, and the spec and tickets keep the memory of the
  work, including for a later team.

In short: *Solo* is the orchestrator alone, *Delegation* adds agents that do not talk, *Team* adds collaboration and its
overhead. The extra overhead is worth it only if it avoids rework or improves the result.

## The forum

In **Team** mode, agents do not go through the orchestrator to talk: they write to each other **directly** on a forum,
and you can follow and join the conversation.

- **Readable threads.** Each discussion is a Markdown file in `<project>/.forum` that you can open, edit or keep with
  the project. The **Forum** tab shows them like a chat.
- **Typed messages.** Each message has a type (question, answer, proposal, objection, decision, blocked, resolved…)
  and can address one member. The protocol asks for short debates: a proposal, objections, then the orchestrator decides.
- **Bounded.** Messages are limited to 600 characters. After 8 debate messages without a decision the orchestrator is
  asked to settle it; after 12 the server refuses more until someone decides.
- **Supervision without hovering.** The orchestrator is woken by objections, blockers, stalls and new messages. It can
  rule, praise or correct, and leave small emoji reactions. What only you can decide is brought to you.
- **Questions to the orchestrator.** A member can ask it to settle an open decision; question and answer stay in the
  thread and do not count towards the debate limit.
- **You can join in.** Write in a thread from the interface: your message wakes the waiting agents.
- **Cheap waiting.** A waiting agent makes no model call. Waking up does cost one, with its context.
- **Notifications.** A bubble tells you when a team starts talking; click it to open the thread.

- **The Office** (optional). Give each agent a personality and read your team bicker about the bug.

Details: [docs/forum.md](docs/forum.md).

## Spec and tickets: the team's shared memory

Re-reading a whole conversation at every step costs many tokens. So each team works from files in the format of
[Matt Pocock's skills](https://github.com/mattpocock/skills) (`to-spec`, `to-tickets`), in `<project>/.scratch/<team>/`:

- **`spec.md`**: the goal, the done criterion, the team, the interfaces others rely on and the decisions taken.
- **`issues/01-….md`**, one ticket per member: what to build, who does it, which tickets block it, its status and its
  acceptance criteria to tick.

The forum server writes them from the team you approved, records each decision and closes a ticket when its owner
delivers, **without any model call**. Members tick their criteria and note dead ends. Ticks are not verified. In the
interface, the **Tickets** button of a thread shows them.
Details: [docs/forum.md](docs/forum.md#spec-and-tickets).

## It asks before it guesses

- **Before the work**: when a substantial request leaves real decisions open, the orchestrator asks you a few numbered
  questions, each with a recommended answer. Reply “ok” to accept them all. Small or clear tasks start at once.
- **During the work** (Team mode): a member facing an open decision asks the orchestrator on the forum, which answers
  there, or asks you first when only you can decide. In Delegation mode, sub-agents return their questions with their
  report.

These are instructions given to the models, not something the code can force.

## Agent skills

The skills the agents follow are **not ours**: they are [Matt Pocock's skills](https://github.com/mattpocock/skills)
(MIT licence), working methods for software engineering such as `tdd`, `diagnosing-bugs`, `code-review`,
`codebase-design` and `grilling` (the one behind the questions above). MYRMIND includes the 27 he publishes (not his
beta or rarely used ones) and gives the same set to every agent, whatever its provider. It is not affiliated with their
author.

**Your own skills**: in the ⚙ tab, “Add a skill” takes any folder containing a `SKILL.md` file; the tab also shows how
many skills the agents have ([details](docs/configuration.md#your-own-skills)).

## Installation

**From the VS Code Marketplace**: install [Node.js](https://nodejs.org) ≥ 20 and dsh
(`npm install -g @deepseek-ai/dsh@0.2.2-rc.5`), then search for **MYRMIND** in the Extensions view and click Install.

**From this repository**: you need Node.js ≥ 20, git and VS Code, plus the official client of each subscription you use
(none for APIs).

```bash
node lib/starter.js               # empty configuration: add your providers in the ⚙ tab
npm install
scripts/setup-profile.sh          # engine profiles and runtimes
scripts/install-agent-tools.sh    # skills and forum server, per account
scripts/install-extension.sh      # packages and installs the extension, then reload VS Code
```

Details: [docs/installation.md](docs/installation.md). To set up the orchestrator and your models:
[a complete example](docs/configuration.md#complete-example).

## Usage

Open a project folder in VS Code, then click the **MYRMIND** icon in the activity bar or run “MYRMIND: Open”. Tabs:
**Chat** (with the orchestrator), **Team** (agents, tokens, quotas), **Forum**, **⚙** (policy, providers, models,
skills).
Conversations are kept in a history and can be resumed; the **Team** tab shows tokens per agent and per team
(orchestrator included) and account quotas when they exist.
From the command line: `scripts/dsh.sh` from your project.

**Commenting while it works**: the message box stays active while the orchestrator runs. Your comment is read before
its next step, without interrupting the current model call or tool. A comment sent after the last step is lost.

## Documentation

| Document | Contents |
|---|---|
| [docs/science.md](docs/science.md) | research for and against, vocabulary, related work |
| [docs/benchmark.md](docs/benchmark.md) | how to measure whether it works: protocol, metrics, what is missing |
| [docs/roadmap.md](docs/roadmap.md) | proposed changes, not implemented: benefits, limits, costs |
| [docs/installation.md](docs/installation.md) | from the Marketplace or the repository, accounts, keys |
| [docs/architecture.md](docs/architecture.md) | layers, components, what is enforced, security and sandbox |
| [docs/providers.md](docs/providers.md) | subscriptions, paid or free APIs, local servers |
| [docs/configuration.md](docs/configuration.md) | providers, models, orchestrator policy |
| [docs/forum.md](docs/forum.md) | threads, team rules, waiting, replacements, spec and tickets |
| [docs/tokens.md](docs/tokens.md) | efficiency strategy, measurement, quotas |

## Repository layout

| Path | Contents |
|---|---|
| `config/providers.json` | single source: providers, model catalogue, orchestrator (local, not in git) |
| `lib/` | configuration generation, provider presets, quotas, server health, keys, skills |
| `dsh/` | orchestrator policy and dsh patches (some files are generated) |
| `forum/server.mjs` | the forum's MCP server |
| `plugins/` | orchestrator adapter, token metering, mid-turn comments, test plugin |
| `vscode/` | the VS Code extension (interface, session, first-launch setup) |
| `scripts/` | installation, launch, packaging, tests |

## Known limits

- **No measured benefit yet**, neither on quality nor on tokens.
- Much of the organisation is **instruction, not code**: cross-provider review, cheapest model first, checking the
  result and the orchestrator's authority over decisions depend on the models following the policy
  ([details](docs/architecture.md#enforced-or-asked)).
- Agents share one working folder. File ownership is checked when the team is created, not when files are written.
- An agent runs once per task; a debate is a series of messages on a thread.
- A subscription orchestrator sends the whole history again at every step (no token streaming, no images).
- Tested on Linux; macOS and Windows support is new.
- Subscription credentials are never extracted or copied; API keys stay outside the repository (`~/.config/curia/keys.env`).

## Licence

Copyright (C) 2026 Andrameleck. MYRMIND is free software under the **GNU AGPL v3**: see [LICENSE](LICENSE).
If you modify MYRMIND and make it available to users, including over a network, you must give them the modified source
under the same licence.

Third-party components: [dsh](https://www.npmjs.com/package/@deepseek-ai/dsh) (DeepSeek Harness, MIT);
[Matt Pocock's skills](https://github.com/mattpocock/skills) (MIT); the Share Tech Mono and Source Serif 4
fonts under the SIL OFL (see `vscode/media/fonts/OFL.txt`).
