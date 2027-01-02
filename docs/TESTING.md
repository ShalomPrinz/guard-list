# Testing

Vitest + jsdom + Testing Library; config in `vite.config.ts`, setup in `src/test-setup.ts`.

## Layout

| Where                       | Tests                                                                                                |
| --------------------------- | ---------------------------------------------------------------------------------------------------- |
| `src/**/*.test.ts`          | Unit tests of logic, storage, services and hooks, next to the code                                   |
| `api/kv.test.ts`            | The Edge Function, with Redis mocked                                                                 |
| `api/birthday-push.test.ts` | The daily birthday run on the fake Redis; it decrypts and verifies what a phone would get            |
| `tests/features/<feature>/` | Screen and flow tests of one feature, mirroring `src/features/` (the wizard lives under `schedule/`) |
| `tests/app/`                | The app shell: home screen, header, layout, gates and error screens                                  |
| `tests/services/`           | Services seen through the screens (cloud backup modal and suspension)                                |
| `e2e/`                      | Playwright: every feature end to end in a browser (below)                                            |

Import from `src/` with the `@/` alias in tests, never deep relative paths.

## Setup and mocks

- `src/test-setup.ts` stubs a fresh `src/shared/testing/localStorageMock.ts` (an in-memory `Storage`) as `localStorage` before every test, so every test starts clean with no per-file setup. A test that needs a separate handle passes its own `createLocalStorageMock()` to the storage helpers, which take an optional `Storage`.
- `src/test-setup.ts` mocks globally — never per file — `window.scrollTo`, `scrollIntoView`, `IntersectionObserver`, `matchMedia`, and `cloudStorage` (so no test hits the network).
- Mock `react-toastify` and assert on `toast.success` / `toast.error`; the `ToastContainer` isn't rendered in tests.
- Text inside the WhatsApp `<pre>` isn't a separate node: read `document.querySelector('pre')?.textContent`, and use `getByRole('heading', …)` for a title that also appears there. Query modals with `findByRole('dialog')`.
- API tests mock `kvMock.keys` (not `scan`) for `list` and `crossRead`, and `kvMock.get` for the `crossSet` device check.

## Rules

- A fix gets a test that fails without it.
- Coverage must stay ≥ 90% of lines across every `logic/` and `storage/` folder and `src/services/`; `vitest run --coverage` fails below it.
- Run `npx tsc --noEmit` (covers `tests/`) and `npx vitest run --coverage` before calling code done.

## E2E

`npm run e2e` runs `e2e/*.spec.ts` in mobile Chromium (`playwright.config.ts`) against the Vite dev server and the real `api/kv.ts` handler, served by `e2e/server/kv-server.ts` on :3001 with `@upstash/redis` and `@upstash/ratelimit` swapped for in-memory fakes. The handler's checks and actions run for real; only Redis is fake. The fake limiter refuses an `X-Forwarded-For` starting with `throttled`. The [limits counted in memory](API.md#rate-limits) are real, so the server gives each call an address of its own.

- Specs import `test` and `expect` from `e2e/fixtures.ts`. The `user` fixture signs in a fresh username with the clock fixed at `NOW`, so specs share one fake store and run in parallel. `kv` reads and seeds raw Redis keys; `seed()` writes localStorage for state a spec isn't about. Area helpers live in `e2e/helpers/`.
- Query by role, placeholder or Hebrew text, never CSS. Assert what the user sees, and the KV key where the feature is a backup.
- A headless browser has no on-screen keyboard: `e2e/keyboard.spec.ts` shrinks the page, or only a faked `visualViewport`, by a keyboard's height. Its `fields` table holds every control that opens the keyboard, so a new one gets a row there, and a line in `openedByTap` when a tap opens it. It can't show what a phone's browser scrolls by itself.
- `e2e/install.spec.ts` opens the full Chromium in its own profile, as the headless shell and a private window never check whether an app can be installed.
- `e2e/offline.spec.ts` builds the app and serves it from a stand-in for the live site (`e2e/helpers/release.ts`), which can lose the signal, hang or move to another release. The dev server of the other specs is never kept on the phone.
- `e2e/birthday-push.spec.ts` delivers a push to the real worker through DevTools. A headless browser can't subscribe to a push service, tell its permission or show a notification, so the spec fakes those three.
- A known bug is a spec of the correct behaviour marked `test.fail(true, '<the bug>')`; CI prints why each one failed, so a spec failing for the wrong reason shows. Fixing the bug turns it red: drop the mark then.
- After a dnd-kit drop, wait out its click suppression before the next click (`helpers/wizard.ts` `drag`).

## CI

`.github/workflows/ci.yml` runs on pushes and PRs to `main`: job `test` runs `npm ci`, `tsc --noEmit` and `vitest run --coverage`, then notifies Vercel, which deploys only after it passes. Jobs `lint` (`npm run lint`), `hooks` (the `.claude/hooks` tests) and `e2e` (Playwright, with the report as an artifact) run beside it and don't gate the deploy.
