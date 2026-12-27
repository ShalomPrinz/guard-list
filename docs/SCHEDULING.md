# Scheduling

Code: `src/features/schedule/logic/` (`scheduling.ts`, `generateSchedule.ts`, `guardPool.ts`, `roundLimit.ts`, `exactEnd.ts`, `continueRound.ts`), `src/features/short-list/logic/shortListGeneration.ts`, `src/shared/logic/formatting.ts`.

## Duration

Per station, `Step2_Time` sets a global mode and `Step4_Review`'s station timing modal can override each station:

- **End time** (`endingHour`): `raw = (end − start) / participants`, then rounded by the station's algorithm: `round-up-10` (default), `round-up-5` or `round-nearest`. Rounding can push the real end past the stated one, unless the round has an [exact end](#round-limit).
- **Fixed duration**: Step2's `fixed-duration` input is rounded too; Step4's `constantDuration` uses the minutes exactly as typed.

`recalculateStationWithMode()` applies a station's mode; `calcStationDurations()` handles uneven splits:

- `equal-duration`: every station uses the same per-person duration; smaller stations finish earlier.
- `equal-endtime`: each station divides the time by its own head count and rounds separately.

## Who guards

Everyone at base guards but the commanders left out in Step 2 (`guardPool`). Each rank at base has a switch there: a platoon commander ("מפקד מחלקה") starts out, a sergeant ("סמל") starts in. The only one of a rank at base goes by name; with several, the switch names the rank and, while on, opens to a switch for each. Turning a rank on starts with all of them on. Turning them all off one by one leaves the rank open, so another can be picked. A commander saved without a rank counts as a sergeant, so nobody leaves a list until they are marked.

Every count, the round limit and Step 3's board are worked out from those who guard. A commander left out waits at base in "לא משובצים", where "הגרלה מחדש" never takes them but a drag by hand does. Leaving out everyone at base is an error in Step 2.

The schedule keeps the choice: the ranks left out (`commandersOut`) and, over them, each commander chosen by name (`commanderGuards`, by member id, so a new name keeps it). A named choice is only theirs: another commander of the rank who is back from home follows the rank. "חזרה לעריכה" reopens it, and "המשך סבב" starts from it: commanders left out have not guarded, so letting them back in unasked would put them first in the next round.

The short list deals out everyone at base, commanders included.

## Round limit

Everyone [who guards](#who-guards) takes a shift, and rounding may run the list past its end time, unless Step 2's switch, closed by default, limits the round (`planGuards`). It opens to an exact end or a number of warriors:

- **End time, exact end**: the shift comes from everyone who guards, as without the limit, and only those who fit before the hour guard.
- **Fixed duration, exact end** (`stopTime`): each station gets the warriors it needs from its own start until the hour.
- **End time and a number of warriors**: that number splits the time, and the list ends exactly at the hour.
- **Fixed duration and a number of warriors**: split across the stations as everyone would be, and the end follows.

An exact end (`exactEnd.ts`) means the first such hour after the round's first start, at every station, so there is no uneven split to choose; with an end time, a station that is open longer gets more warriors. Only the last shift differs from the others, and never by much: what is left before the hour is a shift of its own from a third of a shift up, and otherwise goes to the last warrior. The shift is in the chosen rounding, and in 5 minutes or 1 only when the number of warriors can't fit it. Changing a station's warriors by hand in Step 3 or 4 splits an end time again, so it stays exact; fixed shifts stay whole, so the list ends earlier or later. A station's own end time in the timing modal is exact too.

Too few people for the limit is a note, not an error: they all guard whole shifts, shared out evenly up to what each station needs. A limit that leaves a station with nobody is refused.

Whoever the limit leaves out waits at base in "לא משובצים". In a new round "הגרלה מחדש" draws among them too, but not those taken out by hand; in a continued round it only reorders the ones placed, since the queue decides who guards. When the counts per station or the commanders who guard change in Step 2, Step 3 draws a new board; otherwise the board stays as the user left it. The schedule keeps the limit (`roundLimit`), and with an exact end all of Step 2's times (`timeConfig`), so "חזרה לעריכה" reopens both with the same shifts. A saved limit by hour without those times ended after its hour, so it reopens as plain fixed shifts rather than cut short.

## Times and midnight

Participant _i_ starts at participant _i−1_'s start plus the duration. `crossesMidnight()` treats `end <= start` as crossing, and a participant's `date` advances by one day once their start passes 00:00. Sort anything by date and time together (`datetimeToSortKey`), never by the `HH:MM` string alone.

A start hour typed for one station (a new station in a continue round, or the review page's timing modal) takes its date from the round's start: an hour earlier than the round's start time is the next day (`typedStartDate`). The timing modal keeps the station's date while its hour is unchanged.

A new list's date is today on the device's clock, always from `localToday()`: `toISOString()` gives the UTC day, which in Israel is still yesterday until 02:00 (03:00 in summer). Date arithmetic on a `Date.UTC` value (`addDaysToDate`, `computeEndDate`) is the one correct use of `toISOString()` for a date.

## Continue round

`ContinueRoundScreen` builds a new wizard session from a saved schedule and enters at `Step1_Stations` (never later), with the stations of the previous round and `parentScheduleId` set.

- Start time: default `planned`, which is the latest actual end across the stations. When the stations end at different times, `actual` starts each station at its own last end.
- A station's end is its last shift's start plus its duration (`stationEnd`), so a shift that ends at or after 00:00 ends on the day after its `date`, and the new round takes that later date.
- A new station may get its own start time.
- Roster: rebuilt from the group's current base members, without [the commander ranks](#who-guards) the previous round left out. The order looks back over all the linked rounds (`linkedRounds`, along `parentScheduleId` until a deleted round), because a round may be partial. Warriors who guarded in none go first, shuffled; the rest are ordered by their earliest start in the newest round they guarded in, longest ago first, ties kept in that round's station order so reopening gives the same order (`buildContinueRoundQueue`). Assignment tries to move each warrior to a different station.
- "חזרה לעריכה" on a continued round continues the same parent, so a new board there follows the same order.

## Short list

`HomeScreen`'s "רשימה קצרה" opens `/short-list/step1/:groupId` (the first group), then `ShortListStep2` collects start time, minutes per warrior (default 60) and warriors **per station**. `generateShortListSchedule()` shuffles the base members, deals them round-robin across stations, and returns `null` when there aren't enough. The session is never persisted; the schedule is saved with `createdFromShortList: true` so Back from `ResultScreen` can rebuild the session. Creating again after Back overwrites the same list: the session's `createdScheduleId` names it, and the new list keeps its id, name and date. Home's button, or picking another group in Step 1, starts a new list.

## WhatsApp text

`formatScheduleForWhatsApp()`:

```
🔒 <name>

📍 <station>
14:00 Name
15:30 Name

"<quote>" (<author>)
```

The quote line comes last and only when set. A schedule's `customWhatsAppText` replaces the generated text in `ResultScreen` until the user restores it. `UniteScreen` merges two schedules per station by date and time (`uniteSchedules`), uses the earlier one's name and quote, and keeps its edited text in component state only. Standby text is built in `StandbyScreen` and adds a "מפקד: <name>" line when a commander is picked.

## Determinism

Schedule timing is deterministic. Shuffles (`shuffleArray`, the short list, warriors who haven't guarded yet in a continue round) are random by design.
