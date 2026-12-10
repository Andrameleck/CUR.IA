#!/usr/bin/env bash
# (Re)create the dsh profiles: see scripts/setup-profile.js.
exec node "$(dirname "$0")/setup-profile.js" "$@"
