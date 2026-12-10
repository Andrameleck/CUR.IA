# CUR.IA

A curia of AI agents inside VS Code: an orchestrator builds a team from the models you connect (subscriptions, API keys or local servers), coordinates it through a readable forum, and aims for the best result per token.

**Alpha. Linux, macOS and Windows (macOS and Windows support is new). The interface is in French for now.**

The engine is [dsh (DeepSeek Harness)](https://github.com/deepseek-ai/deepseek-harness), an open-source agent runtime (MIT). CUR.IA installs it for you and adds the orchestrator, the teams, the forum and this interface. It does not require DeepSeek models.

## Getting started

1. Click **Install**, then open the CUR.IA view. The engine is downloaded once, by itself (more than 1 GB, a few minutes).
2. Add your providers in the ⚙ tab: subscriptions, API keys or local servers. API keys go in `~/.config/curia/keys.env`, one `NAME=key` per line.

Nothing else to install. If a subscription needs the [Claude Code](https://code.claude.com/docs/en/setup) or [Codex](https://github.com/openai/codex) client and it is missing, CUR.IA says so when you configure it.

## What the extension writes

Its engine in the extension's storage folder, dsh profiles in `~/.dsh`, agent skills in `~/.agents/skills`, and, for each subscription account, skills and a forum server in that account's configuration folder.

Source and documentation: <https://github.com/Andrameleck/CUR.IA> — AGPL-3.0.
