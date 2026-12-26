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
| `deviceClaim`                                               | Registers a username to a device or moves it there once, [below](#device-claim)                                                                                                                                                             |
| `rawGet`, `rawSet`                                          | `device:{username}` directly: the startup heal, and tabs still running an older app                                                                                                                                                         |
| `guestSubmit`                                               | Writes `{target}:guestCitations:{uuid}` (text ≤ 500, author ≤ 120)                                                                                                                                                                          |
| `listGuestCitations`                                        | `kv.keys` + one `pipeline()` of GETs, newest first, sliced to `limit`                                                                                                                                                                       |
| `crossSet`                                                  | Writes another user's `share:groupInvitation`, `share:acceptNotification` or `share:rejectionNotification`. For an invitation: 404 if `device:{target}` is missing (exact `kv.get`), 422 if the target is in a group, 409 if one is pending |
| `crossRead`                                                 | A partner's citations and `share:deleteLog`, only when both `share:groupId` values match                                                                                                                                                    |
| `groupCreate`, `groupJoin`, `groupLeave`, `groupGetMembers` | Maintain `group:{groupId}:members` and `{username}:share:groupId` (server-only key)                                                                                                                                                         |
| `invitationCancel`                                          | Deletes the target's `share:groupInvitation` if the caller sent it; idempotent                                                                                                                                                              |
| `invitationDecline`                                         | Deletes the caller's own `share:groupInvitation`; idempotent                                                                                                                                                                                |
| `checkBackupSuspension`, `clearUserData`                    | Read `backupSuspendedUntil`; delete every key under the user's prefix                                                                                                                                                                       |
| `collection*` (5 actions)                                   | Shared citation collections, below                                                                                                                                                                                                          |

`crossSet`, `crossRead`, `groupCreate`, `groupJoin`, `invitationCancel` and `invitationDecline` serve only the old sharing groups and the app no longer calls them.

## Device claim

`deviceClaim {username, deviceId, move?}` is the username screen's one call; the server decides. It answers `{status}`:

- `registered`: the name was free, and is this device's now. It gets no move.
- `connected`: it is already this device's, or has just moved here.
- `movable`: another device has it and its one move is unused. Nothing changed; the same call with `move: true` moves it.
- `blocked`: another device has it and the move is used.

Every name that existed before this action has one move, so an owner who lost their device or its data gets back in. It is spent with `SET NX` at `deviceMove:{username}`, which holds the device that took it: of two devices racing one wins, and a move cut off before `device:{username}` was written finishes on the winner's next call. The key's capital letter keeps it out of every lowercased user namespace, so `clearUserData` can't give the move back.

## Shared citation collections

A collection is opened only by its link token, 43 base64url characters the server makes. Its keys are `col:{sha256(token)}:meta`, `:members` (hash username → joinedAt) and `:citations` (hash id → `{id, text, author, createdByUsername}`), so no collection key holds the token and a username alone opens nothing. The one stored token is a moved group's, at `group:{groupId}:collection` (`collectionMigrate`, below).

- `collectionCreate` answers `{token}` with the caller as the only member. `collectionJoin {token}` adds the caller (404 for an unknown token) and answers like a sync.
- `collectionSync {token, upserts?, deletes?}` is the one call a sync needs: members only (403), at most 500 changes (400). The server stamps `createdByUsername` with the caller and stores no other field; a change to someone else's citation is skipped and listed in `rejected`. Answer: `{citations, members, rejected}`, members in join order.
- `collectionLeave {token}` removes the caller; their citations stay. A collection with no members stays too, so its link still joins.
- `collectionMigrate {groupId}` moves a member of an old sharing group (same `share:groupId` check as `crossRead`) into that group's one collection: the token is claimed with `SET NX` at `group:{groupId}:collection`, so members arriving together share it. It copies nothing and deletes no old key.

## Redis rules

Upstash bills per Redis command, and the free quota is small.

- Never `kv.scan` or any cursor loop; `kv.keys(pattern)` is one command.
- Existence checks use exact `kv.get`, never `kv.keys` (which mishandles spaces and Hebrew).
- Batch reads of a runtime-built key list use `kv.pipeline()`, never `kv.mget(...array)`, whose spread is unreliable on the Edge runtime.
- Every `catch` logs with `console.error` before returning 500, so failures show in the Vercel logs instead of reaching the client as empty results.
