# Scheduling

Code: `src/features/schedule/logic/` (`scheduling.ts`, `generateSchedule.ts`, `continueRound.ts`), `src/features/short-list/logic/shortListGeneration.ts`, `src/shared/logic/formatting.ts`.

## Duration

Per station, `Step2_Time` sets a global mode and `Step4_Review`'s station timing modal can override each station:

- **End time** (`endingHour`): `raw = (end − start) / participants`, then rounded by the station's algorithm: `round-up-10` (default), `round-up-5` or `round-nearest`. Rounding can push the real end past the stated one; that is expected.
- **Fixed duration**: Step2's `fixed-duration` input is rounded too; Step4's `constantDuration` uses the minutes exactly as typed.

`recalculateStationWithMode()` applies a station's mode; `calcStationDurations()` handles uneven splits:

- `equal-duration`: every station uses the same per-person duration; smaller stations finish earlier.
- `equal-endtime`: each station divides the time by its own head count and rounds separately.

## Times and midnight

Participant _i_ starts at participant _i−1_'s start plus the duration. `crossesMidnight()` treats `end <= start` as crossing, and a participant's `date` advances by one day once their start passes 00:00. Sort anything by date and time together (`datetimeToSortKey`), never by the `HH:MM` string alone.

A start hour typed for one station (a new station in a continue round, or the review page's timing modal) takes its date from the round's start: an hour earlier than the round's start time is the next day (`typedStartDate`). The timing modal keeps the station's date while its hour is unchanged.

A new list's date is today on the device's clock, always from `localToday()`: `toISOString()` gives the UTC day, which in Israel is still yesterday until 02:00 (03:00 in summer). Date arithmetic on a `Date.UTC` value (`addDaysToDate`, `computeEndDate`) is the one correct use of `toISOString()` for a date.

## Continue round

`ContinueRoundScreen` builds a new wizard session from a saved schedule and enters at `Step1_Stations` (never later), with the stations of the previous round and `parentScheduleId` set.

- Start time: default `planned`, which is the latest actual end across the stations. When the stations end at different times, `actual` starts each station at its own last end.
- A station's end is its last shift's start plus its duration (`stationEnd`), so a shift that ends at or after 00:00 ends on the day after its `date`, and the new round takes that later date.
- A new station may get its own start time.
- Roster: rebuilt from the group's current base members. The order looks back over all the linked rounds (`linkedRounds`, along `parentScheduleId` until a deleted round). Warriors who guarded in none go first, shuffled; the rest are ordered by their earliest start in the newest round they guarded in, longest ago first, ties kept in that round's station order so reopening gives the same order (`buildContinueRoundQueue`). Assignment tries to move each warrior to a different station.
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
