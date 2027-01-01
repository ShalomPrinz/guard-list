# Citations

Code: `src/features/citations/` (`storage/citations.ts`, `citationAuthorLinks.ts`, `collection.ts`, `collectionSync.ts` and, for the old groups, `citationShare.ts`; `logic/citations.ts`, `collection.ts` and `sharing.ts`; and the Citations, JoinCollection and GuestCitations screens).

## Citations

- A `Citation` stores its author pre-formatted. `formatAuthorName()` turns "יוסי ישראלי" into "י. ישראלי" and leaves a single word alone; CitationsScreen applies it on blur with a live preview, Step4 does when `autoFormatAuthor` is on, and an accepted guest submission is formatted on accept.
- Both citation forms (CitationsScreen's modal and Step4's manual quote) show the warrior select before the author. `fillAuthorFromWarrior()` fills an empty author with the chosen warrior's formatted name; a filled author follows a change of warrior and empties on "ללא שיוך", while one typed by hand stays. A saved author equal to its linked warrior's formatted name counts as filled (`autoAuthorOf()`). A warrior chosen in the modal is never replaced by the link stored for a typed author.
- `createdByUsername` is set on new citations; `undefined` means legacy and counts as the current user's. Only the owner (or a legacy citation) can edit or delete.
- `pickRandomCitation()` picks at random among citations whose `usedInListIds` is empty, otherwise among the least used. Creating a schedule adds its id to the chosen citation's `usedInListIds`.
- Statistics attribute a citation to a member through `citationAuthorLinks` (`author → memberId`, or a skip marker), falling back to matching the formatted author against member names.

## CitationsScreen

Two tabs: "שלי" holds the user's own citations, "משותף" everyone's in the [shared collection](#shared-collection), the user's included. Step 4 opens it to pick a quote (`selectionMode`), from either tab, with no adding, sharing or guest inbox. `location.state.tab` opens a tab: joining, and the old `/sharing-center` address, land on "משותף".

- `CitationList` groups by creator: the others first, then "הציטוטים שלי", which has a tab of its own. Each section shows 3, "טען עוד ציטוטים" adds 10, after which a per-section sentinel keeps adding 10. Search filters each section by text or author, hides empty sections, shows "אין תוצאות לחיפוש זה." when nothing matches, and resets every section to 3.
- "משותף" shows what the phone has at once and syncs behind it. `SharedCollectionStatus`, above its list, says how many are in and "מתעדכן...", or that the server gives no answer (with "נסה שוב", which stays and shows it is trying), or that the user is no longer listed (rejoin or leave). An empty collection is called empty only after a first answer.
- With no collection, "משותף" explains sharing and its main button starts one. Copies an old group left behind still show there.
- An own citation too long to share says so on its card and is left out of "משותף".
- "שיתוף", beside the title, opens `ShareSheet`: the join link ("העתק", "שלח בוואצאפ" with a line of text), the guest form's link, the members, and "עזוב את האוסף". An action the server doesn't answer changes nothing and shows an error toast.
- What guests sent waits above the tabs ([Guest submissions](#guest-submissions)).

A `CitationCard` shows the whole text. Tapping anywhere on it opens or selects the citation, except the author's row end, where `WarriorLinkSelect` links the author to a warrior; that select is the only way to link a citation someone else created.

## Shared collection

One server collection ([API](API.md#shared-citation-collections)) that a link opens; whoever opens it is in. `logic/collection.ts` decides, `storage/collection.ts` saves, `storage/collectionSync.ts` talks to the server, and `useSharedCollection()` serves the screens. `useCollectionAutoSync()`, mounted once past the username gate, syncs at start, on entering a collection and on each own change; CitationsScreen syncs once more when it opens.

- `citations` holds the user's own list. The server's last answer is kept beside it in `share:collectionCitations` with this phone's `usedInListIds`, which are never sent; `getAllCitations()` / `useAllCitations()` join the two, each citation once. A citation with no creator is the user's own.
- `syncCollection()` sends what differs from the server's last answer plus the deletes in `share:collectionDeletes`, in batches under the server's limits (500 changes, 64 KB), and replaces the shared copies with each answer. A failed call changes nothing, so the same changes go out at the next sync. A citation the server would refuse (`isShareable()`: text over 2000 characters, author over 120) stays on the phone.
- An answer never removes an own citation: one missing on the server is sent again, one missing here comes back. An own edit made on another phone is taken unless it was edited here too. Only `deleteCitation()` deletes one from the collection.
- A sync ends `synced`, `unreachable` (no answer, a rate limit included) or `notMember` (403); the last removes nothing, and joining by the same token brings the user back.
- Operations run one at a time and change the phone only once the server answered. `joinCollection()` answers `otherCollection` until called with `switchOver`, and then opens the new collection before leaving the old one. `leaveCollection()` first sends waiting changes, then removes the others' citations. The user's own stay on the phone and in the collection, and the last one out leaves a collection its link still opens.
- An old sharing group (`share:group`, found again through `share:groupId` in the cloud by a phone that lost its data) moves to its one collection at the first sync, join or create. Others' copies it left in `citations` stay until their creator has moved too. A copy with no creator that two members hold belongs, on the server, to whoever moved first; the other keeps theirs in their own list. Leaving also leaves the old group, or a restore would bring it back.
- The token is in the link's fragment (`/join#…`), which never reaches a server log, and out of the cloud backup, which anyone declaring the username can read. A new phone joins by the link again. `ErrorBoundary` reports the page's address without its fragment.

## JoinCollectionScreen

`/join#<token>` joins by itself, then replaces the link in the history with the "משותף" tab. Someone with no username gets the username screen first, which says what they were invited to; the address keeps the token meanwhile, so a reload tries again. A broken link, one that opens nothing, and a server with no answer (with "נסה שוב") each say so; someone in another collection is asked before switching.

## Guest submissions

`/guest/:username` is public. It posts `guestSubmit` straight to `/api/kv` and shows "הציטוט נשלח בהצלחה!", "יותר מדי שליחות — נסה שוב בעוד דקה" (429), "שגיאה בשליחה — נסה שוב", "אין כרגע חיבור לשרת — נסה שוב" (no answer in 10 seconds), or "נדרש טקסט וכותב". Submissions live only in KV at `{username}:guestCitations:{id}`.

`useGuestInbox` reads the latest 20 when CitationsScreen opens. `GuestInboxRow` shows above the tabs only when there are any, and opens `GuestInboxModal` to accept (with an optional warrior) or reject one by one, or accept all; an accepted one becomes the user's own citation. The modal closes with the last one, and the inbox is read again for more. A submission answered on this phone never shows again, also while its deletion [waits](STORAGE.md#backup-queue) for a connection. When the server gives no answer the page says so rather than looking empty.
