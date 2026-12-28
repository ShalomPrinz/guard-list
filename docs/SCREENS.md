# Screens

What each screen does. Routes are in [ARCHITECTURE](ARCHITECTURE.md#routing); algorithms in [SCHEDULING](SCHEDULING.md).

## Groups

- **HomeScreen:** welcome state with no groups. Otherwise the primary "צור לוח שמירה" button, one row of equal shortcuts ("הגרלת שמות", "כיתת כוננות", "סטטיסטיקות", "ציטוטים"; two rows under 380px), then `List`/`ListRow`s: "לוח השמירה האחרון" (the newest schedule alone), the groups, and "לוחות שמירה קודמים", last because it grows while scrolling. The row opens it, its trash `IconButton` ("מחיקה") asks first, then the row [visibly leaves](DESIGN.md#motion). A schedule row shows when it was created, with "היום" or "אתמול" in place of the date. Schedules are newest first: 5 shown (the latest included), "טען רשימות ישנות" adds 10, then an `IntersectionObserver` sentinel keeps adding 10.
- **Header:** sticky, translucent; the logo goes home, or to the top when already there, then the greeting, the backup menu (cloud icon, "גיבוי ענן"), where the tapped button itself shows a spinner and what it is doing ("שומר לענן...") for at least 0.6s and then a large success or failure notice (a failure tells which button retries it), and the theme toggle (sun/moon).
- **CreateGroupModal:** asks only for a name, creates an empty group and the caller opens its edit screen.
- **GroupEditScreen:** the group name, then adding members above the list so it never needs a scroll: single add plus a bulk-add textarea (`parseNames()`, comma or newline, duplicates and existing names dropped case-insensitively, new members `base` + `warrior`). A line under the box says what was added or was already there; an existing name stays in the box to be fixed, and the box keeps the focus for the next name. Below, "מפקדים" then "לוחמים" sections with an `AvailabilityToggle` per member and a pencil beside each name (tap to rename), and a commander's rank; an empty group shows a note instead. Autosaves on every change. "בחר מפקדים", on the commanders' heading, opens CommandersSelectScreen.
- **CommandersSelectScreen:** one checkbox list, commanders first as of opening, so a ticked row never moves. A ticked row opens to its rank, "מפקד מחלקה" or "סמל" (the default). Saves on every change; "סיום" only goes back.

## Wizard

Every step opens with a `StepHeader` ("שלב X מתוך 4") and ends with a `BottomBar`: "חזרה" (arrow pointing right) and the wider "הבא" (arrow pointing left), or the create button on the last step. A validation error shows in the bar, above the buttons. "חזרה" saves what the step holds into the session first (Step 2's times, Step 3's board, Step 4's name and quote), so going forward again shows it unchanged.

- **Step1_Stations:** station count, then the names in one card, one row each.
- **Step2_Time:** each time sits beside its date; end time or fixed duration (what was typed in one mode is kept while the other is active), one card with [a switch per commander rank at base, opening to one per name](SCHEDULING.md#who-guards) and the switch "סיום מדויק או מספר לוחמים", which opens to [an exact end or a number of warriors](SCHEDULING.md#round-limit) with a line saying what it comes to (a fixed duration's end hour is typed there, and what was typed is kept while it is closed), uneven-split mode, and `Step2Preview`: the shift length, the last shift's when it differs, and when it ends at each station, with the rounding select that shapes them. Next shows an error, marks and focuses the field, and stays when a field is missing or a duration is ≤ 0.
- **Step3_Order:** drag participants between stations. Under each station's name, side by side: "ערבב סדר" and "תזמון" (`aria-label="הגדרות תזמון עמדה {name}"`), which opens [the station's own timing](SCHEDULING.md#duration): end-time mode (start, end, rounding) or constant-duration mode (start, minutes). Each row shows the hour its place starts, from the same `buildReviewStations` the list is created with. "הביתה" sends a warrior to "לא משובצים" as home and ✕ takes them out as they are. "הגרלה מחדש" re-draws everyone across the stations, and [among those a limit left out](SCHEDULING.md#round-limit) but not a commander rank Step 2 left out; "ערבב סדר" shuffles inside one station; both [move the rows](DESIGN.md#motion) to their new places.
- **Step4_Review:** "שם וציטוט": the list's name (default "רשימת שמירה") and the citation ("ציטוט אקראי" / "בחר מהאוסף" / "ציטוט ידני"): manual (default; `autoFormatAuthor` and `saveToCollection` both default on), random or from the collection. It never repeats Step 3's guards, so everything about them, timing included, is set there. Back and opening the collection both save the step's edits to the session first, so nothing typed is lost on return. Create is blocked, with the error inline, when nobody is placed or every member of the round's group is home. Otherwise it saves the schedule (re-saving overwrites by id), marks the citation used, brings the [statistics](STORAGE.md#statistics) in line with it, and opens the result with a [glow](DESIGN.md#motion).

## Name draw

- **NameDrawScreen:** the group, the post ("עמדה / אחריות"), "מספר לוחמים" (typed, or a minus and a plus; asking for more than there are draws them all and says so) and the names, there from the start, with "הגרלה מחדש" beside them ([how they are drawn](SCHEDULING.md#name-draw-and-short-list)). The bar holds two equal choices: "שלח בוואצאפ" sends the post and the names as they are, "רשימת שמירה" goes on to their hours. When everyone is home it says so and both are disabled. "חזרה" goes home and drops the draw.
- **ShortListStep2:** the drawn names, the start time and minutes per warrior, with when the list ends. "חזרה" returns to the draw with everything kept. "צור רשימה" is blocked when every member of the group is home.

## Results

- **ResultScreen:** the round name (tap to rename), date and "חזרה לעריכה", then, in a wizard list with someone at base left out, the link "להחליף מישהו? · יש 2 לא משובצים", which opens Step 3, then the WhatsApp text in one `<pre>` (never a second rendering of the same data) in the shared `WhatsAppPreview`: a pencil `IconButton` ("ערוך טקסט") for an inline edit saved as `customWhatsAppText`, with "חזור לטקסט המקורי" to drop it. Below it, side by side, "המשך סבב" and "איחוד רשימות" (shortcut to the parent for a continued round, otherwise the newest-first searchable picker, which gives each list's date and first hour). "חזרה לעריכה" returns to Step4 or ShortListStep2; it and the link ask first whether to keep or delete a custom text, then open the wizard, rebuilding the session from the schedule unless the active one already belongs to it (its `createdScheduleId`), so a leftover session never opens, or overwrites, another list. The `ShareBar` at the bottom holds "העתק" and "שלח בוואצאפ" (on Android a long press [chooses the app](DESIGN.md#choosing-the-whatsapp-app)).
- **ContinueRoundScreen:** new round name and when the round starts; a planned/actual start choice, with each station's own time, only when stations end at different times; "התחל סבב" in the bottom bar opens Step 1.
- **UniteScreen:** the merged text of two schedules, never saved, same `WhatsAppPreview` and `ShareBar` with the edit in local state.
- **StandbyScreen:** the title and note folded into one "כותרת והערה" row that shows them as they will be sent and opens to edit them, one commander at most, cleared by tapping the picked one again (they stay at base), any number of warriors with a count of the chosen, WhatsApp text in the shared `WhatsAppPreview` and `ShareBar` (disabled until someone is picked); nothing is saved.
- **StatisticsScreen:** tabs "זמני שמירה" and "ציטוטים" in a `SegmentedControl`. A guard-time row draws a bar relative to the longest time, and a tap anywhere on it (its "היסטוריה" button covers the row) opens ParticipantHistoryScreen; the reset is a quiet text button under the table, there only when there is data.

## Citations

- **CitationsScreen** and **JoinCollectionScreen**: see [CITATIONS](CITATIONS.md).
- **GuestCitationsScreen:** public form at `/guest/:username`, no Layout; the send button sits at the bottom of the screen.

## Self-contained screens

`FallbackScreen` and `ErrorScreen` are `fixed inset-0`, with no Layout or Header, and send the user home on any tap.
