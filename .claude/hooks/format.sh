#!/usr/bin/env bash
# Stop/SubagentStop hook: runs the repo's prettier over changed files in place. Never blocks; always
# exits 0. See docs/END-OF-TURN.md.
set -uo pipefail

payload="$(cat)"
# The tree the session is working in, not the one it started in — see docs/DESIGN.md.
cwd="$(printf '%s' "$payload" | jq -r '.cwd // empty' 2>/dev/null)"
ROOT="$(git -C "${cwd:-.}" rev-parse --show-toplevel 2>/dev/null)"
[ -d "$ROOT" ] || ROOT="${CLAUDE_PROJECT_DIR:-}"
[ -d "$ROOT" ] || ROOT="$(git rev-parse --show-toplevel 2>/dev/null)"
[ -d "$ROOT" ] || exit 0
cd "$ROOT" || exit 0

marker=".claude/.format-baseline"
start=$(date +%s%N)

report() {
  ms=$(( ($(date +%s%N) - start) / 1000000 ))
  if [ "$ms" -lt 1000 ]; then t="${ms}ms"; else t="$(awk "BEGIN{printf \"%.1fs\", $ms/1000}")"; fi
  jq -n --arg m "$1 ($t)" '{systemMessage: $m, suppressOutput: true}'
  exit 0
}
skip() {
  jq -n --arg m "$1" '{systemMessage: $m, suppressOutput: true}'
  exit 0
}

# Only the repo's lockfile-pinned prettier: a global one formats differently — see docs/END-OF-TURN.md.
PRETTIER="node_modules/.bin/prettier"
[ -x "$PRETTIER" ] || skip "format skipped: prettier not installed (npm ci)"
run_prettier() {
  "$PRETTIER" --write --ignore-unknown --no-error-on-unmatched-pattern "$@" >/dev/null 2>&1
}

# One-time whole-repo sweep the first time this runs in a tree — see docs/END-OF-TURN.md.
if [ ! -f "$marker" ]; then
  run_prettier .
  mkdir -p .claude && date -Iseconds > "$marker"
  report "format ✓"
fi

# NUL-delimited so Hebrew and spaced filenames survive.
mapfile -d '' -t changed < <(
  git diff --name-only -z HEAD 2>/dev/null
  git ls-files --others --exclude-standard -z 2>/dev/null
)
files=()
for f in "${changed[@]}"; do [ -f "$f" ] && files+=("$f"); done
[ ${#files[@]} -eq 0 ] && skip "format -"

run_prettier "${files[@]}"
report "format ✓"
