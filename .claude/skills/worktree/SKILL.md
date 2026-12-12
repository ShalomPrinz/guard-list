---
name: worktree
description: Project rules for doing a task in a dedicated git worktree — creating it, restoring the git-ignored files and installs it needs, the branch boundaries, committing each concern as it lands, and tearing it down. Use only when the user explicitly asks for worktree mode, or asks to create, remove, or clean up a worktree. Never run `git worktree` without reading this skill first.
---

Substitute `<slug>` throughout and take `<repo-root>` from the actual project root.

Pick a short `snake_case` topic slug naming the change (`short_list_groups`, `unite_sorting`) — not a file name. It names both the branch and the worktree directory.

### Where the work lives — read before anything else

**Create the worktree first, before reading further or touching any file:**

```
bash <repo-root>/.claude/skills/worktree/setup.sh <slug> [base_ref]
```

That one command is the whole setup. It creates `<repo-root>-<slug>` on a new branch `<slug>` off `base_ref` (default `main`; pass `origin/<branch>`, fetched first, to continue a remote branch), copies `.env.local` when main has one, adds the worktree to `permissions.additionalDirectories` in `<repo-root>/.claude/settings.local.json`, and runs `npm install`.

Then run every command from **`<repo-root>-<slug>`**, on the local branch **`<slug>`**. Do not `cd` to `<repo-root>` — it stays on `main`, untouched. Do not merge, rebase onto, fast-forward or otherwise touch `main`. Do not push, do not open a PR.

### Commit as you go — not optional

Committing is pre-authorised here as everywhere: `git add` and `git commit` on branch `<slug>`, for this task's changes only. Follow the [`git-commit`](../git-commit/SKILL.md) skill for every commit, and commit each concern the moment it is finished. Reaching the end of the task with uncommitted work is a process bug: split the remainder by concern and commit it before you report.

### When the last step is done

Report the branch's commits (`git log --oneline <base_ref>..<slug>`) and **stop**. Leave the branch for the user to review and merge.

### Teardown

Only when the user asks, and only after the branch's PR is merged:

```
cd <repo-root> && bash <repo-root>/.claude/skills/worktree/teardown.sh <slug> [pr_number]
```

Pass `pr_number` when the PR's head branch is not named `<slug>` (one pushed from a cloud session). It removes the worktree, both branches and the `additionalDirectories` entry, and refuses if the worktree has uncommitted changes or the local tip differs from the merged PR's. `cd` first — the worktree directory is deleted.
