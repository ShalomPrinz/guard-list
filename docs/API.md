# KV API

`api/kv.ts` is one Vercel Edge Function at `POST /api/kv` in front of Upstash Redis (`UPSTASH_KV_GUARD_APP_KV_REST_API_URL`, `UPSTASH_KV_GUARD_APP_KV_REST_API_TOKEN`: the prefix Vercel gives the connected store). The client is `src/services/cloudStorage.ts`. Locally, `npm run dev:api` serves it on :3001 from `.env.local` and Vite proxies `/api/kv` there; `vercel.json` rewrites every other path to `index.html`.

## Request checks, in order

1. `POST` only (405), `application/json` only (415), body ≤ 64 KB (413), valid JSON (400).
2. `guestSubmit` is handled here, before the origin check, because guests arrive from shared links; it has its own limit of 20/min per IP. Any future public action follows the same pattern.
3. Origin must be in the set built from `ALLOWED_ORIGIN`, `https://$VERCEL_URL` and `https://$VERCEL_PROJECT_PRODUCTION_URL` (403); an empty set (local dev) allows all. Keep it a set — the stable alias and the deployment URL both serve the app.
4. 60 requests/min per IP (429).
5. `rawGet` / `rawSet` take only keys matching `^device:[^:*?[\]^]{1,128}$` (Hebrew and spaces allowed).
6. Every other action needs `body.username`, 2–64 chars with no `:` or glob chars, lowercased. Every key must start with `{username}:` (403). The username is client-declared: this blocks key injection, not impersonation.
7. Errors return a generic 500 without Upstash details.

## Actions

| Action                                                      | Does                                                                                                                                                                                                                                        |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get`, `set`, `del`                                         | One user-scoped key                                                                                                                                                                                                                         |
| `list`                                                      | `kv.keys(prefix*)` under the user's prefix                                                                                                                                                                                                  |
| `mget`                                                      | 1–100 user-scoped keys in one call                                                                                                                                                                                                          |
| `rawGet`, `rawSet`                                          | `device:{username}` registration                                                                                                                                                                                                            |
| `guestSubmit`                                               | Writes `{target}:guestCitations:{uuid}` (text ≤ 500, author ≤ 120)                                                                                                                                                                          |
| `listGuestCitations`                                        | `kv.keys` + one `pipeline()` of GETs, newest first, sliced to `limit`                                                                                                                                                                       |
| `crossSet`                                                  | Writes another user's `share:groupInvitation`, `share:acceptNotification` or `share:rejectionNotification`. For an invitation: 404 if `device:{target}` is missing (exact `kv.get`), 422 if the target is in a group, 409 if one is pending |
| `crossRead`                                                 | A partner's citations and `share:deleteLog`, only when both `share:groupId` values match                                                                                                                                                    |
| `groupCreate`, `groupJoin`, `groupLeave`, `groupGetMembers` | Maintain `group:{groupId}:members` and `{username}:share:groupId` (server-only key)                                                                                                                                                         |
| `invitationCancel`                                          | Deletes the target's `share:groupInvitation` if the caller sent it; idempotent                                                                                                                                                              |
| `invitationDecline`                                         | Deletes the caller's own `share:groupInvitation`; idempotent                                                                                                                                                                                |
| `checkBackupSuspension`, `clearUserData`                    | Read `backupSuspendedUntil`; delete every key under the user's prefix                                                                                                                                                                       |

## Redis rules

Upstash bills per Redis command, and the free quota is small.

- Never `kv.scan` or any cursor loop; `kv.keys(pattern)` is one command.
- Existence checks use exact `kv.get`, never `kv.keys` (which mishandles spaces and Hebrew).
- Batch reads of a runtime-built key list use `kv.pipeline()`, never `kv.mget(...array)`, whose spread is unreliable on the Edge runtime.
- Every `catch` logs with `console.error` before returning 500, so failures show in the Vercel logs instead of reaching the client as empty results.
