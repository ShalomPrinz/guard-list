---
name: docs-alignment
argument-hint: app | api | all
disable-model-invocation: true
description: Align the docs, CLAUDE.md and code comments with the code — persist durable knowledge, drop plan/step history.
---

Align the documentation of the area named in `$ARGUMENTS`: `app` (the `docs/` pages `app-dev` owns, in
`.claude/ownership.json`), `api` (`docs/API.md`), or `all`. Each area is aligned by its subagent, never
inline; on `all`, `api-dev` runs first, since the app's docs link to `API.md`, then `app-dev`, then the
main session does the root `CLAUDE.md`, `docs/CLOUD.md` and the doc references in `.claude/`.

If `$ARGUMENTS` names none of these, list them and stop.

**Most important rule: be concise.** Documentation is short and clear — long is bad. Say the minimal
required, forget nothing important.

**Focus on ideas, not examples.** Docs describe behaviour and decisions. An example earns its place only
when it is minimal and rare.

**Plan-agnostic.** Docs and comments describe the **current state** and the durable WHY — never plans,
phased steps, fixed-bug logs or "how we got here" history.

**Documentation-only.** This skill changes markdown and comments. It never changes behaviour: no logic
edits, no renames, no dead-code removal. Note anything you find — a doc rule the code breaks is a bug to
report, not a doc to bend silently — and leave it.

---

## Step 1 — Write the docs

Base the docs on the code, not on the old docs. Move the durable, non-obvious knowledge into
`docs/*.md`, one doc per big concern, each holding the full logic worth persisting for that concern.
Never restate what the code plainly says.

- Size each doc by what its concern actually carries. A concern with a page of hard-won knowledge earns
  a doc; a concern with two sentences is a line in `CLAUDE.md`.
- **Around 150 lines is the ceiling** — Step 2 enforces it.
- Delete or rewrite freely, but never rename a doc or a heading another doc links to without fixing the link.
- Filenames are upper case and single-worded (`STORAGE.md`).
- **`README.md` is user-facing and out of scope.** Link to it instead of restating it.

## Step 2 — Compress

Every doc gets a reduction pass. Cut prose that restates the code, step-by-step walkthroughs, history,
an explanation that also appears in `CLAUDE.md` or another doc (a fact is explained once and linked from
elsewhere), examples past the single minimal one, and throat-clearing.

Never trade away: the WHY behind a non-obvious choice and the rejected alternative; gotchas, invariants
and verified constraints; what is deliberately _not_ done and the signal that would justify doing it.

A doc under ~30 lines after the cut is really a `CLAUDE.md` section: fold it in. One still over ~150 lines
is two concerns or still narrating — split it or cut again.

## Step 3 — Thin the code comments

Comments carry only what a reader of _this line_ would otherwise get wrong: one line, two at most. When a
comment's reasoning moves into a doc, leave a one-line pointer (`// … — see docs/STORAGE.md`). Directive
comments (`eslint-disable`, `@ts-expect-error`, `prettier-ignore`) stay exactly as they are, with their
same-line reason. Test comments are out of scope.

## Step 4 — Verify

Run `npx tsc --noEmit`, `npx vitest run` and `npx eslint` on the touched files. Nothing here should change
behaviour, so a failure means an edit went too far — fix it before reporting.

---

When done, tell the user (in your response, not in any file) a short summary of what changed, the
code-vs-doc mismatches found, and anything deliberately left out.
