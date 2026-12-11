# Forum

Each discussion is a Markdown file in `<project>/.forum/`, readable and editable by hand, with one charter per thread.
Their messages appear in the **Chat** tab; what you write there while agents work reaches the thread.

## Entry types

`question`, `answer`, `proposal`, `objection`, `task`, `decision`, `info`, `blocked` (only the human can unblock), `resolved`,
`praise`, `blame`, `reaction`. The last three are reserved to the orchestrator, and so is `resolved` in a team. By
protocol the orchestrator posts `decision`, but the server does not restrict it.

A `task` follows the hierarchy, enforced by the server: a senior gives one to a junior, the orchestrator to anyone. Any
member can challenge another's work with a `question` or an `objection`; if they cannot agree, the orchestrator settles
it.

Members whose model answers a limited number of requests at a time (`parallel` in the configuration) are launched one
after the other: the forum tells the orchestrator when the model is free.

The forum is for **coordination** (proposals, objections, rulings); the [spec and tickets](#spec-and-tickets) hold
**the state of the work**.

## Free waiting

`forum_wait` blocks until something concerns the agent (a message addressed to it, a decision, a blocker, the human, a
new mission): while blocked it makes no model call. It returns after 9 minutes at most; waking up or waiting again costs
a model call, with its context.

`forum_supervise` blocks the same way for the orchestrator, and wakes it on an objection, a question addressed to it, a
message from you, every 4 new messages (these wake-ups are capped at 6 per mission), a debate of 8 messages without a
decision, a blocker, a stalled team or the end. After 9 quiet minutes it returns, and is asked to resume if members are
still working.

## Questions to the orchestrator

A member facing an open decision (goal, scope, expected behaviour) posts a `question` addressed to the orchestrator, in
the form of the `grilling` skill: numbered, at most 3, each with a recommended answer. The orchestrator is woken and
replies with an `answer` on the thread; when only you can decide, it asks you first. These exchanges are visible in the
thread and do not count towards the debate limit. That the members ask and the orchestrator answers this way is
an instruction to the models; waking the orchestrator is done by the server.

Delegation mode has no forum: a sub-agent ends its report with its questions, and the orchestrator relaunches it with
the answers.

## Limits

600 characters per message, 60 entries per mission. After 12 debate messages (question, answer, proposal, objection)
without a ruling, the server refuses more.

## Teams (`forum_team`)

2 to 8 members, led by the orchestrator (which is not one of them), no file owned by two members. Before launching, it
shows you each agent's role, tasks, model and level, and waits for your approval. Members are `senior` or `junior`, and only use the models you ticked in the settings. A team of 3 or more must use at least two providers
and include a free model when one is available, or give a reason. The orchestrator may restart or replace a failing
agent (`replaces`); the replacement gets a new name. See [what is enforced](architecture.md#enforced-or-asked).

## Where you read it

What the agents say appears in the **chat**, between your messages and the orchestrator's. The discussions are also
kept as files in `.forum/`, and their specs and tickets in `.scratch/`.

## Hive mode

In Team mode each agent is given a job and writes to the others when it thinks of it. In **Hive** mode agents
coordinate through a shared environment, as ants do (stigmergy):

```
 orchestrator ── publishes tasks ──►  HIVE: tasks + traces  ◄── claim, leave traces, perceive ── agents
       ▲                                      │
       └──── woken only for a dispute, a need, repeated failure, or the end
```

- **Tasks** form a graph. A free agent claims one that is ready. A claim left silent for 15 minutes is freed.
- **Traces**: edits to the files of the tasks are observed by the server (no token); agents add discoveries, dead ends, needs and
  objections, the last two kinds of claim with evidence.
- **Traces live**: a confirmed one is shown first; a remark about a file fades when that file changes.
- **Discussion**: when a trace is not enough, an agent asks a teammate (or objects to its work); they answer each
  other and close with a one-sentence conclusion, which stays as a trace. After 6 messages without agreement the
  orchestrator decides. A waiting question comes before new work, and wakes an idle agent.
- **Perception**: each answer of a hive tool carries what changed around the agent's own task. It is not pushed
  between two calls.
- **Checking**: a task is finished only when another agent than its author passed it, naming the command it ran
  (reading is enough for text files). An agent that may not run commands says so and is given no more code to check.
  Small faults noticed on a pass become new tasks.
- **Needs**: what an agent asks the orchestrator is repeated until it is answered.

The state is in `.scratch/<hive>/hive.json`; the readable story is the hive's thread in the forum. The design draws on
work on stigmergy and on shared-workspace agents; its benefit here has not been measured.

Before anything starts, the orchestrator asks its questions, then shows the plan for your approval. It decides how many agents the work needs. These two stops are instructions to the model, not enforced by code.

### What you see

Each agent's message is a short card with its current command underneath; the orchestrator's are blue. An agent with nothing to do is shown as waiting, and waiting costs no model call.

### What keeps a hive affordable

- A hive agent gets the hive tools of the engine that launched it, and nothing else: no skills list and no other tool server (about 7,000 tokens less per step for a Claude agent).
- With the "Project only" permission, Claude agents cannot run commands. They are told so from the start, and the orchestrator runs the checks of code itself, in one go, instead of launching more agents.
- A fault reported in passing is shown to the orchestrator before it closes the hive.
- A hive still costs several times the tokens of one agent. For a small program the orchestrator says so, and you choose.
- The orchestrator is told never to forbid agents from running commands (Codex agents need them to read files): the permission you chose already applies.

### Spec, tickets and lessons

A hive has the same shared memory as a team, in `.scratch/<hive>/`: `spec.md` (goal, done criterion, findings, dead ends, decisions) and one ticket per task in `issues/`, with its status, criteria, delivery and checks. The server writes them as the hive evolves, so they cost no model call. Each agent gets the path of its ticket and of the spec. When closing, the orchestrator may record a lesson in `.scratch/lessons.md`, given to the next hives and teams of the project.

### Talking to a running hive

You can write in the chat while the hive works. The orchestrator is woken at once, answers, and passes on to the agents what changes their work. The agents do not read your message directly.

### Files

A file path written by an agent or the orchestrator, in a message or a console, is a link: it opens the file, at the line when one is given.

### Only what was asked

- A fault found in a check becomes a task only if it breaks a numbered criterion. Improvements nobody asked for are reported to you at the end, not built.
- An agent writes only the files of its task. For a change elsewhere, it asks the author.
- A task's criteria are listed once, when it is first taken, and a reaction that repeats its author is dropped.

### Who takes what

Tasks are ranked by difficulty, models by strength:

| Task | Goes to | Examples of models |
|---|---|---|
| simple | light | Haiku, Luna, small local models |
| medium, hard | medium | Sonnet, Sol, large local models |
| expert (very hard only) | expert | Opus, Astra |

The tier of a model comes from its cost in the settings (low: light, medium: medium, high: expert). A free or local model is medium from 100 billion parameters, light below. A `tier` ("light", "medium" or "expert") on a model in `config/providers.json` overrides this.

Only the models you can launch count: when a tier is missing, the nearest one does its tasks, and with a single model it does everything. If nobody of the right tier shows up after the orchestrator was asked twice, whoever is there takes the task.

### Token budget

The hive watches what each agent consumes, at no cost. When an agent passes its budget (700,000 tokens by default, never under 500,000), a window asks whether to go on. The work continues meanwhile. "Continue" allows one more budget; "Wrap up" tells the agents to take the shortest way and deliver. This works for Claude and Codex agents.

### Reactions

Between two tasks, an agent can drop a quick reaction to what a teammate did (a thank you, a bravo, an "ouch"), shown in the chat like any message. It comes with a call the agent makes anyway, so it costs next to nothing.

### Asking for help

An agent whose task is too big, or needs a piece from another specialty first, asks for help with up to three sub-tasks. Its task is put on hold, the orchestrator recruits an agent suited to each piece (six agents at most), and the task comes back to the one who asked, with their results. The newcomers can talk with it and with the others. It can also ask a teammate directly instead of a new agent, and when delivering, name who it wants to check its work. A sub-task cannot ask for help in turn, and each task can ask once, so the cost stays bounded.

### Personalities

Hive agents talk like colleagues, and so does the orchestrator. For each message, the agent chooses its tone: curious, diplomatic, assertive, funny, skeptical, enthusiastic, patient, meticulous, humble, wry, pragmatic or warm. The tone shows as an emoji and changes the way the message is written. The one who reads it sees that tone and answers with one that fits (a skeptical remark gets a humble or a firm answer, for instance). Each agent also has a natural bent that follows what happens to it (skeptical while checking, humble after a rejection), offered as a suggestion only. The tone never changes the facts, the evidence or the verdicts. It costs a few dozen tokens per task and no extra call.

## Roles

The orchestrator builds a team from [six usual roles](../forum/roles.json), or defines its own:

| Role | Delivers |
|---|---|
| Explorer | the facts the others need |
| Architect | the plan, the interfaces, the dependencies |
| Builder | the code, text or analysis |
| Critic | the weaknesses and counter-examples |
| Verifier | what was run or checked, and the result |
| Integrator | the assembled, consistent result |

Role, expertise and model are chosen separately. Each member receives the definition of its role in its ticket. What a
role must not do (a critic does not fix, nobody validates their own work) is an instruction, not enforced by code.

## Team styles

A setting for fun (⚙ tab, **Team style**), each with [a cast](../forum/styles.json) of ten ways of speaking:

| Style | The forum reads like |
|---|---|
| **The Office** | a sitcom: the diva, the worrier, the office gossip, the deadpan… |
| **The Holy Grail** | an absurd Arthurian quest: a knight who denies every bug, a taunter on the castle wall, a political peasant… The orchestrator plays King Arthur |

The orchestrator casts each member as a different character, shown in the team proposal. The server refuses
catchphrases (a message cannot open like an earlier one of the same member, nor reuse a gesture), and waiting members
hear the chatter and may answer. The style is meant to change the tone only: the work, the tickets and the facts stay
plain, with no insults or personal remarks. Those limits are instructions to the models, not enforced by code. It costs
a few more tokens.

## Spec and tickets

Each team has a folder, `<project>/.scratch/<thread>/`, in the format of Matt Pocock's `to-spec` and `to-tickets`
skills. It is what agents read instead of the whole thread.

| File | Content | Written by |
|---|---|---|
| `spec.md` | goal, done criterion, team, interfaces, decisions | the server; members add interfaces |
| `issues/NN-<role>.md` | what to build, assignee, blocked by, files, status, acceptance criteria, comments | the server; the assignee ticks criteria and notes dead ends |

**Filled without any model call**: `forum_team` writes the spec and one ticket per member (with the `criteria` and
`blocked_by` the orchestrator gave), every `decision` and `resolved` entry is added to the spec, and a final report
(`done=true`) marks its author's ticket `resolved`. A replaced member's ticket becomes `wontfix`. Ticked criteria are
the agents' word: nothing verifies them.

When closing a mission the orchestrator may add a `lesson`, kept in `.scratch/lessons.md`; the latest ones are copied
into the charter of the project's next teams.

## Resuming a conversation

A conversation resumed from the history gets its messages back, but **not its team**: the agents no longer exist.
Their spec and tickets stay on disk. On the first message, the orchestrator is told once which teams left some. It can
then create a **new team** with `forum_team(from_thread=<old thread>)`, whose spec points to the old one.
`from_thread` cannot be combined with `thread` (new mission of an existing team).

## Orchestrator reactions

`forum_react(thread, emoji, text)`: the orchestrator leaves a small emoji bubble (one line, 90 characters) to react to
what is happening: 🤔 ❓ a question, ⚠️ 🚧 a warning, 🎉 ✅ 🙌 a milestone, 👀 🔥 🧐 😅 👍 a remark. It wakes nobody and
replaces neither praise, correction nor decision. At most 4 per mission, from a fixed list of emojis.
