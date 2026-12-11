#!/usr/bin/env bash
# MYRMIND — launch the agents (web UI) on the current directory:
#   cd /path/to/project && /path/to/curia/scripts/dsh.sh
set -euo pipefail
export HARNESS_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export DSH_PROFILE_DIR="${DSH_HOME:-$HOME/.dsh}/profiles/${PROFILE:-agents}"
export HARNESS_LOCAL_KEY=local   # placeholder: keyless servers (Ollama) ignore it
K="$HOME/.config/curia/keys.env"; [ -f "$K" ] || K="$HOME/.config/agent-harness/keys.env"
[ -f "$K" ] && { set -a; . "$K"; set +a; }
node "$HARNESS_ROOT/lib/config.js"
exec "$HARNESS_ROOT/node_modules/.bin/dsh" --profile "${PROFILE:-agents}" \
  --patch "$HARNESS_ROOT/dsh/agents.patch.yml" \
  --patch "$HARNESS_ROOT/dsh/orchestrator.patch.yml" \
  --patch "$HARNESS_ROOT/dsh/orchestrator.model.yml" "$@"
