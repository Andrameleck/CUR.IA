#!/usr/bin/env bash
# (Re)create the dsh profiles used by this project:
#   agents      — from the shipped "web" template (interactive use)
#   agents-cli  — from the shipped "headless" template (scripted runs / tests),
#                 plus the local test-only plugin plugins/dsh-llm-script and
#                 plugins/dsh-steer (comments injected while a turn runs)
#
# Each profile gets the Claude Code and Codex subagent bundles, with the
# runtimes they pin overridden because they are too old for current models:
#   @openai/codex 0.153.4  -> gpt-6.1-sol / gpt-6-luna refused on ChatGPT accounts
#   claude-agent-sdk 0.3.263 (Claude Code 2.1.263) -> claude-opus-5-5 refused
#
# Agents themselves are configured in dsh/agents.patch.yml (versioned here).
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"

DSH_VERSION="$(npx dsh --version)"
CODEX_VERSION="${CODEX_VERSION:-0.172.0}"
CLAUDE_SDK_VERSION="${CLAUDE_SDK_VERSION:-0.3.337}"
PROFILES_DIR="${DSH_HOME:-$HOME/.dsh}/profiles"

setup() {
  local profile="$1" template="$2"; shift 2
  local dir="$PROFILES_DIR/$profile"
  if [[ ! -d "$dir" ]]; then
    npx dsh --profile "$profile" --from-default-profile "$template" --dump-config >/dev/null
  fi
  if ! grep -q '^overrides:' "$dir/pnpm-workspace.yaml"; then
    cat >> "$dir/pnpm-workspace.yaml" <<EOF

overrides:
  "@openai/codex": "$CODEX_VERSION"
  "@anthropic-ai/claude-agent-sdk": "$CLAUDE_SDK_VERSION"
EOF
  fi
  npx dsh plugin --profile "$profile" add \
    "@deepseek-ai/dsh-subagent-claude-code@$DSH_VERSION" \
    "@deepseek-ai/dsh-subagent-codex@$DSH_VERSION" "$@"
  echo "Profile ready: $dir"
}

setup agents web "link:$ROOT/plugins/dsh-llm-claude-cli" "link:$ROOT/plugins/dsh-agent-status" "link:$ROOT/plugins/dsh-steer"
setup agents-cli headless "link:$ROOT/plugins/dsh-llm-script" "link:$ROOT/plugins/dsh-llm-claude-cli" "link:$ROOT/plugins/dsh-agent-status" "link:$ROOT/plugins/dsh-steer"

echo
echo "Interactive: scripts/dsh.sh   (skills + forum: scripts/install-agent-tools.sh)"
echo "Smoke test:  scripts/smoke-test.sh"
