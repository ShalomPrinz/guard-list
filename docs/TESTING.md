# Testing

Vitest + jsdom + Testing Library; config in `vite.config.ts`, setup in `src/test-setup.ts`.

## Layout

| Where                                 | Tests                                                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------------- |
| `src/logic/*.test.ts`                 | Unit tests, next to the logic                                                         |
| `src/storage/*.test.ts`, `src/hooks/` | Storage helpers and hooks                                                             |
| `api/kv.test.ts`                      | The Edge Function, with Redis mocked                                                  |
| `tests/wizard/`                       | One wizard step at a time                                                             |
| `tests/flows/`                        | Full flows driven through the screens (create, continue, short list, back navigation) |
| `tests/features/`                     | One screen or feature                                                                 |

Import from `src/` with the `@/` alias in tests, never deep relative paths.

## Setup and mocks

- Storage helpers take an optional `Storage`; tests pass `src/tests/localStorageMock.ts` (an in-memory `Storage`), never the real one. Every test starts clean.
- `src/test-setup.ts` mocks globally — never per file — `window.scrollTo`, `IntersectionObserver`, `matchMedia`, and `cloudStorage` (so no test hits the network).
- Mock `react-toastify` and assert on `toast.success` / `toast.error`; the `ToastContainer` isn't rendered in tests.
- Text inside the WhatsApp `<pre>` isn't a separate node: read `document.querySelector('pre')?.textContent`, and use `getByRole('heading', …)` for a title that also appears there. Query modals with `findByRole('dialog')`.
- API tests mock `kvMock.keys` (not `scan`) for `list` and `crossRead`, and `kvMock.get` for the `crossSet` device check.

## Rules

- A fix gets a test that fails without it.
- Coverage must stay ≥ 90% of lines in `src/logic/` and `src/storage/`; `vitest run --coverage` fails below it.
- Run `npx tsc --noEmit` (covers `tests/`) and `npx vitest run --coverage` before calling code done.

## CI

`.github/workflows/ci.yml` runs on pushes and PRs to `main`: job `test` runs `npm ci`, `tsc --noEmit` and `vitest run --coverage`, then notifies Vercel, which deploys only after it passes. Jobs `lint` (`npm run lint`) and `hooks` (the `.claude/hooks` tests) run beside it and don't gate the deploy.
