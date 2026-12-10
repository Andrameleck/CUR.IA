# Installation

## From the packaged extension

Install it and open the CUR.IA view: on first launch the extension copies its engine into its storage folder and
installs the dependencies by itself, downloading Node.js if the machine has none. Nothing else to install.

## From the repository

| Requirement | Note |
|---|---|
| Node.js ≥ 20, npm | Linux tested; macOS and Windows supported. The sandbox is dsh's (Landlock, Seatbelt, Windows ACL) |
| VS Code ≥ 1.85 and the `code` command | for the extension |
| Claude Code and/or Codex client | subscriptions only: [Claude Code](https://code.claude.com/docs/en/setup) (`npm install -g @anthropic-ai/claude-code`), [Codex](https://github.com/openai/codex) (`npm install -g @openai/codex`). An account whose client is missing is skipped, with a message |
| API keys (optional) | for API providers, in `~/.config/curia/keys.env` |
| git and network access | to clone the skills |
| python3 | smoke tests only |

The old file `~/.config/agent-harness/keys.env` is still read if the new one does not exist.

```bash
node lib/starter.js              # config/providers.json with the Claude Code and Codex subscriptions found
                                 # on this machine; add your APIs and local servers from the ⚙ tab
                                 # (the file is not in git)
npm install
scripts/setup-profile.sh         # dsh profiles and runtimes (claude-code, codex)
scripts/install-agent-tools.sh   # skills and forum server on each account
scripts/install-extension.sh     # packages vscode/ into curia.vsix and installs it
```

The packaged extension does the same on first launch. A subscription is found when its client is a command of the
system or its account folder (`~/.claude`, `~/.codex`) exists; with none, the configuration starts empty.

Then reload the VS Code window. The `curia.root` setting (or `vscode/root.txt`, written by the script) says where the
repository is.

## Accounts

Each Claude account is a configuration folder (`~/.claude-<name>`); Codex uses `~/.codex` or `~/.codex-<name>`.
Declare them in the ⚙ tab or in `config/providers.json` (see [configuration](configuration.md)). CUR.IA never reads
OAuth tokens: it runs the official clients.

## Skills

The 27 published skills of [Matt Pocock](https://github.com/mattpocock/skills) are installed automatically: at first
launch of the packaged extension, or by `scripts/install-agent-tools.sh` from the repository. After adding an account,
run it again with the **Install skills and forum** button of the ⚙ tab.

Neither updates them. From the repository: `git -C vendor/mattpocock-skills pull`, then run the script again. The
packaged extension ships the version present in `vendor/` when the package was built. To add your own, see
[configuration](configuration.md#your-own-skills).

## Upgrading from “Agent Harness”

`install-extension.sh` uninstalls the old `local.agent-harness` extension. The `agentHarness.root` setting became
`curia.root`.

## Tests

- `node scripts/ci/test-extension.js <unzipped vsix>/extension`: installs a packaged extension and runs a mission
  against a fake model server. No account or key needed. GitHub Actions runs it on Linux, macOS and Windows.
- `scripts/smoke-test.sh [agent_tool ...]` (or `npm run smoke`): calls each agent through its real client, so it uses
  some quota. By default all six paid agents: name the ones you want, for example
  `scripts/smoke-test.sh agent_codex_luna agent_claude_haiku`. Needs `python3` and the `agents-cli` profile.

## Marketplace package

`scripts/package-marketplace.sh` builds `dist/curia-<version>.vsix`, which contains the engine. Only files tracked by
git are included, so commit new files first. It removes `vscode/root.txt`: run `scripts/install-extension.sh` again to
use your repository afterwards. A new version of the
extension (`version` in `vscode/package.json`) updates the engine and keeps the user's configuration. If `curia.root`
is set, that repository is used instead.

Before publishing: create a publisher at <https://marketplace.visualstudio.com/manage>, put its identifier in
`publisher` and remove `"private": true` (`vscode/package.json`), build the package again and upload it from that page.
