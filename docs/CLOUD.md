# Cloud sessions

A Claude Code cloud session (`CLAUDE_CODE_REMOTE=true`) runs in a throwaway container, so work that is not pushed is lost when it ends. These rules override the matching rules in the root [`CLAUDE.md`](../CLAUDE.md) and its skills for cloud sessions only.

## Branch and push

- Work on a branch named `claude/<task-slug>`: the branch or slug the task's prompt names, or else a short kebab-case name for the task. The branch the session starts on never counts unless the prompt names exactly that branch. Create it from `HEAD` with `git switch -c claude/<task-slug>`, or, when the prompt names one that already exists on `origin`, take it with `git remote set-branches --add origin claude/<task-slug> && git fetch origin claude/<task-slug> && git switch claude/<task-slug>` (the container's clone fetches one branch only). Those are the only branch commands allowed.
- Push every commit to that branch with `git push -u origin claude/<task-slug>`, which `.claude/settings.json` allows without a prompt. Commits still follow the [`git-commit`](../.claude/skills/git-commit/SKILL.md) skill. If a push is rejected, stop and report it.
- Never push to `main`, never force-push, never push another branch. `.claude/hooks/branches.py` denies a push that breaks this rule.
- Each push opens nothing by itself; `ci.yml` runs on pull requests to `main`.

## Environment

The `SessionStart` hook [`.claude/hooks/cloud-install.sh`](../.claude/hooks/cloud-install.sh) runs `npm ci` at the root, skipping it when the lockfile is unchanged since the last install. A failed install is named in the session's first context and does not stop the session; until it is fixed, the format, lint and typecheck hooks skip with a note. The hook tests need `uv` (`uvx pytest`), which the default cloud image has.

KV needs `.env.local`, which a cloud container doesn't have, so `npm run dev:api` there runs without Redis; tests never need it.

## Screenshots

The container is not on the user's machine, so send each screenshot with `SendUserFile` and never commit it.
