#!/usr/bin/env bash
# Skills and forum server for every account: see scripts/install-agent-tools.js.
exec node "$(dirname "$0")/install-agent-tools.js" "$@"
