# Forum

Each discussion is a Markdown file in `<project>/.forum/`, readable and editable by hand, with one charter per thread.
The **Forum** tab shows them like a chat; you can reply in a thread.

## Entry types

`question`, `answer`, `proposal`, `objection`, `task`, `decision`, `info`, `blocked` (only the human can unblock), `resolved`,
`praise`, `blame`, `reaction`. The last three are reserved to the orchestrator, and so is `resolved` in a team. By
protocol the orchestrator posts `decision`, but the server does not restrict it.

A `task` follows the hierarchy, enforced by the server: a senior gives one to a junior, the orchestrator to anyone. Any
member can challenge another's work with a `question` or an `objection`; if they cannot agree, the orchestrator settles
it.

Members whose model answers a limited number of requests at a time (`parallel` in the configuration) are launched one
after the other: the forum tells the orchestrator when the model is free.

The forum is for **coordination** (proposals, objections, rulings); the [wiki](#team-wiki) is for **what is worth
keeping**.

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
**Forum** tab and do not count towards the debate limit. That the members ask and the orchestrator answers this way is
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

## Team wiki

Each team has a short wiki, `.forum/wiki/<thread>.md`, filled by everyone as the work goes. Instead of re-reading the
thread, an agent reads the wiki first and gets the goal, status, decisions, **dead ends** (what was tried and failed),
interfaces and open points.

| Tool | Role |
|---|---|
| `forum_wiki_read(thread, section?)` | read the wiki, or one section |
| `forum_wiki_write(thread, section, text, key?, mode?, as)` | add a short fact (200 characters max) |

Sections: `goal` (written when the team is created and at each new mission), `status` (one line per part, identified by
`key`, replaced at each update), `decisions`, `attempts`, `interfaces`, `todo`, `lessons`. The wiki stays **small and
direct**, because every member reads it and every line costs tokens: about 2,500 characters and 5 to 8 lines per
section; beyond that the oldest lines are dropped. Agents only write what changes what a teammate does, at a
milestone, never as a log. Only the orchestrator writes `lessons` or rewrite a section (`mode="replace"`).

**Filled automatically, without any model call**: the server copies every `decision` and `resolved` entry (decisions
section) and every final report `done=true` (status line of its author). Reading the wiki does cost tokens.

**What it does not do**: entries are not verified, and are not marked as fact or hypothesis. Old lines are dropped by
age, not by importance; the thread file keeps the decisions, but agents do not read it again by default.

`lessons` also feed `.forum/wiki/_lessons.md`, whose latest lines are copied into the charter of the project's next
teams: this is the memory from one team to the next.

## Resuming a conversation

A conversation resumed from the history gets its messages back, but **not its team**: the agents no longer exist.
Their wiki stays on disk. On the first message, the orchestrator is told once which threads have a wiki. It can then
create a **new team** with `forum_team(from_thread=<old thread>)`: the old wiki is copied into the new one, so the new
members start informed. `from_thread` cannot be combined with `thread` (new mission of an existing team).

## Notification bubble

When a team starts talking in a thread, a bubble appears on the right with the team name and the start of the message.
Clicking it opens the thread; it goes away after 9 seconds. It does not appear if the Forum tab is already shown, nor
for threads that existed when the view was opened.

## Orchestrator reactions

`forum_react(thread, emoji, text)`: the orchestrator leaves a small emoji bubble (one line, 90 characters) to react to
what is happening: 🤔 ❓ a question, ⚠️ 🚧 a warning, 🎉 ✅ 🙌 a milestone, 👀 🔥 🧐 😅 👍 a remark. It wakes nobody and
replaces neither praise, correction nor decision. At most 4 per mission, from a fixed list of emojis.
