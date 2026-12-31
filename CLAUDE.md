# CLAUDE.md

Top-level guidance for Claude Code in this repo. Topic docs live in [`docs/`](docs/).

## What this project is

A mobile-first Hebrew (RTL) web app for building guard-duty rotations. The output is a WhatsApp-ready text of the schedule; there is no live dashboard. React 18 + TypeScript + Vite SPA, Tailwind (dark mode by `class`), React Router 6, `@dnd-kit` for drag and drop, `react-toastify` for notifications.

localStorage is the source of truth. The server code is two Vercel Functions: [`api/kv.ts`](api/kv.ts), which proxies a silent Upstash Redis backup and the sharing actions, and [`api/birthday-push.ts`](api/birthday-push.ts), which sends the birthday notifications every morning. Deployed on Vercel (project `guard-list-vercel`) after CI passes on `main`.

## Docs

| Doc                                      | Covers                                                             |
| ---------------------------------------- | ------------------------------------------------------------------ |
| [ARCHITECTURE](docs/ARCHITECTURE.md)     | Layers, routes, contexts, shared components, UI rules              |
| [SCHEDULING](docs/SCHEDULING.md)         | Duration, rounding, midnight, continue round, short list, WhatsApp |
| [SCREENS](docs/SCREENS.md)               | What each screen does                                              |
| [DESIGN](docs/DESIGN.md)                 | Color tokens, type, icons and the `shared/ui` components           |
| [STORAGE](docs/STORAGE.md)               | localStorage keys, KV backup, startup sync, backup removal         |
| [SHARED-GROUPS](docs/SHARED-GROUPS.md)   | A group shared by several phones: items, sync, hours, backup       |
| [CITATIONS](docs/CITATIONS.md)           | Citations, sharing groups, guest submissions                       |
| [API](docs/API.md)                       | The `/api/kv` actions, the daily birthday run, security and Redis  |
| [TESTING](docs/TESTING.md)               | Test layout, mocks, coverage, CI                                   |
| [CLOUD](docs/CLOUD.md)                   | Overrides for cloud sessions, pushing included                     |
| [.claude/hooks](.claude/hooks/CLAUDE.md) | The format, lint, typecheck and git hooks                          |

## Commands

| Purpose                     | Command                                                         |
| --------------------------- | --------------------------------------------------------------- |
| Dev server (+ local KV API) | `npm run dev` and `npm run dev:api` (reads `.env.local`, :3001) |
| Type check                  | `npx tsc --noEmit`                                              |
| Tests with coverage         | `npx vitest run --coverage`                                     |
| One test file               | `npx vitest run tests/<folder>/<file>.test.tsx`                 |
| E2E (Playwright)            | `npm run e2e` (once: `npx playwright install chromium`)         |
| Lint / format               | `npm run lint` / `npm run format`                               |
| Hook tests                  | `npm run test:hooks`                                            |
| Production build            | `npm run build`                                                 |

## Rules

- Every UI string is Hebrew, hardcoded in the component (no i18n). Code, comments and docs are English.
- A guard post is "עמדה/עמדות" in the UI, never "תחנה/תחנות". The app name "רשימת שמירה" appears only in the Header, `index.html` and the web app manifest.
- Code is grouped by feature under `src/features/`, beside `src/app/`, `src/shared/` and `src/services/` ([ARCHITECTURE](docs/ARCHITECTURE.md)). Decisions live in a `logic/` folder as pure functions with no React imports; persistence goes through `storage/` helpers, and screens read it through feature hooks over `src/shared/store/`; screens render and wire, with sub-components in `components/` and stateful wiring in `hooks/`. Persisted types live only in `src/shared/types.ts`.
- KV is a backup: every KV call goes through `src/services/cloudStorage.ts`, never blocks a screen or overwrites localStorage, and fails silently except where a sharing screen says the server is unreachable or the backup menu reports a failed action. Details in [STORAGE](docs/STORAGE.md).
- Times render as `HH:MM` via `formatTime()` and dates as `DD/MM/YYYY` via `formatDate()`, never a locale method. A native date input shows its date in the phone's own format, with no second copy beside it.
- Never use `any`; never leave an unused variable (`tsc` fails the Vercel build).

## Subagents

Three dev subagents in `.claude/agents/` own the code, by the paths in `.claude/ownership.json`:

- `app-dev`: `src/`, its unit tests next to the code, the static shell, and the app docs.
- `test-dev`: the screen and flow suites in `tests/`, the Playwright suite in `e2e/`, the shared test setup, and [TESTING](docs/TESTING.md).
- `api-dev`: `api/` (its test included), `scripts/`, `vercel.json`, and [API](docs/API.md).

Route work through them with a brief written by the [`delegate`](.claude/skills/delegate/SKILL.md) skill; small single-file edits the main session may do itself. A subagent reports in 300 words or fewer: files changed, docs updated, test and lint results, decisions, follow-ups for the other owner, anything open. Subagents never commit; the main session reviews the diff itself and commits per [`git-commit`](.claude/skills/git-commit/SKILL.md). There is no reviewer subagent.

## When to ask

- **A plain task** (any request not structured like a Markdown file): before starting, ask about every product or architecture decision it involves — what the user sees, the data shape, a KV contract — with 2-3 options and their tradeoffs, and wait for the answers.
- **A detailed task** (a prompt file or a written plan with sections) is already planned: implement it, asking only the open questions it carries.

Code-level choices with a clear best practice are yours: decide, and name the choice in one line of the final report. "What do you recommend" is a question, not approval: answer it, then wait.

## Documentation and code style

- A comment says what the code does and the non-obvious why; one line by default, two at most. Skip comments that restate the code.
- Docs describe the current state and the durable why, never plans, steps or history. When behaviour changes, edit the line to read as if it always worked that way.
- Docs stay lean: one fact in one place, linked from elsewhere. Doc links in a `CLAUDE.md` never carry an `@` prefix, which would inline the file into every session.

## Workflow

- Ground yourself in the code before a non-trivial change; whether to ask first is in [When to ask](#when-to-ask).
- Send no status updates mid-task. Report once, at the end.
- Commit as you go, one commit per concern, per the `git-commit` skill. Only the main session commits; never `stash`/`checkout`/`reset`/merge/rebase.
- Verify empirically: run the test, start the dev server, quote the output. A green hook means the code parses and typechecks, never that it works.
- When a workaround fails twice, stop and research the root cause instead of trying a third variant.
- A bug fix gets a test that fails without it.
- Prefer the simplest version that fully meets the requirement. After implementing, list the complexity you left out and what signal would justify it.

## Cloud sessions

In a cloud session (`CLAUDE_CODE_REMOTE=true`), [`docs/CLOUD.md`](docs/CLOUD.md) overrides the matching rules here, pushing included.

## Linting

ESLint catches bugs, not style: undefined/unused names (a load-bearing unused name takes a `_` prefix) and the React hooks rules. Prettier owns style (`api/` keeps semicolons and double quotes; the rest has neither); never hand-format. The end-of-turn hooks format, lint and typecheck changed files ([`.claude/hooks/CLAUDE.md`](.claude/hooks/CLAUDE.md)). The whole repo is lint-clean and CI's `lint` job keeps it so; a disable needs its reason on the same line.
