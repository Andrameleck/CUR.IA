# CUR.IA

A curia of AI agents inside VS Code: an orchestrator splits your goal, picks models among those you connect (subscriptions, API keys or local servers), organises them (alone, in parallel, or as a team that discusses on a readable forum), and aims for the best result per token.

## Why?

A model reviewing its own work can be unreliable, and using a strong model for every chore is expensive. CUR.IA adapts the organisation to the task: a review by another model for work that matters, cheaper or local models for bulk work, a single agent when the task is simple. Research on multi-agent systems is promising but mixed ([evidence for and against](https://github.com/Andrameleck/CUR.IA/blob/main/docs/science.md)), and CUR.IA's own benefit has not been measured yet.

**Alpha. Linux, macOS and Windows (macOS and Windows support is new).**

The engine is [dsh (DeepSeek Harness)](https://github.com/deepseek-ai/deepseek-harness), an open-source agent runtime (MIT). CUR.IA installs it for you and adds the orchestrator, the teams, the forum and this interface. It does not require DeepSeek models.

## Getting started

1. Click **Install**, then open the CUR.IA view. The engine is downloaded once, by itself (more than 1 GB, a few minutes).
2. CUR.IA proposes the Claude Code and Codex subscriptions it finds on your machine, and nothing else. Add or remove providers in the ⚙ tab: subscriptions, API keys or local servers. API keys go in `~/.config/curia/keys.env`, one `NAME=key` per line.

Nothing else to install. If a subscription needs the [Claude Code](https://code.claude.com/docs/en/setup) or [Codex](https://github.com/openai/codex) client and it is missing, CUR.IA says so when you configure it.

## You decide what the agents may do

A selector under the message box applies to the orchestrator and every agent: **Project only** (default: they change files in your project, nowhere else), **Approve for me** (risky actions are reviewed automatically) or **Full access** (no sandbox, after a confirmation).

## Agent skills

The agents use [Matt Pocock's skills](https://github.com/mattpocock/skills) (MIT licence): test-driven development, bug diagnosis, code review, design and more. They come with the extension; skills of yours with the same name are kept. You can add your own from the ⚙ tab (a folder with a `SKILL.md` file), which also shows how many the agents have.

## It asks before it guesses

Before a substantial task with open decisions, the orchestrator asks you a few questions, each with a recommended answer. During a team's work, agents ask the orchestrator on the forum, where you can read the exchange.

## What the extension writes

Its engine in the extension's storage folder, dsh profiles in `~/.dsh`, agent skills in `~/.agents/skills`, and, for each subscription account, skills and a forum server in that account's configuration folder.

Source and documentation: <https://github.com/Andrameleck/CUR.IA> — AGPL-3.0.
