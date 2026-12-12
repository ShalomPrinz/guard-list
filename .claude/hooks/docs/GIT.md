# Git rules

`commits.py` runs on `PreToolUse` for `Bash` and enforces two rules. Both it and `branches.py` split the
command with `shared/shell.py` (quote-aware, following `cd`, `git -C` and `sh -c` bodies, skipping heredoc
bodies), so a command that only quotes a git command (`rg 'git add'`) is not taken for one. A command shlex
cannot parse is refused whenever it mentions `git`.

A `git commit` with a `Claude-Session:` trailer is refused: a cloud session's system prompt asks for that
trailer and outranks the written rule in the [`git-commit`](../../skills/git-commit/SKILL.md) skill, so the
rule is enforced here instead.

A subagent (an input with `agent_id`) leaves git state alone, since only the main session commits (root
`CLAUDE.md`, Subagents). The hook enforces that on `add`, `commit` and `stash`, the writes an agent
plausibly reaches for, rather than on a list of every git write; read-only git stays open.

## Push branches

`branches.py` runs on `PreToolUse` for `Bash` in cloud sessions only and denies a `git push` to a branch
that is not `claude/<kebab-slug>`, or to the branch the session started on unless a user prompt names it
exactly, and any force push or branch delete, since `.claude/settings.json` allows `git push -u origin claude/*`
without the auto-mode check and this hook is then the only guard. The start branch is assigned by the cloud
system prompt with a random `claude/` name, so it looks compliant; [`docs/CLOUD.md`](../../../docs/CLOUD.md)
holds the rule, and the hook reads the start branch from the transcript's first `gitBranch`.
