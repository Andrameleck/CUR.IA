#!/usr/bin/env bash
# Package and install the VS Code extension from vscode/.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/vscode"
printf '%s\n' "$ROOT" > root.txt
npx --yes @vscode/vsce package --allow-missing-repository --skip-license -o curia.vsix
code --uninstall-extension local.agent-harness >/dev/null 2>&1 || true
code --install-extension curia.vsix --force
