# MYRMIND

A colony of AI agents inside VS Code: an orchestrator splits your goal, picks models among those you connect (subscriptions, API keys or local servers), organises them (alone, in parallel, as a team, or as a hive that organises itself), and aims for the best result per token.

## Why?

A model reviewing its own work can be unreliable, and using a strong model for every chore is expensive. MYRMIND adapts the organisation to the task: a review by another model for work that matters, cheaper or local models for bulk work, a single agent when the task is simple. Research on multi-agent systems is promising but mixed ([evidence for and against](https://github.com/Andrameleck/CUR.IA/blob/main/docs/science.md)), and MYRMIND's own benefit has not been measured yet.

**Alpha. Linux, macOS and Windows (macOS and Windows support is new).**

The engine is [dsh (DeepSeek Harness)](https://github.com/deepseek-ai/deepseek-harness), an open-source agent runtime (MIT). MYRMIND installs it for you and adds the orchestrator, the teams, the forum and this interface. It does not require DeepSeek models.

## Getting started

1. Install [Node.js](https://nodejs.org) 20 or later, then dsh, the engine MYRMIND runs on: `npm install -g @deepseek-ai/dsh@0.2.2-rc.5`
2. Install this extension and open the MYRMIND view. It checks both (at each launch, with an **Install** or **Update** button if needed), shows the models you can already use (local servers, API keys, subscriptions), and you click **Start**.
3. Add other providers in the ⚙ tab: for an API, just paste your key. It stays on your computer, in a file only you can read.

No provider is required: use an API (Gemini, Mistral, OpenAI…), a local server (Ollama, LM Studio…) or a [Claude Code](https://code.claude.com/docs/en/setup) or [Codex](https://github.com/openai/codex) subscription. The connector of a subscription is only downloaded if you add it.

## Four modes

Chosen under the message box:

- **Hive** (default): agents take tasks by themselves, help each other and check each other's work.
- **Team**: members with roles that discuss and share a spec and tickets.
- **Delegation**: independent tasks, in parallel.
- **Solo**: the orchestrator works alone.

## What you see

Agents talk in the chat, with the command each one is running under its message; the orchestrator's messages are blue. File paths are clickable. You can write while they work. In Hive mode, you approve the plan before anything starts, and when an agent passes its token budget a window asks whether to continue or wrap up.

## You decide which models work

In the ⚙ tab, tick the models the agents may use, for example only the free ones. The orchestrator's own model is your choice, in the chat.

## You decide what the agents may do

A selector under the message box applies to the orchestrator and every agent: **Project only** (default: they change files in your project, nowhere else), **Approve for me** (risky actions are reviewed automatically) or **Full access** (no sandbox, after a confirmation).

## Agent skills

The agents use [Matt Pocock's skills](https://github.com/mattpocock/skills) (MIT licence): test-driven development, bug diagnosis, code review, design and more. They come with the extension; skills of yours with the same name are kept. You can add your own from the ⚙ tab (a folder with a `SKILL.md` file), which also shows how many the agents have.

## It asks before it guesses

Before a substantial task with open decisions, the orchestrator asks you a few questions in a form: pick among the choices (the recommended one is preselected) or write your own answer. During the work, agents ask the orchestrator in the chat, where you can read the exchange.

## What the extension writes

Its engine in the extension's storage folder, dsh profiles in `~/.dsh`, agent skills in `~/.agents/skills`, and, for each subscription account, skills and a forum server in that account's configuration folder.

Source and documentation: <https://github.com/Andrameleck/CUR.IA> — AGPL-3.0.
