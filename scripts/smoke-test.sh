#!/usr/bin/env bash
# End-to-end smoke test of the worker agents through dsh, without any LLM:
# the scripted model (plugins/dsh-llm-script) turns each '/call' line into a
# delegation, run in parallel; each agent must answer "<NAME>-OK".
#
# Usage: scripts/smoke-test.sh [agent_tool ...]   (default: all six)
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
AGENTS=("$@")
[[ ${#AGENTS[@]} -eq 0 ]] && AGENTS=(agent_claude_opus agent_claude_sonnet agent_claude_haiku agent_codex_sol agent_codex_luna agent_codex_astra)

TASK=""
for a in "${AGENTS[@]}"; do
  TASK+="/call $a: Do not use any tool. Reply with exactly this single word and nothing else: ${a^^}-OK"$'\n'
done

node "$ROOT/lib/config.js"
WORK="$(mktemp -d)"
cd "$WORK"   # run in an empty directory: the agents get nothing to touch
OUT="$WORK/events.jsonl"
timeout "${TIMEOUT:-600}" npx --prefix "$ROOT" dsh --profile agents-cli \
  --patch "$ROOT/dsh/agents.patch.yml" --patch "$ROOT/dsh/test-script.patch.yml" \
  --json "$TASK" > "$OUT" 2> "$WORK/stderr.log"
echo "dsh exit code: $?  (events: $OUT)"

# Only completion notices count: the expected word also appears in the prompts.
NOTICES="$WORK/notices.txt"
python3 -I -c '
import json, sys
for line in open(sys.argv[1]):
    try: e = json.loads(line)
    except ValueError: continue
    if e.get("type") == "text" and "Its closing message:" in e["text"]:
        print(e["text"].split("Its closing message:", 1)[1].strip())
' "$OUT" > "$NOTICES"

FAIL=0
for a in "${AGENTS[@]}"; do
  if grep -qx "${a^^}-OK" "$NOTICES"; then
    echo "PASS  $a"
  else
    echo "FAIL  $a"; FAIL=1
  fi
done
if [[ $FAIL -ne 0 ]]; then
  echo "--- completion notices:"
  grep -o '"text": "[^"]*finished[^"]*' "$OUT" | head -20
  echo "--- stderr (tail):"; tail -20 "$WORK/stderr.log"
fi
exit $FAIL
