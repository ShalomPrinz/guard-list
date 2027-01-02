# Server

Two Vercel Functions in front of one Upstash Redis: `api/kv.ts`, which the app calls, and `api/birthday-push.ts`, the [daily run](#birthday-notifications) nobody can call.

`api/kv.ts` is an Edge Function at `POST /api/kv` in front of Upstash Redis (`UPSTASH_KV_GUARD_APP_KV_REST_API_URL`, `UPSTASH_KV_GUARD_APP_KV_REST_API_TOKEN`: the prefix Vercel gives the connected store). The client is `src/services/cloudStorage.ts`. Locally, `npm run dev:api` serves it on :3001 from `.env.local` and Vite proxies `/api/kv` there; `vercel.json` rewrites every other path to `index.html`.

## Request checks, in order

1. `POST` only (405), `application/json` only (415), body ≤ 64 KB (413), valid JSON (400).
2. `guestSubmit` is handled here, before the origin check, because guests arrive from shared links; it has its own limit of 20/min per IP. Any future public action follows the same pattern.
3. Origin must be in the set built from `ALLOWED_ORIGIN`, `https://$VERCEL_URL` and `https://$VERCEL_PROJECT_PRODUCTION_URL` (403); an empty set (local dev) allows all. Keep it a set — the stable alias and the deployment URL both serve the app.
4. 60 requests/min per IP (429), [counted](#rate-limits) in Redis for the calls that take a username and in memory for the rest. The `sharedGroup*` actions branch off before it with limits of their own.
5. The [`birthdayPush*`](#birthday-notifications) actions take no username. `rawGet` / `rawSet` take only keys matching `^device:[^:*?[\]^]{1,128}$` (Hebrew and spaces allowed).
6. Every other action needs `body.username`, 2–64 chars with no `:` or glob chars (`\` is one), lowercased, and not a [reserved name](#reserved-names) (400). Every key must start with `{username}:` (403). The username is client-declared: this blocks key injection, not impersonation.
7. Errors return a generic 500 without Upstash details.

## Actions

| Action                                                      | Does                                                                                                                                                                                                                                                                   |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get`, `set`, `del`                                         | One user-scoped key; phones running an older app back up with these                                                                                                                                                                                                    |
| `list`                                                      | `kv.keys(prefix*)` under the user's prefix                                                                                                                                                                                                                             |
| `mget`                                                      | 1–100 user-scoped keys in one call                                                                                                                                                                                                                                     |
| `deviceClaim`                                               | Registers a username to a device or moves it there once, [below](#device-claim)                                                                                                                                                                                        |
| `batch {set?, del?}`                                        | The app's backup writes: stores an object of keys and values with one `MSET` and deletes an array of keys with one `DEL`, 1 to 500 keys together. One key outside the user's own refuses it all (403). The two are not atomic, but sending the batch again is harmless |
| `rawGet`, `rawSet`                                          | `device:{username}` directly: the startup heal, and tabs still running an older app                                                                                                                                                                                    |
| `guestSubmit`                                               | Writes `{target}:guestCitations:{uuid}` (text ≤ 500, author ≤ 120)                                                                                                                                                                                                     |
| `listGuestCitations`                                        | `kv.keys` + one `pipeline()` of GETs, newest first, sliced to `limit`                                                                                                                                                                                                  |
| `crossSet`                                                  | Writes another user's `share:groupInvitation`, `share:acceptNotification` or `share:rejectionNotification`. For an invitation: 404 if `device:{target}` is missing (exact `kv.get`), 422 if the target is in a group, 409 if one is pending                            |
| `crossRead`                                                 | A partner's citations and `share:deleteLog`, only when both `share:groupId` values match                                                                                                                                                                               |
| `groupCreate`, `groupJoin`, `groupLeave`, `groupGetMembers` | Maintain `group:{groupId}:members` and `{username}:share:groupId` (server-only key)                                                                                                                                                                                    |
| `invitationCancel`                                          | Deletes the target's `share:groupInvitation` if the caller sent it; idempotent                                                                                                                                                                                         |
| `invitationDecline`                                         | Deletes the caller's own `share:groupInvitation`; idempotent                                                                                                                                                                                                           |
| `checkBackupSuspension`, `clearUserData`                    | Read `backupSuspendedUntil`; delete every key under the user's prefix, then set `prefs:noBackup` and 24 hours of `backupSuspendedUntil`                                                                                                                                |
| `collection*` (5 actions)                                   | Shared citation collections, below                                                                                                                                                                                                                                     |
| `birthdayPush*` (3 actions)                                 | A phone's birthday notifications, below                                                                                                                                                                                                                                |
| `sharedGroup*` (5 actions)                                  | A group several phones edit, below                                                                                                                                                                                                                                     |

`crossSet`, `crossRead`, `groupCreate`, `groupJoin`, `invitationCancel` and `invitationDecline` serve only the old sharing groups and the app no longer calls them.

## Rate limits

The Redis limiter takes about 4 commands a call, often more than the call itself, so only what must hold across every instance of the function uses it: `guestSubmit`, which is open to anyone, and the calls that take or look up a username (`deviceClaim`, `rawGet`, `rawSet`). The rest are counted in the instance's memory, per IP and clock minute, for no command at all. That limit is looser, as each instance counts alone and starts again when it restarts; phones on one network share it.

| Calls                                        | Limit a minute per IP | Counted in |
| -------------------------------------------- | --------------------- | ---------- |
| `guestSubmit`                                | 20                    | Redis      |
| `deviceClaim`, `rawGet`, `rawSet`            | 60 together           | Redis      |
| `sharedGroupSync` without changes            | 120                   | memory     |
| Every other `sharedGroup*` call              | 60 together           | memory     |
| Everything else, the backup's calls included | 60 together           | memory     |

## Reserved names

A user's keys start with their username, so nobody can be called what the server's own keys start with, such as `col` or `device`: removing that user's backup would delete everyone's data under it. `RESERVED_USERNAMES` in `api/kv.ts` holds the names, refused in any letter case and wherever an action takes a username, a target's included. A test in `api/kv.test.ts` reads the sources in `api/` for keys and fails on one whose first part isn't reserved, so a new kind of key adds its name there.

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

## Shared groups

One group that several phones edit as equals. A phone gets in by an invite, once, and stays in by its own key; the username is only the name the others see, so typing someone's name opens nothing. `shareId`, `key` and `invite` are 43 base64url characters: the phone makes the first two and saves them before it calls, so a retry after a lost answer finds its place; the server makes the invites. Only the hashes of keys and invites are stored.

| Action                                                | Answers                                                                                                                                                                                                                                                                                                                                                                            |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sharedGroupCreate {username, shareId, key, groupId}` | `{ok}`, also when this phone already created it; 409 if another did. `groupId` is the app's own id for the group                                                                                                                                                                                                                                                                   |
| `sharedGroupInvite {shareId, key}`                    | `{invite}`. Cancels the previous invite if nobody used it                                                                                                                                                                                                                                                                                                                          |
| `sharedGroupJoin {username, key, invite}`             | `{status}`: `joined` or `alreadyIn` (this phone is in; the invite isn't used up), both with `shareId`, `groupId` and the whole group; `used` (by another username), `cancelled`, or `notFound` (no such invite, or the group is gone)                                                                                                                                              |
| `sharedGroupSync {shareId, key, since?, changes?}`    | `{rev, full, items, people?}`. `items` are `{key, value}` or `{key, deleted: true}`: what changed after `since`, the caller's own changes included, or everything (`full: true`) with no `since` or one the server is behind. `people` are the usernames in join order, there when it is full or they changed. Send `rev` as the next `since`. 403: this phone is not in the group |
| `sharedGroupLeave {shareId, key}`                     | `{ok}`. Only this phone goes out; the last one out deletes the group                                                                                                                                                                                                                                                                                                               |

A malformed field answers 400, a limit 429, a failure 500; none of them changes anything.

- **An invite belongs to the first username that uses it** and keeps working for that one, even after a newer invite: a second tap, a lost answer and a new phone all get back in. Two people racing for one are settled by `SET NX`.
- **Items:** a change is `{key, value, age?}` or `{key, deleted: true, age?}`, at most 200 a call, each key once. A key is `group`, which can't be deleted, or a kind and an id (`member:{id}`); the server never looks inside a value, which must be an object. Two people's changes to different items never meet.
- **The later edit of one item wins.** `age` is how many ms ago it was edited, so a phone that was offline can't undo a newer edit and phones' clocks don't matter. A refused change comes back in `items` with what the server has.
- **A deletion is final.** It is a mark that is only ever added, so no edit brings the item back, whatever its time; a new item needs a new id.
- **Keys:** `sharedGroup:{shareId}:head` (hash: the revision, the open invite, a field per phone), `:items` (hash), `:log` (list of the changed keys; its length is the revision, so `since` is a position in it), and `sharedGroupInvite:{hash}` with its `:usedBy`. A change writes the first three in one `MULTI`, so a reader never sees a revision without its items. The capital letter keeps them all out of every lowercased user namespace.
- **Cost, in Redis commands:** opening the app 2 for each group, the whole of it; a question that finds nothing new 1, and 3 with news; a change 8, `MULTI` and `EXEC` included, and 1 more when it brings news. So phones [ask only at certain moments](SHARED-GROUPS.md#sync), never on a timer.

## Birthday notifications

A phone that wants them registers its push subscription together with every birthday it holds, so the daily run reads nothing else: some phones have no backup, and a [shared group](SHARED-GROUPS.md#backup) is in none. A phone is known by its subscription's `endpoint`, a secret address its browser got from the push service. Nobody else knows it, so a username opens, changes or removes nothing here.

| Action                                       | Does                                                                                                                                                                                                                                        |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `birthdayPushKey {}`                         | Answers `{publicKey}`, the `applicationServerKey` to subscribe with                                                                                                                                                                         |
| `birthdayPushSave {subscription, birthdays}` | Registers the phone, or replaces all it sent before. `subscription` is the browser's `PushSubscription.toJSON()`; `birthdays` are up to 300 `{groupId, memberId, name, day, month}`, names cut to 60 characters. Any other field is dropped |
| `birthdayPushRemove {endpoint}`              | Deletes the phone's subscription and birthdays; idempotent                                                                                                                                                                                  |

A malformed field answers 400 and changes nothing.

- **The endpoint** must be https on a browser's own push service (`isPushEndpoint()`), or the server could be made to call any address.
- **The key pair** is made on the first ask, claimed with `SET NX` and kept in Redis, so it needs no setup. Every subscription is tied to it: losing it ends them all.
- **The run:** `vercel.json` schedules `api/birthday-push.ts` at 08:00 and 09:00 Israel time, summer time included, and Vercel's Hobby plan starts each within 15 minutes of its hour. Vercel never repeats a failed run, so the second one is the retry; it sends only what the first didn't. The schedule's trigger leaves the function without a URL, so only Vercel's scheduler reaches it. It runs on Node, which `web-push` (the encryption and the signature) needs.
- **One notification a day per phone.** The phone is marked as notified before the send, with `HSETNX`. A push service's refusal takes the mark off, for the second run; no answer doesn't, as the notification may have arrived. A 404 or 410 means the subscription ended, and deletes the phone.
- **The notification** is JSON, `{title, body, url}`, its text written here so that a phone running an older service worker still shows today's wording. For one person `url` is their ready message, for several it is home, which lists them. It is dropped by the push service when the day ends. Someone in two of the phone's groups, by name, counts once, and 29 February is kept on the 28th in a common year, as on [the screens](SCREENS.md#birthdays).
- **Keys:** `birthdayPush:phones` (hash: the endpoint's SHA-256 → subscription and birthdays), `birthdayPush:keyPair`, and `birthdayPush:sent:{date}` (hash of the marks, holding only those hashes, gone after two days).
- **Cost:** one Redis command on a run with no birthday; otherwise 3, one per phone notified, and up to 2 when some are refused or gone.

## Redis rules

Upstash bills per Redis command, and the free quota is small. A command with many keys (`MSET`, `DEL`) is one; each command in a pipeline counts, and `MULTI` and `EXEC` do too.

- Never `kv.scan` or any cursor loop; `kv.keys(pattern)` is one command.
- Existence checks use exact `kv.get`, never `kv.keys` (which mishandles spaces and Hebrew).
- Several writes of one request go in one `MSET` or `HSET`, never a `SET` each.
- Batch reads of a runtime-built key list use `kv.pipeline()`, never `kv.mget(...array)`, whose spread is unreliable on the Edge runtime.
- Every `catch` logs with `console.error` before returning 500, so failures show in the Vercel logs instead of reaching the client as empty results.
