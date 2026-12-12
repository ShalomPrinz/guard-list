#!/usr/bin/env bash
# SessionStart hook: in a cloud session only, installs the npm dependencies, so lint, format and tests
# are ready from the first turn.
set -uo pipefail
[ "${CLAUDE_CODE_REMOTE:-}" = "true" ] || exit 0

ROOT="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null)}"
[ -d "$ROOT" ] || exit 0
cd "$ROOT" || exit 0

# npm ci wipes node_modules, so skip it when the lockfile matches the one it last installed from.
stamp="node_modules/.cloud-lock-hash"
hash="$(sha256sum package-lock.json | cut -d' ' -f1)"
[ -f "$stamp" ] && [ "$(cat "$stamp")" = "$hash" ] && exit 0
if npm ci --no-audit --no-fund >/dev/null 2>&1; then
  printf '%s' "$hash" > "$stamp"
else
  # SessionStart stdout reaches Claude as context, so name the failure there rather than fail the session.
  echo "Cloud install failed: npm ci. Rerun it before relying on lint, format or tests."
fi
exit 0
