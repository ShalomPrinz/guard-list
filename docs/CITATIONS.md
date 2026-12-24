# Citations

Code: `src/features/citations/` (`storage/citations.ts`, `citationShare.ts`, `citationAuthorLinks.ts`, `logic/citations.ts`, and the Citations, SharingCenter and GuestCitations screens).

## Citations

- A `Citation` stores its author pre-formatted. `formatAuthorName()` turns "יוסי ישראלי" into "י. ישראלי" and leaves a single word alone; CitationsScreen applies it on blur with a live preview, Step4 does when `autoFormatAuthor` is on, and an accepted guest submission is formatted on accept.
- Both citation forms (CitationsScreen's modal and Step4's manual quote) show the warrior select before the author. `fillAuthorFromWarrior()` fills an empty author with the chosen warrior's formatted name; a filled author follows a change of warrior and empties on "ללא שיוך", while one typed by hand stays. A saved author equal to its linked warrior's formatted name counts as filled (`autoAuthorOf()`). A warrior chosen in the modal is never replaced by the link stored for a typed author.
- `createdByUsername` is set on new citations; `undefined` means legacy and counts as the current user's. Only the owner (or a legacy citation) can edit or delete.
- `pickRandomCitation()` picks at random among citations whose `usedInListIds` is empty, otherwise among the least used. Creating a schedule adds its id to the chosen citation's `usedInListIds`.
- Statistics attribute a citation to a member through `citationAuthorLinks` (`author → memberId`, or a skip marker), falling back to matching the formatted author against member names.

## CitationsScreen

Always grouped in sections by creator: "הציטוטים שלי" first (key `ME_KEY = currentUsername ?? '__me__'`), then one per sharing-group member. Each section shows 3, "טען עוד ציטוטים" adds 10, after which a per-section sentinel keeps adding 10. Search filters each section by text or author, hides empty sections, shows "אין תוצאות לחיפוש זה." when nothing matches, and resets every section to 3. On mount, in a sharing group, it pulls each member's citations (`kvCrossReadGroupMember`, then `upsertCitation` / `deleteCitationSilent`) behind "מסנכרן ציטוטים...", re-reading local citations in `finally`. "מרכז השיתוף", beside the title, opens the sharing center.

A `CitationCard` shows the whole text. Tapping anywhere on it opens or selects the citation, except the author's row end, where `WarriorLinkSelect` links the author to a warrior; that select is the only way to link a citation someone else created.

## Sharing groups

Types `SharingGroup` and `GroupInvitation` live in `src/shared/types.ts`. All `share:*` localStorage state goes through `citationShare.ts`, which imports `cloudStorage` dynamically to avoid an import cycle.

- `sendGroupInvitation()` creates a KV group when there is none (rolling it back if the invite fails) and writes the invitation into the target's `share:groupInvitation` with `kvCrossSet`, which maps HTTP 404/422/409 to `target_not_found` / `target_in_group` / `already_pending`.
- `acceptGroupInvitation()` returns `'ok' | 'cancelled' | 'error'`; it first checks the KV invitation still exists and returns `cancelled` if not.
- `declineGroupInvitation()` clears the local invitation, deletes the KV one (`kvInvitationDecline`, so it can't come back on reload), then notifies the sender. Cancelling an outgoing invite awaits `kvInvitationCancel` before clearing it locally.
- `leaveGroup()` removes other members' citations locally, clears the group, and calls `kvGroupLeave`.
- `deleteCitation()` appends to `share:deleteLog` while in a group so members apply the delete; `deleteCitationSilent()` skips the log and is only for applying a remote log or dropping members' citations on leave; it still removes the citation from the user's own backup, so a restore can't bring it back. Every member pull (startup sync, CitationsScreen mount, joining) goes through `mergeMemberCitations()`, which also skips ids in the user's own `share:deleteLog`, because a member's KV copy of a citation outlives its owner's delete.
- `loadSharingCenterUpdates()` is the one place that syncs sharing state from KV into localStorage, run only on SharingCenterScreen mount: accept and reject notifications, the incoming invitation (and its cancellation), fresh member list, and auto-leaving a group left with one member, unless that member is waiting on their own pending invitation to it (callers then refresh). Any new sharing state the screen shows is fetched here.

## SharingCenterScreen

Notification banner, an incoming invitation (first, since it waits for an answer), the guest link card ("העתק קישור", "שתף בוואצאפ"), the guest inbox (badge, opens a modal), and group management. Guest citations are fetched with `kvListGuestCitationsLatest` only when the inbox opens. Buttons use `loadingAction` (the busy one shows `Button`'s `loading` spinner, the rest are disabled): `'accept' | 'decline' | 'sendInvite' | 'cancelInvite' | 'leave' | null`; accept, decline and cancel toast success, leave navigates to `/citations`.

## Guest submissions

`/guest/:username` is public. It posts `guestSubmit` straight to `/api/kv` and shows "הציטוט נשלח בהצלחה!", "יותר מדי שליחות — נסה שוב בעוד דקה" (429), "שגיאה בשליחה — נסה שוב", or "נדרש טקסט וכותב". Submissions live only in KV at `{username}:guestCitations:{id}`.
