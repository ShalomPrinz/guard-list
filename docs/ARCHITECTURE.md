# Architecture

## Layout

Code is grouped by feature. A feature folder holds its `screens/`, `components/`, `hooks/`, `logic/` and `storage/`, each only where it has some, with unit tests next to the code and its screen and flow tests in the matching `tests/` folder ([TESTING](TESTING.md)). A screen renders and wires: its sub-components go in `components/` (one per file), related state and handlers in a `use…` hook in `hooks/`, and decisions in `logic/`, so no screen file grows past a few hundred lines.

| Path                                     | Holds                                                                                                                                                                                                    |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/`                               | `App` (router), `Layout`, `Header`, `UsernameGate`, `ErrorBoundary`, and the Home, Error and Fallback screens                                                                                            |
| `src/features/groups/`                   | Group edit, member details, birthdays and their message, commanders, the create-group modal, member parsing                                                                                              |
| `src/features/schedule/`                 | The four wizard steps and `WizardContext`, result, continue round, unite; scheduling logic                                                                                                               |
| `src/features/short-list/`               | The name draw and the short list made from it, `ShortListWizardContext`                                                                                                                                  |
| `src/features/shared-group/`             | Sharing a group and keeping it the same on several phones ([SHARED-GROUPS](SHARED-GROUPS.md))                                                                                                            |
| `src/features/birthday-push/`            | The switch of the [birthday notifications](#birthday-notifications) and keeping the server's list current                                                                                                |
| `src/features/statistics/`, `citations/` | Those screens, with their logic and storage (citations includes sharing and the guest page)                                                                                                              |
| `src/shared/`                            | `types.ts` (every persisted type), `store/` (the data layer), `ui/` primitives (check here before writing one), `hooks/`, `logic/` (formatting, WhatsApp links), `testing/`                              |
| `src/services/`                          | The KV client (`cloudStorage.ts`) and the domain services over it (`backup`, with its `backupQueue` and `backupSync`, `device`, `sharing`, `sharedGroup`, `birthdayPush`), startup sync, username, theme |
| `api/kv.ts`                              | The Edge Function ([API](API.md))                                                                                                                                                                        |
| `api/birthday-push.ts`                   | The scheduled function that sends [birthday notifications](API.md#birthday-notifications)                                                                                                                |
| `scripts/`                               | `local-api.ts`, which serves `api/kv.ts` on :3001 for the Vite proxy                                                                                                                                     |

`logic/` holds pure functions with no React. `storage/` holds typed localStorage helpers, which take an optional `storage` argument for tests.

## Data layer

Screens read persisted data through feature hooks (`useGroups`, `useGroup`, `useSchedules`, `useSchedule`, `useStationsConfig`, `useStatistics`, `useCitations`, `useAllCitations`, `useCollection`, `useCitationAuthorLinks`, `useSharedCollection`, `useLocalGroup`), never by calling a `storage/` getter in render or copying one into state. Each hook is `useStoredValue(key, parse)` from `src/shared/store/`, built on `useSyncExternalStore`: the key's raw string is the snapshot, so the value re-parses only when it changes. Every `storage/` write calls `notifyStorageChange()`, so a write anywhere, the startup sync included, re-renders every screen showing that key; no screen refreshes by hand.

Only `src/services/` imports the KV client; `storage/` modules, hooks and app files call its domain services (`backupGroup`, `syncSharedCollection`, ...), which own the key names.

Getters are still fine for a read at the moment of an action (a click, a random pick). An edit of a group changes what is saved at that moment, never a copy the screen loaded: someone who [shares it](SHARED-GROUPS.md#edits) may have changed it. Only text being typed is held apart, until its field is left. Both wizard contexts are in memory only. `useBodyScrollLock` keeps a module-level ref count, so nested modals unlock correctly.

## Routing

`main.tsx` wraps `App` in the global `ErrorBoundary` (logs, fires a KV error report, renders `ErrorScreen`, which leaves via `window.location.href = '/'`). `App` owns `BrowserRouter` with two top routes: `/guest/:username` → `GuestCitationsScreen` (public, no gate) and `*` → `AuthenticatedApp`. `BrowserRouter` must stay above both.

`AuthenticatedApp` runs [`UsernameGate`](STORAGE.md#username-screen), `syncFromCloud`, the [collection sync](CITATIONS.md#shared-collection) and the [shared groups' sync](SHARED-GROUPS.md#sync), renders the single `ToastContainer` (top-right, RTL, colored), then `WizardProvider` › `ShortListWizardProvider` › `Layout` routes:

| Route                                                             | Screen                                               |
| ----------------------------------------------------------------- | ---------------------------------------------------- |
| `/`                                                               | HomeScreen                                           |
| `/group/:groupId/edit`, `/group/:groupId/commanders`              | GroupEdit, CommandersSelect                          |
| `/group/:groupId/birthdays`                                       | BirthdaysScreen                                      |
| `/group/:groupId/message/:memberId`                               | BirthdayMessageScreen                                |
| `/join-group`                                                     | JoinGroupScreen                                      |
| `/schedule/new/step1` … `step4`                                   | Step1_Stations … Step4_Review                        |
| `/schedule/:scheduleId/result`                                    | ResultScreen                                         |
| `/schedule/:scheduleId/swap`                                      | SwapScreen                                           |
| `/schedule/:scheduleId/continue`                                  | ContinueRoundScreen                                  |
| `/schedule/:scheduleId/unite-picker`, `…/unite/:targetScheduleId` | UniteListPicker, Unite                               |
| `/statistics`, `/statistics/:participantName`                     | Statistics, ParticipantHistory                       |
| `/citations`, `/join`                                             | Citations, JoinCollection                            |
| `/sharing-center`                                                 | redirect to `/citations`, on its shared tab          |
| `/short-list/step1/:groupId`, `/short-list/step2`                 | NameDrawScreen, ShortListStep2                       |
| `/fallback`                                                       | FallbackScreen (wizard guard target only, not a 404) |
| `*`                                                               | redirect to `/`                                      |

`ResultScreen` serves both wizards.

## Installing

The browser installs the site as an app from `public/manifest.webmanifest`: it opens at `/` with no browser bars (`display: standalone`), under its own icon. Browsers install it from their menu, and it opens [with no connection](#offline) either way.

- `id` is what a phone knows an installed app by, so it never changes.
- Icons are the black figure of `app-icon.png` on white: `guard-192`/`guard-512` with rounded corners and a thin grey edge, so they show on a white page, `guard-maskable-512` full-bleed with the figure inside the central 80% that Android may crop to, `apple-touch-icon` full-bleed for iPhone. A changed picture gets a new file name in the manifest: Chrome compares the `icons` field, not the files, to offer installed apps the update. An iPhone keeps the icon it was added with.
- The manifest's colors are white. Android paints its opening screen and the strip behind the phone's own bottom bar with them until the page shows.
- `theme-color` paints the status bar in the header's color: `index.html` sets it before the first paint and `showTheme()` on a toggle.
- On Android the installed app shares Chrome's storage. On iPhone it has its own, which starts empty; the username [comes over from Safari](STORAGE.md#app-added-from-safari).

## Offline

The app opens on any address with no connection, and everything it does on the phone alone works; what needs the server says at once that there is no connection. What changed meanwhile reaches the backup [later](STORAGE.md#backup-queue). The one service worker, `public/push-worker.js`, keeps the last release that loaded whole. `AuthenticatedApp` registers it from the first start on, so a guest's page brings no app to a stranger's phone, and never in development.

- **A release is its page.** The build writes the list of its files (scripts, styles, fonts, icons) into `index.html` (`listAppFiles` in `vite.config.ts`), so one answer of the server names a release and all of its files together. Pages that differ are different releases.
- **A start asks the server first.** The release it has opens, downloaded before it opens, so a page never starts with some of its files missing. With no answer in 3 seconds, or the files not here 8 seconds later, the kept release opens; the download goes on, and the next start opens it.
- **The page is saved last**, after every file of its release, so a download cut off leaves the release before it whole. The next one goes on from the files that are here.
- **An open page is never touched or reloaded**, and the files of the release before the kept one stay, for a page that still runs it. Older ones are deleted.
- **A missing file is no file:** Vercel answers any unknown path with the page (`vercel.json`), so a file that comes as HTML fails the download.
- **`/api` is never answered from the phone**, nor is anything that isn't a file of the release.
- **The server always wins.** An answer that is no release of this kind (a redirect, a page with no list) goes to the browser as if there were no worker, so a rollback to any release works.
- **The worker's address never changes**, name included: every phone looks there for its next version on every start, and a [push subscription](#birthday-notifications) belongs to the one worker of the site. A bad worker is replaced by the next release, as installing one waits for no other page and never fails for a download; if the files it kept are bad too, a new `CACHE` name drops them.

## Birthday notifications

A phone that switches them on gets one notification on the morning of its birthdays, also with the app closed. The server's side, the text included, is in [API](API.md#birthday-notifications); the switch is in [SCREENS](SCREENS.md#birthdays).

- **The switch belongs to the phone**, not to the username or the backup: changing the username or removing the backup leaves it on. It covers every group on the phone, shared ones included. The [worker](#offline) is there with the switch off too, so only a push subscription means that it is on.
- **`pushSync.ts` runs one operation at a time.** `watchBirthdays` asks it for a sync when the app opens or comes back, when the connection returns, and 2 seconds after a change in the groups. A sync sends the birthdays only when they differ from the last ones sent, or a week has passed: the server drops a phone whose subscription ended, and nothing else tells the app.
- **Only the name and the day are sent**, never the year, the habits or the note.
- **A lost answer:** `birthdayPush` is saved as off, with the subscription's endpoint, before the phone is first sent. So a phone that the server may hold while the switch shows off is always removed later.
- **Off:** the subscription ends on the phone at once, with or without a connection, and the server is told now or at a later sync. A permission taken away in the phone's settings counts as switching off.
- **The permission is asked for inside the tap**, as browsers refuse otherwise.
- **A tap on the notification** opens the ready message, or home for several people. The worker focuses an open window and sends it the path (`OpenTappedBirthday`), as `navigate()` would reload the page and lose a list being made. When something unsaved may be lost (`mayLoseWork()`), the app asks first. A guest's page is never taken over.
- On some iPhones a tap only brings the app forward, without telling the worker ([WebKit 268797](https://bugs.webkit.org/show_bug.cgi?id=268797)). Home's birthday row is the way to the message then.
- `notification-badge.png` is the white figure on nothing that Android puts in its status bar, where a filled picture would show as a square.

## Wizard state

- Every field a user types in a wizard step lives in the session context, so Back never loses it, and every step reads its initial values from there.
- A step that keeps a local copy of session data and lets the user change it (reorder, rename) writes it back before every navigation, Back included.
- Guarded steps (`Step2_Time`, `Step3_Order`, `Step4_Review`, `ShortListStep2`) with no session call `navigate('/fallback')` inside a `useEffect` and return `null`; never `navigate()` during render.
- `WizardsFollowGroup`, beside the routes, keeps both sessions in step with a [shared group](SHARED-GROUPS.md#changes-to-what-is-open) while a list is being made.
- Clicking the Header logo clears both wizard sessions and goes home.

## UI rules

- Tailwind only; inline `style` only for a value Tailwind can't express. Colors come from the semantic tokens in [DESIGN](DESIGN.md), which flip with dark mode by themselves; a raw palette class (`gray-*`, `blue-*`) still on a screen not yet redesigned needs its `dark:` pair. Dark mode is the `dark` class on `<html>`: it follows the system until the Header toggle saves a choice under `theme`.
- Build UI from the `src/shared/ui` components ([DESIGN](DESIGN.md)) before writing classes by hand. RTL layout throughout; interactive elements at least 44px tall.
- Every screen calls `window.scrollTo({ top: 0, behavior: 'instant' })` on mount.
- Every page renders in `Screen`; every modal is a `Modal` (backdrop `fixed inset-0 z-50`, panel `role="dialog"`, owns the scroll lock) in one of three sizes ([how tall](DESIGN.md#how-tall)), or `ConfirmDialog` (built on it, takes `onCancel`) for yes/no. Ask before adding any other modal pattern. `UsernameGate`'s full-screen loader is not a modal.
- A focused field stays in view above the on-screen keyboard by itself ([DESIGN](DESIGN.md#fields-and-the-keyboard)); a screen never scrolls to one.
- Every tap changes something on screen. An async button whose answer can come at once, or be the same as before, goes through `visiblyBusy()` (`src/shared/logic/busy.ts`), which keeps it busy for at least 0.6s.
- Async buttons show `Spinner`; with several async buttons on one screen, track `loadingAction: 'a' | 'b' | null`, not a shared boolean.
- Results of async actions go to `toast.success` / `toast.error`; inline error text is only for synchronous form validation. Never a hand-made floating toast.
- Time input is always the shared `TimePicker` (native on mobile, HH:MM spinners on desktop, HH on the left).
- Drag and drop (`Step3_Order`, wired in `useOrderBoard`): `@dnd-kit` with Touch and Pointer sensors at exactly `{ delay: 300, tolerance: 5 }`, `measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}`, `SortableContext` with `verticalListSortingStrategy`. Handles are the shared `DragHandle`, the only element with `touch-none`. Step3's "לא משובצים" drop zone is always mounted, dashed when empty.
