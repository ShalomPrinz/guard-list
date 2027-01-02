# Storage

localStorage is the source of truth. Upstash Redis, reached only through `src/services/cloudStorage.ts` → `/api/kv`, which only other files in `src/services/` import (`backup`, `device`, `sharing`, `sharedGroup` and `birthdayPush` own every key and action name; storage modules, hooks and app files call those), is a silent backup and the channel for sharing citations and [groups](SHARED-GROUPS.md).

## Rules

- Components and logic never touch `localStorage` or KV directly; they use the typed helpers in each feature's `storage/` and in `src/services/`. The exceptions are the control flags `synced`, `noBackup` and `deviceKeyHealed`.
- Every write helper updates localStorage, calls `notifyStorageChange()` so screens re-read it ([ARCHITECTURE](ARCHITECTURE.md#data-layer)), then [queues](#backup-queue) the item for the backup, a deletion the same way. No screen waits for it or hears of a failure, except in the backup menu. The sharing calls a screen waits for throw `KvUnreachableError`, so it can say the server gave no answer.
- A group is edited with `updateGroup()` or `updateMember()`, on what is saved, never by saving back a copy ([why](SHARED-GROUPS.md#edits)).
- A group that came by a link is [never backed up](SHARED-GROUPS.md#backup).
- Fetch from KV only what the screen needs now, never data only a later action needs.
- Timestamps a user could tamper with (`backupSuspendedUntil`) live in KV and are re-read inside the guarded action, never trusted from React state.

## localStorage keys

`username`, `device_id`, `theme`, `groups`, `birthdayMessages` ([phone only](#birthday-messages)), `birthdayPush` (this phone's [notifications](ARCHITECTURE.md#birthday-notifications): whether on, the endpoint and the birthdays last sent; never backed up), `stations_config`, `schedules`, `citations`, `statistics`, `citationAuthorLinks`, `share:group` (an old group until it moves), `share:collection`, `share:collectionCitations`, `share:collectionDeletes` ([never backed up](CITATIONS.md#shared-collection)), `share:phoneKey`, `share:groups` ([shared groups](SHARED-GROUPS.md#on-the-phone), never backed up), `backupQueue` (the [changes](#backup-queue) the backup lacks), and the flags `synced`, `noBackup`, `deviceKeyHealed`, `statisticsResetPending`.

Wizard sessions, the short-list session and unite text are memory only.

## KV keys

User keys are `{username}:{namespace}:{id}`; `scopedKey()` adds the prefix, callers never do. Usernames are lowercased by the server.

| Key                                                     | Written by                          |
| ------------------------------------------------------- | ----------------------------------- |
| `groups:{id}`, `stationConfigs:{id}`                    | `groups.ts`, `stationsConfig.ts`    |
| `schedules:{groupId}:{id}`                              | `schedules.ts`                      |
| `citations:{id}`, `statistics:{name}`                   | `citations.ts`, `statistics.ts`     |
| `prefs:global`                                          | `theme.ts` (`{ theme }`)            |
| `errors:{timestamp}`                                    | `ErrorBoundary`                     |
| `prefs:noBackup`, `backupSuspendedUntil`                | the server, on backup removal       |
| `share:*`, `guestCitations:{id}`                        | see [CITATIONS](CITATIONS.md)       |
| `device:{username}`, `deviceMove:{username}` (unscoped) | [username screen](#username-screen) |

## Backup queue

`backupQueue` holds the KV keys that changed here and haven't reached the server, by username, each with when it last changed (`backupQueue.ts`). It holds no values: `backupSync.ts` sends an item as it is on the phone by then, and deletes it if it is gone. So many edits of one item are one write, an old change can't undo a newer one or bring back what was deleted, and a deletion made offline survives closing the app.

- **When:** `watchBackup()` sends at once on every change, and what is left at app start, on `online`, on coming back to the app, and every minute while it is open. A closed app sends nothing until it is opened again. Before the first send, and after any failure, it asks whether another device [removed](#backup-removal) the backup.
- **Together:** one call ([`batch`](API.md#actions)) takes all that is queued, up to 60 KB and 500 keys, as it costs the same one or two Redis commands however many items it holds. Saving a list of 20 people on 3 stations is two calls: the stations at the wizard's first step, then the list with everyone's hours. An item too large to share a call goes alone.
- **One call at a time:** every backup write, the menu's included, goes through `inTurn()`, so two writes of one item can't pass each other. An item that changed while it was sent stays queued.
- **Rate limit:** at most 40 calls a minute, as the server takes 60 from one address and the screens need some.
- **Failure:** at the first call without an answer the round ends and its items go to the end of the queue. The next call holds half as many, until one goes through, so an item that makes its call fail ends up alone and can't hold up the others.
- **Refused:** an item too large for the server (64 KB) leaves the queue until it changes again.
- **Restore:** a queued key is never restored from the backup, and a guest's citation that was answered here is not shown again, whether its deletion reached the server or not.
- A crash report (`errors:`) is sent once and not queued.

## Member details

A member's birthday, habits and note are `Member.details` inside its group, so the group's backup and restore carry them and removing the member removes them. Keeping them in the backup is a product decision, made knowing that the server [can't tell who calls with a username](API.md). They are absent when nothing is filled in, and a birthday may have no year. Lists, statistics and citations copy only a member's name, so the details never reach a list's text or shared citations; keep it so. Only a [shared group](SHARED-GROUPS.md) carries them, to the people in it, and the notifications send the server the day alone. The one exception is the [birthday message](SCREENS.md#birthdays), which mentions the habits and the age, never the note.

## Birthday messages

`birthdayMessages` holds, by member id, only the messages someone changed; any other is built from the details each time, so it follows them. It is saved on every tap and letter, because sending leaves for WhatsApp and the phone may close the page meanwhile, and it is never backed up, as a backup call per letter would pass the server's rate limit.

A line keeps the number of its ready wording, not its text, so a name, an age or a group renamed later still shows right. A saved message is for one birthday: a month after it the next year's starts from the ready one. A sentence about a habit that was removed goes, unless it was typed by hand, and removing the member or the group removes the message (`keepMessagesOf()` in `saveGroups()`).

## Statistics

`statistics` holds, per participant, one shift record per guard turn (each with its `scheduleId`), and totals always computed from those records. It mirrors the saved lists:

- **Save:** `recordScheduleShifts()` replaces that list's records on every save, so an edit moves the hours.
- **Rename:** `updateScheduleName()` renames the list in its records.
- **Delete:** `deleteSchedule()` removes the list's records. This is a product decision, not a bug, and covers old lists too: a list that no longer exists counts for nobody.
- **Reset:** clears everything recorded so far, on the device and in KV, including participants only KV holds. Lists stay, and one saved again afterwards counts again, once. `statisticsResetPending` is set until every `statistics:` key is deleted, so a reset made while the server is unreachable (or refuses a call) is finished with the [queue](#backup-queue), and no sync restores the old numbers meanwhile. What was recorded since the reset is then backed up again.

A participant left with no records disappears, along with their `statistics:{name}` backup key; otherwise a new device would restore the old numbers. Participants a save doesn't change are not written to KV.

## Username screen

A username belongs to one device id, and `UsernameGate` asks the server for it with [`deviceClaim`](API.md#device-claim). A name active on another device that can still move asks "זה שם המשתמש שלך?" first, so a taken name typed by chance moves nothing; one that can't is blocked. A name the server [refuses](API.md#reserved-names) shows "אי אפשר להשתמש בשם הזה. בחר שם משתמש אחר." under the field. No answer from the server is never read as a free name: the screen says there is no connection and stays.

For a name that already existed, or a device with data of its own, `restoreAtLogin()` then runs before the app opens (for 20 seconds at most, then behind it): the [startup sync](#startup-sync), even if a `synced` flag was left on the device. It [queues](#backup-queue) only the items the cloud lacks, so a backup fuller than the device is never overwritten.

### App added from Safari

An app added to an iPhone's Home Screen has storage of its own, apart from Safari's, but iOS (17.2 and later) [copies Safari's cookies into it](https://webkit.org/blog/14787/webkit-features-in-safari-17-2/) once, when it is added. `installHandoff.ts` uses that so both count as one device:

- Every start in a Safari tab with a username writes the cookie `installHandoff` (`{ username, deviceId }`, and on a phone in [shared groups](SHARED-GROUPS.md#an-installed-app-has-its-own-storage) also `phoneKey` and the groups' ids, as many as fit in a cookie). It is written again on entering a shared group. Safari drops it after 7 days without a visit.
- A new installed app with no username takes the device id from it, and `UsernameGate` claims the name by itself. The server knows the device, so it answers `connected`, the shared groups are taken and read whole by the first sync, the backup is restored and the cookie is deleted there. A name that has since moved to another phone is still blocked.
- The identity is in a cookie and never in an address, so no link copied or shared from Safari carries it. The server reads no cookie.
- `navigator.standalone`, which only Apple's browsers define, tells a tab (`false`) from an installed app (`true`); Android, and Chrome on a computer, neither write nor read the cookie. An app added to the Dock from Safari on a Mac works like the iPhone's.
- An app added with no cookie to copy can't get one later: the blocked screen there says to add it again from Safari.

From then on the two are separate copies over one backup. Each backs up item by item under the item's id, so neither removes the other's lists, but what one saves later reaches the other only through a sync from the backup menu, and an item both changed keeps the last save (a participant's statistics are one item).

## Startup sync

`syncFromCloud()` runs once per app load from `AuthenticatedApp`:

1. Asks whether the backup was [removed](#backup-removal). With no answer it stops there, so a phone with no connection waits for one call and not for each.
2. Re-registers the user's `device:` key if KV lacks it (`deviceKeyHealed` records that it ran).
3. Finishes a pending statistics [reset](#statistics).
4. Returns if `synced` is set. Otherwise, for each namespace it lists the KV keys, batch-reads the ones missing locally with `kvMGet` (never a per-key loop), and only adds them; it never overwrites local data. They are saved on the device alone, as the backup already holds them. Of the backed-up citations it restores only the user's own, since old backups also hold others'. A phone in no collection gets its old sharing group back, which then [moves](CITATIONS.md#shared-collection). It sets `synced` only if every part got an answer, so a sync that failed partway runs again next time; at startup a failure stays silent.

`pushLocalToCloud()` re-uploads everything local, in as few calls as [the queue](#backup-queue) would and with no automatic retry, and returns the keys of the items the server didn't take: those of a call that failed, and any too large. Given those keys, it sends only them. With no connection it fails them all after one call.

## Backup menu

The Header's backup menu offers sync, upload, removal and re-enabling. Each action reports success or failure in a large notice: a failure says so whenever any part didn't go through, never a success. The buttons turn back on when the action ends, and tapping the same one again is the manual retry; after a failed upload or re-enable it sends only the items that failed. What fails here is not queued, as the retry is the user's.

## Backup removal

The Header's backup menu can remove the backup. In one call the server deletes it, sets `prefs:noBackup` and holds it off for 24 hours, so no part of this can get lost; `removeAllBackup()` then empties the [queue](#backup-queue) and sets `localStorage.noBackup`, which stops `kvSet` and `kvList`. If the server didn't clear it, the menu reports a failure and nothing changes on the device. It leaves the [birthday notifications](ARCHITECTURE.md#birthday-notifications) on, with their names and dates on the server, and the question says so. Re-enabling re-reads the suspension from KV and refuses while it holds; once allowed, it clears `noBackup` on the server, only then on the phone, and uploads the device data with `pushLocalToCloud()`. With no connection it stays removed on both.
