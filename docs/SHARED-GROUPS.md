# Shared groups

One group that several phones hold and edit as equals: its members with their details, its lists and their hours. The other groups on each phone stay private. The server side is in [API](API.md#shared-groups).

## Items

A group is kept on the server as separate items, so two people's changes to different things never meet, and the later change of one item wins. `src/features/shared-group/logic/items.ts` turns a phone's copy into items and back.

| Key             | Value                                                                               |
| --------------- | ----------------------------------------------------------------------------------- |
| `group`         | `{ name, createdAt }`                                                               |
| `member:{id}`   | `{ name, place }`; says that the person exists                                      |
| `role:{id}`     | `{ role: 'commander', commanderRank? }`                                             |
| `away:{id}`     | `{ availability: 'home' }`                                                          |
| `birthday:{id}` | `{ day, month, year? }`                                                             |
| `habits:{id}`   | `{ habits }`                                                                        |
| `note:{id}`     | `{ note }`                                                                          |
| `list:{id}`     | `{ list, place }`, the whole `Schedule`: a change inside one list is one change     |
| `hours:{id}`    | `{ counted: false }` for a list whose hours a statistics reset cleared, else `true` |

- For the kinds about a member, no item and `{}` both mean the default: a warrior, at base, with nothing filled in.
- `place` keeps the order of the members, and of the lists on Home, the same on every phone; equal places go by id. A list's place is a time, so a phone can put it among the lists of its other groups.
- A deletion is final for its id. So creating again in the wizard, after the list was deleted, saves it under a new id.
- What arrives was written by another phone, maybe by another version of the app, so each value is checked, and a broken or unknown one is skipped.
- Not shared: changed birthday messages, station names, citations and where they were used, the theme.

## On the phone

The group and its lists stay in `groups` and `schedules`, so every screen works as for any group. Two keys are added, and neither is ever backed up:

- `share:phoneKey`: the phone's one secret, for every group it shares. It is saved before its first use, so a call whose answer was lost can be repeated.
- `share:groups`: a `GroupShare` (`src/shared/types.ts`) by the group's id.

## Edits

- **Every edit is made on the group as it is saved now**, with `updateGroup()` or `updateMember()`, never on a copy that a screen holds: writing a copy back would undo what someone else changed meanwhile. The details sheet saves only the fields edited in it.
- **Every edit marks the items it changed** in `pending`, before it is saved, and only marked items are sent. Something merely different in localStorage never is: an older version of the app open in another tab marks nothing, so it can't overwrite the group with what it holds.

## Sync

`shareSync.ts` runs one operation at a time. A sync sends the marked items and takes in what is new since the last revision.

- A mark is cleared when its item was answered and hasn't changed again since. A received item that is marked again here is left alone.
- **Nothing is removed here unless the answer says that it was deleted.** An empty, broken or missing answer changes nothing.
- **Everything is read again** when the app opens, once a day while it stays open, and after another tab wrote. That repairs whatever an older version did here. What the server has never heard of is then sent rather than dropped, which is also how joining over a copy works: the server's items win, and what only this phone has is added.
- The revision is saved last, and an answer that another tab has overtaken is thrown away and asked for again.
- Only "Not a member" from the server itself means that this phone is out (`out`); any other failure is no answer. A phone that is out keeps everything as a private copy.

`watchSharedGroups.ts` asks every 5 seconds while the app is visible, every 15 after two minutes with no touch and no news or with no answer, and sends a change 0.8 seconds after the last one, or at once when the app is hidden. It asks because an Edge Function can't hold a connection open for hours; a check that finds nothing costs one Redis command. A phone that shares no group, and has none left to [leave](#sharing-and-joining), sets none of this up.

## Hours

Hours follow from the lists: a received list is recorded, unless `hours:` says that it doesn't count. A statistics reset clears this group's hours for everyone who shares it, and a list saved again counts again. Hours cleared before the group was shared stay cleared, for all.

## Backup

A username opens everything in its backup, so what is shared by a link must not get in there.

- **A phone that joined by a link backs up nothing of the group**: not the group, nor its lists, nor their hours inside a person's statistics; also after it deleted the group. `backup.ts` and `getBackedUpStats()` hold this rule.
- The phone that shared goes on backing up the group and all its lists, the friend's changes included. The hours of received lists are not backed up, as that is a call per person; they come back with the lists.
- A backed-up shared group carries `shared: true` and no key, so a phone that restores it has a private copy and can tell that a link from someone in the group connects it again. That phone then goes on keeping the backup.

## Sharing and joining

What each screen shows is in [SCREENS](SCREENS.md#shared-groups).

- **The link** is `/join-group#<invite>`: what follows the `#` never reaches a server log, and `ErrorBoundary` drops it. It is for one person, so the join screen waits for a tap.
- The same link is given until someone new comes in, as a new one cancels it. The old one is forgotten before a new one is asked for: when that answer is lost, the server may have cancelled it already.
- **Deleting a shared group** goes through `leaveSharedGroup()`; `deleteGroup()` alone doesn't leave, and the next sync brings the group back. It is gone from the phone at once, with or without a connection, and the others keep it.
  - **Until the server was told**, its share is `left` with a `leaving`: what the waiting marks are sent from, as the group itself is gone. `finishLeaving()` sends them and then leaves, tried with every sync. "Not a member" ends it too.
  - Only what was changed before the delete is sent. What is done afterwards to its lists, which stay here, is this phone's alone.
  - Joining again by a link calls off a delete that still waits.
- **A copy from the backup** is connected by a new link from someone in the group. It can also be shared anew, for when nobody else ever joined; whoever is in the old one stays there until they open the new link.
- Nobody can remove someone else, as all are equal. The way out is to delete the group and share a new one.

### An installed app has its own storage

A tap on a link opens the browser. On an iPhone its storage is apart from the installed app's, and so is another browser's on Android.

- In a Safari tab the join screen says to copy the link and paste it in the app; the place to paste is there only in the installed app. The username screen says it in any phone's browser, before a username that lives in the app is moved to it by mistake.
- An app added from Safari gets the shared groups by [the same cookie](STORAGE.md#app-added-from-safari) as the username. Both then use one key, so deleting the group in one puts the other out.

## Changes to what is open

Screens read what is stored, so they follow it by themselves. What they hold apart from it needs care:

- **Gone:** `useWhenGone()` closes the screen, sheet or question about a list or a person that was deleted, with a short notice.
- **A list being made** keeps its people by name. `WizardsFollowGroup` takes whoever was removed out of the wizard and the name draw, and says so; someone renamed keeps their place.
- **Swaps:** once someone else changed the list, there is nothing to undo, as that would undo their change too.
- **A text being typed** stays, and wins when it is saved. A rename saves only what was really changed.
