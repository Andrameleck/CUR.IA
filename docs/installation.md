# Installation

Two ways: from the VS Code Marketplace (recommended), or from the repository if you want to modify MYRMIND.

## From the VS Code Marketplace

1. Install [Node.js](https://nodejs.org) 20 or later.
2. Install dsh, the engine MYRMIND runs on, in the version it was tested with:

   ```bash
   npm install -g @deepseek-ai/dsh@0.2.2-rc.5
   ```

3. In VS Code, open the Extensions view, search for **MYRMIND** and click **Install**.
4. Open the MYRMIND view. It checks Node.js and dsh (with an **Install** or **Update** button if one is missing or
   outdated), then shows the models you
   can already use: local servers that answer, API keys already set, subscription accounts. Tick what you want and
   click **Start**.
5. In the ⚙ tab, add any other provider.

MYRMIND checks Node.js and dsh each time VS Code starts. It never installs them by itself: when you click **Install** or
**Update**, the command runs in a terminal where you can see it (for Node.js on Linux, the button opens the download
page). Apart from that, it only downloads what it adds to them: a few small packages, and the Claude
Code or Codex connector (about 420 MB each) if you configure that subscription. Updates keep your configuration.

## From the repository

| Requirement | Note |
|---|---|
| Node.js ≥ 20, npm | Linux tested; macOS and Windows supported. The sandbox is dsh's (Landlock, Seatbelt, Windows ACL) |
| VS Code ≥ 1.85 and the `code` command | for the extension |
| Claude Code and/or Codex client | subscriptions only: [Claude Code](https://code.claude.com/docs/en/setup) (`npm install -g @anthropic-ai/claude-code`), [Codex](https://github.com/openai/codex) (`npm install -g @openai/codex`). An account whose client is missing is skipped, with a message |
| API keys (optional) | for API providers: paste them in the ⚙ tab |
| git and network access | to clone the skills |
| python3 | smoke tests only |

The old file `~/.config/agent-harness/keys.env` is still read if the new one does not exist.

```bash
node lib/starter.js              # empty config/providers.json (not in git): add your providers in the ⚙ tab
npm install
scripts/setup-profile.sh         # dsh profiles and runtimes (claude-code, codex)
scripts/install-agent-tools.sh   # skills and forum server on each account
scripts/install-extension.sh     # packages vscode/ into curia.vsix and installs it
```

`setup-profile.sh` downloads the Claude Code or Codex program only if the configuration has such a provider: after
adding one, MYRMIND offers to download it.

Then reload the VS Code window. The `curia.root` setting (or `vscode/root.txt`, written by the script) says where the
repository is.

## Accounts

Each Claude account is a configuration folder (`~/.claude-<name>`); Codex uses `~/.codex` or `~/.codex-<name>`.
Declare them in the ⚙ tab or in `config/providers.json` (see [configuration](configuration.md)). MYRMIND never reads
OAuth tokens: it runs the official clients.

## Skills

The 27 published skills of [Matt Pocock](https://github.com/mattpocock/skills) are installed automatically: at first
launch of the Marketplace extension, or by `scripts/install-agent-tools.sh` from the repository. After adding an account,
run it again with the **Install skills and forum** button of the ⚙ tab.

To update them: the Marketplace extension brings newer ones with its own updates. From the repository, run
`git -C vendor/mattpocock-skills pull`, then the script again. To add your own, see
[configuration](configuration.md#your-own-skills).
