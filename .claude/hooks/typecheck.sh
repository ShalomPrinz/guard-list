#!/usr/bin/env bash
# Stop/SubagentStop hook: runs `tsc --noEmit` over the project when a .ts/.tsx under src/ or tests/
# changed. Blocks the turn on failure. See docs/END-OF-TURN.md.
set -uo pipefail

payload="$(cat)"
# The tree the session is working in, not the one it started in — see docs/DESIGN.md.
cwd="$(printf '%s' "$payload" | jq -r '.cwd // empty' 2>/dev/null)"
ROOT="$(git -C "${cwd:-.}" rev-parse --show-toplevel 2>/dev/null)"
[ -d "$ROOT" ] || ROOT="${CLAUDE_PROJECT_DIR:-}"
[ -d "$ROOT" ] || ROOT="$(git rev-parse --show-toplevel 2>/dev/null)"
[ -d "$ROOT" ] || exit 0
cd "$ROOT" || exit 0

session="$(printf '%s' "$payload" | jq -r '.session_id // "nosession"' 2>/dev/null || echo nosession)"
state="${TMPDIR:-/tmp}/claude-typecheck-${session}"

mapfile -d '' -t changed < <(
  git diff --name-only -z HEAD 2>/dev/null
  git ls-files --others --exclude-standard -z 2>/dev/null
)
report() { jq -n --arg m "$1" '{systemMessage: $m, suppressOutput: true}'; }

ts=0
for f in "${changed[@]}"; do
  [ -f "$f" ] || continue
  # tsconfig.json includes src/ and tests/ only.
  case "$f" in
    src/*.ts|src/*.tsx|tests/*.ts|tests/*.tsx) ts=1 ;;
  esac
done
[ "$ts" -eq 0 ] && { report "typecheck -"; exit 0; }
TSC="node_modules/.bin/tsc"
[ -x "$TSC" ] || { report "typecheck skipped: typescript not installed (npm ci)"; exit 0; }

# Whole-project: tsc has no meaningful per-file mode, and the full run takes a few seconds.
if out="$("$TSC" --noEmit 2>&1)"; then
  rm -f "$state"
  report "typecheck ✓"
  exit 0
fi
failures="tsc --noEmit failed:"$'\n'"$(printf '%s\n' "$out" | head -30)"

# An identical failure twice downgrades to a warning instead of looping — see docs/DESIGN.md.
sig="$(printf '%s' "$failures" | md5sum | cut -d' ' -f1)"
if [ "$(cat "$state" 2>/dev/null)" = "$sig" ]; then
  rm -f "$state"
  jq -n --arg m "typecheck.sh still failing (unchanged) — not blocking again:"$'\n'"$failures" \
    '{systemMessage: $m, suppressOutput: false}'
  exit 0
fi

printf '%s' "$sig" > "$state"
printf 'typecheck.sh found problems in the code you just changed. Fix them, then finish.\n\n%s' "$failures" >&2
exit 2
