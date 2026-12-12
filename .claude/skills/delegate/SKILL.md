---
name: delegate
description: Turn a task into a self-contained brief and hand it to the owning subagent (app-dev, api-dev, test-dev). Use whenever the main session routes work to a subagent, which CLAUDE.md requires for every change inside an owned path.
---

The main session routes; subagents do the work (CLAUDE.md, Subagents). A subagent starts cold: it knows only CLAUDE.md, its own agent file and the brief. Everything else it needs must be in the brief.

### 1. Pick the owner

The agent whose list in `.claude/ownership.json` covers the files the task changes owns it (a trailing `/` is a folder, else one file; the longest matching entry wins). Paths no agent covers — the root `CLAUDE.md`, `docs/CLOUD.md`, `.claude/`, `.github/`, root config — are the main session's own: edit those yourself, do not delegate them.

A task that touches both owners becomes one brief per agent, run in sequence, with the side that defines the contract first: `api-dev` (the action) before `app-dev` (`cloudStorage.ts` and the screens that call it). Pass the first agent's report into the second brief. A feature or fix that needs a new screen or flow test goes to `test-dev` last, with the app agent's report as context; its unit tests stay with the code's owner.

### 2. Scope it to what the user asked

Brief exactly the items the user named. An item with an open decision is not briefed until the user answers it, per the root CLAUDE.md's "When to ask". Delegated scope creep is expensive to undo.

### 3. Write the brief

Keep it short and concrete, with paths rather than explanations of the code:

```
Goal: <one sentence: the outcome, not the steps>
Context: <what exists now, with paths; decisions the user already made; why>
Owning doc: <the docs/ page to update in the same change>
Do: <numbered items, each checkable>
Out of scope: <what not to touch; the other owner's code; the user's unrelated dirty files>
Verify: <commands to run; the expected result>
Report: <only what this task needs beyond the report core in CLAUDE.md; omit if nothing>
```

Name the user's explicit decisions in Context so the agent does not re-open them. Name any risky step and what to do instead, for example "if an api test fails, stop and report; do not edit api/".

### 4. Launch and wait

Launch with the Agent tool and the agent's `subagent_type`, one task at a time. Do not read the area's source or docs yourself while it runs. If the user narrows the scope mid-run, message the agent at once with what to drop and what to revert.

### 5. After the report

- Verify with commands only: `git status --short`, `git diff --stat`, and the suite when the report does not quote it.
- Check the report for deviations and decisions, and relay them to the user.
- Read any write the report lists outside the agent's ownership (the [`owners.py`](../../hooks/docs/OWNERS.md) hook asks it to list them) and keep it only if it is right.
- Route each follow-up the report names for the other owner as its own brief.
- If the agent handed back at a CHECKPOINT, brief the remainder to a **fresh** agent of the same type, with the handback as context. Never continue the same agent with SendMessage: that keeps its full context.
- Commit with the `git-commit` skill.
