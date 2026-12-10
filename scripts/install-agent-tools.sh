#!/usr/bin/env bash
# Give every worker account the Matt Pocock skills and the forum MCP server.
# Existing skills with the same name are kept (never overwritten).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/vendor/mattpocock-skills"
NODE="$(command -v node)"
[[ -d "$SRC" ]] || git clone -q https://github.com/mattpocock/skills.git "$SRC"
mapfile -t SKILLS < <("$NODE" -e 'for (const s of require(process.argv[1]).skills) console.log(s)' "$SRC/.claude-plugin/plugin.json")

link_skills() { # <skills dir>
  mkdir -p "$1"
  local s name added=0 kept=0
  for s in "${SKILLS[@]}"; do
    name="$(basename "$s")"
    if [[ -e "$1/$name" || -L "$1/$name" ]]; then
      [[ "$(readlink "$1/$name" || true)" == "$SRC/${s#./}" ]] || kept=$((kept + 1))
    else
      ln -s "$SRC/${s#./}" "$1/$name"; added=$((added + 1))
    fi
  done
  echo "  skills in $1: $added added, $kept own versions kept"
}

claude_account() { # <name> <config dir>
  link_skills "$2/skills"
  CLAUDE_CONFIG_DIR="$2" "$BIN" mcp remove --scope user forum >/dev/null 2>&1 || true
  CLAUDE_CONFIG_DIR="$2" "$BIN" mcp add --scope user forum -e "FORUM_AGENT=$1" -- "$NODE" "$ROOT/forum/server.mjs" >/dev/null
  # Unattended workers cannot answer permission prompts: allow the forum tools.
  "$NODE" -e '
    const fs = require("fs"), f = process.argv[1]
    const s = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {}
    s.permissions ??= {}; s.permissions.allow ??= []
    if (!s.permissions.allow.includes("mcp__forum")) s.permissions.allow.push("mcp__forum")
    fs.writeFileSync(f, JSON.stringify(s, null, 2) + "\n")' "$2/settings.json"
}

codex_account() { # <name> <CODEX_HOME>
  link_skills "$2/skills"
  CODEX_HOME="$2" "$BIN" mcp remove forum >/dev/null 2>&1 || true
  CODEX_HOME="$2" "$BIN" mcp add forum --env "FORUM_AGENT=$1" -- "$NODE" "$ROOT/forum/server.mjs" >/dev/null
  # Unattended workers: pre-approve this server only. Idempotent : on retire les lignes puis on les remet.
  sed -i '/^\[mcp_servers\.forum\]$/,/^\[/ { /^default_tools_approval_mode = /d; /^tool_timeout_sec = /d; }' "$2/config.toml"
  sed -i '/^\[mcp_servers\.forum\]$/a default_tools_approval_mode = "approve"\ntool_timeout_sec = 600' "$2/config.toml"
}

while IFS=$'\t' read -r type id dir; do
  BIN="$("$NODE" -e 'process.stdout.write(require(process.argv[1]).find(process.argv[2]) ?? "")' "$ROOT/lib/clients.js" "$type")"
  if [[ -z "$BIN" ]]; then
    echo "  $id ignoré : $("$NODE" -e 'process.stdout.write(require(process.argv[1]).missing(process.argv[2]))' "$ROOT/lib/clients.js" "$type")"
    continue
  fi
  mkdir -p "$dir"
  "${type}_account" "$id" "$dir" < /dev/null
done < <("$NODE" -e 'const c = require(process.argv[1]); for (const a of c.load().providers) if (a.type !== "openai") console.log([a.type, a.id, c.expand(a.configDir)].join("\t"))' "$ROOT/lib/config.js")

# Same skills for the orchestrator (dsh reads <project>/.agents/skills and ~/.agents/skills).
link_skills "$HOME/.agents/skills"
