#!/usr/bin/env bash
# Creates a worktree for <slug> and restores everything git does not track, so the
# app is runnable there. Invoked by the `worktree` skill as its single setup step.
set -euo pipefail

slug="${1:-}"
if [[ ! "$slug" =~ ^[a-z0-9]+(_[a-z0-9]+)*$ ]]; then
    echo "usage: setup.sh <snake_case_slug> [base_ref=main]" >&2
    exit 1
fi

# Resolve main's root from the script's own path, not the cwd — the script must never
# branch a worktree off another worktree.
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
wt="$root-$slug"

[[ -e "$wt" ]] && { echo "refusing: $wt already exists" >&2; exit 1; }

echo "==> worktree $wt on branch $slug"
git -C "$root" worktree add -b "$slug" "$wt" "${2:-main}"

echo "==> git-ignored files"
# The local KV credentials scripts/local-api.ts reads; absent means npm run dev:api has no KV.
if [[ -f "$root/.env.local" ]]; then
    cp "$root/.env.local" "$wt/.env.local"
fi
# The format hook baselines a tree that has none, sweeping the whole repo on its first run.
if [[ -f "$root/.claude/.format-baseline" ]]; then
    cp "$root/.claude/.format-baseline" "$wt/.claude/.format-baseline"
fi

echo "==> claude additionalDirectories"
settings="$root/.claude/settings.local.json"
[[ -f "$settings" ]] || echo '{}' > "$settings"
tmp="$(mktemp)"
jq --arg d "$wt" \
    '.permissions.additionalDirectories = ((.permissions.additionalDirectories // []) | if index($d) then . else . + [$d] end)' \
    "$settings" > "$tmp"
mv "$tmp" "$settings"

echo "==> npm install"
(cd "$wt" && npm install)

echo
echo "worktree ready: $wt (branch $slug)"
