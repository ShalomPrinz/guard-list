#!/usr/bin/env bash
# Stop/SubagentStop hook: runs eslint over changed JS/TS files. Blocks the turn on failure.
# See docs/END-OF-TURN.md.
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
state="${TMPDIR:-/tmp}/claude-lint-${session}"

mapfile -d '' -t changed < <(
  git diff --name-only -z HEAD 2>/dev/null
  git ls-files --others --exclude-standard -z 2>/dev/null
)
# systemMessage is the only channel that reaches the user — always report, even when idle.
report() { jq -n --arg m "$1" '{systemMessage: $m, suppressOutput: true}'; }

files=()
for f in "${changed[@]}"; do
  [ -f "$f" ] || continue
  case "$f" in
    *.ts|*.tsx|*.js|*.jsx|*.mjs) files+=("$f") ;;
  esac
done
[ ${#files[@]} -eq 0 ] && { report "lint -"; exit 0; }
ESLINT="node_modules/.bin/eslint"
[ -x "$ESLINT" ] || { report "lint skipped: eslint not installed (npm ci)"; exit 0; }

# The config is the root eslint.config.js: bug-catching rules only, no style.
if out="$("$ESLINT" --quiet "${files[@]}" 2>&1)"; then
  rm -f "$state"
  report "lint ✓"
  exit 0
fi
failures="[eslint]"$'\n'"$(printf '%s\n' "$out" | head -30)"

# An identical failure twice downgrades to a warning instead of looping — see docs/DESIGN.md.
sig="$(printf '%s' "$failures" | md5sum | cut -d' ' -f1)"
if [ "$(cat "$state" 2>/dev/null)" = "$sig" ]; then
  rm -f "$state"
  jq -n --arg m "lint.sh still failing (unchanged) — not blocking again:"$'\n'"$failures" \
    '{systemMessage: $m, suppressOutput: false}'
  exit 0
fi

printf '%s' "$sig" > "$state"
printf 'lint.sh found problems in the code you just changed. Fix them, then finish.\n\n%s' "$failures" >&2
exit 2
