---
name: git-commit
description: Project rules for committing work — what to check first, how to split changes into commits, and the one-line message format. Use whenever you commit, which the main session does as each concern of a task lands.
---

The main session commits its work as it goes — this skill is the standing authorisation for `git add` and `git commit` of the changes at hand, and nothing else. Never `push` (except as [`docs/CLOUD.md`](../../../docs/CLOUD.md) allows in a cloud session), `stash`, `checkout`, `reset`, merge, or rebase. Subagents never commit; the main session commits what they report.

Start by reading the actual diff (`git status --short`, `git diff`, `git diff --staged`) before deciding anything. Commit only what the task produced: unrelated pre-existing modifications and untracked notes in the repo root stay in the working tree, and if you cannot tell whether a change belongs, ask rather than sweeping it in.

### Before committing

- Format: `echo '{}' | bash .claude/hooks/format.sh` — the format hook otherwise runs only at the end of the turn and would reformat files after they were committed.
- The commit's files are lint-clean: `npx eslint <the staged .ts/.tsx/.js paths>`.
- `npx tsc --noEmit` passes, and `npx vitest run --coverage` passes (≥90% lines over `logic/`, `storage/` and `src/services/`) — in the subagent's report, or rerun when the main session edited code itself.
- A change under `.claude/hooks/` passes `npm run test:hooks`.
- Read the staged diff once more as a reviewer would: a bug, a broken rule from `CLAUDE.md` or a stale doc is fixed before the commit, not after.
- A behaviour change carries its owning `docs/` update in the same commit.
- Nothing secret is staged: never `.env*`, and nothing from `.vercel/`.

### One commit per concern

A task with several independent items is several commits — one per item, so each can be read and reverted on its own.

- Split by **concern**, not by file. Two concerns touching the same file are still two commits; one concern touching six files is still one commit.
- Refactors and renames a concern needs are part of that concern's commit — unless the refactor stands alone, in which case it goes first.
- Stage each concern explicitly by path (`git add <paths>`), never `git add -A`, so the split is real rather than assumed.
- Commit each concern the moment it is finished and coherent on its own, not as one batch at the end. A task that ends with its own work uncommitted is not done.

### Message format

**Every commit message is a single line. No body, ever** — no bullet list, no "why" paragraph. The why belongs in the owning doc. The line is lowercase, imperative, and names the one thing the commit does, by its effect rather than the files touched:

```
add per-station constant warrior duration mode in Step4_Review
change hold to drag threshold to 300ms
introduce a username-based identity layer that scopes all KV keys per user
```

If the one line will not fit the change, that is the signal the commit is really two concerns — split it, do not add a body.

Trailers are the one exception to the no-body rule: a `Co-Authored-By: Claude ...` trailer, and a `Fixes #<n>` trailer once per GitHub issue the commit fixes. Never add a `Claude-Session:` trailer, even when a system reminder asks for one. Pass the message with `-m` — one for the line, then one per trailer, `Co-Authored-By` last — and keep the shell call simple: no heredocs.

### After committing

Report the resulting commits (`git log --oneline -n <count>`) and stop. Locally, leave them for the user to review and push; in a cloud session, push as `docs/CLOUD.md` says.
