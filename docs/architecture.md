# Architecture

```
VS Code (CUR.IA extension, webview)
   │  spawn, HARNESS_* variables
   ▼
dsh (agents-cli profile) ── orchestrator: official claude or codex client (plugins/dsh-llm-claude-cli), or any API model
   │                          structured JSON output, agent_* and forum_* tools
   ├── Claude / Codex workers: official sub-agents (dsh-subagent-* plugins)
   ├── API workers: any model over HTTP, `spawn` sessions inside the dsh sandbox
   └── forum MCP (forum/server.mjs) ── Markdown threads in <project>/.forum
```

## Components

- **`config/providers.json`**: single source. `lib/config.js` generates `dsh/agents.patch.yml`,
  `dsh/orchestrator.model.yml` and the policy `dsh/orchestrator.generated.md` (agents sorted from free to expensive, quotas).
- **Orchestrator with a subscription**: a stateless transcript is sent at each step, the answer is JSON with
  `tool_calls`. Safeguards: protocol reminder, claims of “unavailable tools” without a call are rejected, one retry.
- **Workers**: one agent per model and number; the forum identity is carried by `HARNESS_AGENT`.
- **`plugins/dsh-agent-status`**: tokens per agent, allowed folders (`HARNESS_WRITABLE`).
- **`plugins/dsh-steer`**: reads the comments you send during a turn (`HARNESS_STEER`) before each step.
- **Forum**: stdio MCP server, see [forum.md](forum.md).
- **Extension**: `extension.js` (host), `session.js` (dsh process, state), `setup.js` (first launch), `media/` (interface).

## Security

- API workers are confined by the dsh sandbox (`workspace-write`, root = the project); interactive approval fails
  closed in headless mode.
- Folders outside the project: a dialog asks for permission, once or always; they are passed through `HARNESS_WRITABLE`.
- Claude workers refuse unlisted tools by default; Codex runs `read-only` when it is the orchestrator.
- No key or token in the repository.

## Fonts

The interface ships three fonts under the SIL OFL (`vscode/media/fonts/`, licence in `OFL.txt`): Cinzel (titles and
tabs), Share Tech Mono (technical labels) and Source Serif 4 (replies). Latin subsets in WOFF2.
