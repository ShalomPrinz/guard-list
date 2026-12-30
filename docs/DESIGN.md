# Design system

A calm slate base with one blue accent, Heebo, lucide icons and a small set of components in `src/shared/ui/`. Screens use these instead of hand-written color classes, so a look change happens in one place.

## Color tokens

Defined as CSS variables in `src/index.css` (`:root` for light, `.dark` for dark) and mapped in `tailwind.config.js`, so `bg-surface` or `text-fg-muted` needs no `dark:` pair. Each takes an opacity modifier (`bg-accent/90`).

| Token                                     | Use                                                     |
| ----------------------------------------- | ------------------------------------------------------- |
| `canvas`                                  | Page background (set on `<body>`)                       |
| `surface`, `surface-muted`                | Cards, sheets, the header; pressed and subtle fills     |
| `line`                                    | Borders and dividers                                    |
| `fg`, `fg-muted`                          | Main and secondary text                                 |
| `accent`, `accent-soft`, `accent-text`    | The one accent (blue): primary actions, icons, progress |
| `success`, `success-soft`, `success-text` | WhatsApp and done states only                           |
| `danger`, `danger-soft`, `danger-text`    | Delete and other destructive actions, failure notices   |
| `warning`, `warning-soft`, `warning-text` | Warnings only                                           |

`-soft` is a tinted background and `-text` the readable text color on it or on `surface`.

## Type and icons

- Heebo Variable, self-hosted through `@fontsource-variable/heebo` (imported in `src/index.css`).
- Three sizes: titles `text-xl`/`text-lg` bold, body `text-base` (16px, also on inputs so iOS never zooms), small `text-sm` for secondary text.
- Icons are `lucide-react`, always `aria-hidden`; a button's accessible name is its text or its `IconButton` label, never an emoji. Emoji stay only inside the WhatsApp text the app generates.
- A rare destructive action at the end of a page (reset statistics, leave the shared collection) is a `ghost` button with `!text-danger-text`, not a filled one; its `ConfirmDialog` carries the red button.
- RTL: a "forward" arrow points left (`ChevronLeft`/`ArrowLeft`).

## Components (`src/shared/ui/`)

| Component                                              | API and notes                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Button`                                               | `variant` primary / secondary / ghost / danger / danger-soft / success, `size` md (44px) / lg (52px), `icon`, `iconEnd` (after the label, e.g. the forward arrow), `loading` (spinner, disabled, `aria-busy`), `fullWidth`. Defaults to `type="button"`.                         |
| `IconButton`                                           | 44×44, `icon` and required `label` (aria-label and tooltip), `variant` ghost / danger.                                                                                                                                                                                           |
| `Card`                                                 | A `div` with surface, border, radius and padding; takes any div props.                                                                                                                                                                                                           |
| `List`, `ListRow`                                      | A card-styled `ul` with dividers. A row takes `title`, `subtitle`, `icon`, `onClick` (makes the main area a button) and `actions` (buttons beside it, never nested); `exit`, `enter` and `onExited` are for [deleting](#motion).                                                 |
| `Field`                                                | Labelled text input: `label`, `hideLabel`, `hint`, `error` (sets `aria-invalid`), plus any input props. Exports `inputClass`, the same look for a bare input or textarea.                                                                                                        |
| `SegmentedControl`                                     | One-of-N: `options`, `value`, `onChange`, `label`. Segments are buttons with `aria-pressed`, so tests find them by role and name.                                                                                                                                                |
| `Select`                                               | Labelled native select (the phone's own picker) with the input look and a chevron; `label`, `hideLabel`, plus any select props.                                                                                                                                                  |
| `Switch`                                               | A 44px on/off row: `label`, `checked`, `onChange`; `role="switch"` named by its label; `small` for one under another switch.                                                                                                                                                     |
| `StepHeader`                                           | Wizard header: "שלב X מתוך N", a progress bar and the title as `h1`; `step`, `total`, `title`, `subtitle`, `action` (a control beside the title).                                                                                                                                |
| `BottomBar`                                            | Fixed bottom action bar with a spacer before it, safe-area padding and `z-40` (under the header and modals). `error` shows above the actions as `role="alert"`. Back sits on the right, the primary action on the left and wider (`flex-[2]`).                                   |
| `Screen`                                               | The column every page renders in, under the header or alone (`/guest`). It fills the height left, so a `grow` child takes the free space and a short page doesn't end half way.                                                                                                  |
| `EmptyState`                                           | "Nothing here" for a whole page or `full` modal: `icon` and a sentence, centred in the free height. A section that is empty on a page with other content keeps its small dashed note.                                                                                            |
| `PageHeader`                                           | Title row of a screen outside the wizard: `title` as `h1`, `subtitle`, `onBack` (a "חזרה" `IconButton` before the title) and `action` at the end of the row; `sticky` keeps it under the app header, for an action needed anywhere down a long page.                             |
| `NotFound`                                             | A missing-item screen: `message` in an `EmptyState` and a "לדף הבית" button (`onHome`), named apart from the header's "חזרה לדף הבית".                                                                                                                                           |
| `WhatsAppPreview`                                      | The generated WhatsApp text in a `<pre>` with a "ערוך טקסט" pencil, an inline textarea with "אשר"/"בטל", and "חזור לטקסט המקורי" while `isCustomized`. State stays in the screen.                                                                                                |
| `ShareBar`                                             | A `BottomBar` with "העתק" (turns into "הועתק!" for 2.5s, or an error toast when the phone refuses) and the wider `WhatsAppButton`; takes the final `text`.                                                                                                                       |
| `WhatsAppButton`                                       | "שלח בוואצאפ" with `text`, `size`, `disabled`. A tap opens wa.me, so the phone picks the app; on Android a [long press](#choosing-the-whatsapp-app) asks which one.                                                                                                              |
| `Modal`                                                | `title`, `footer` (the actions, always in view under the scrolling body) and `size`, by the rule [below](#how-tall).                                                                                                                                                             |
| `LinkShare`                                            | A link with what it opens: `title`, `description`, `url`, and the WhatsApp `message` when it is more than the link. "העתק" copies the link alone.                                                                                                                                |
| `ServerUnreachableNotice`                              | A red notice with "נסה שוב", for a screen that goes on without the server; `useRetry` drives it.                                                                                                                                                                                 |
| `ConfirmDialog`, `Spinner`, `TimePicker`, `DragHandle` | `ConfirmDialog` takes `loading` while its action runs: it stays, with nothing to tap. `TimePicker` takes a `label` for its accessible name and `invalid` for the red border of a failed field; `DragHandle` is a 44px grip icon. As in [ARCHITECTURE](ARCHITECTURE.md#ui-rules). |

`Button` exports `focusRing`, the shared keyboard focus style, for a one-off control such as Home's shortcut tiles.

## Choosing the WhatsApp app

A phone with both WhatsApp apps opens wa.me in the one set as its default. On Android, a long press on "שלח בוואצאפ" (or the menu key, or Shift+F10) opens a sheet with "וואצאפ אישי" and "וואצאפ עסקי"; the button shrinks while it is held.

- Each choice is an [Android intent link](https://developer.chrome.com/docs/android/intents) naming the app's package (`src/shared/logic/whatsApp.ts`). The browser allows it only straight from a tap, so nothing may run before it in the click. When the app isn't installed, the link falls back to wa.me.
- `useLongPress` opens on the phone's own long press or after half a second, whichever is first, and swallows the click and menu that may follow. Moving the finger or scrolling ends the press.
- An iPhone has no link that names the app, so a long press does nothing there, as on a computer.

## How tall

Height follows the content, never a blanket rule:

- **A page** fills the screen: a page with a main action keeps it in the `BottomBar`, a list or form starts at the top, an empty page centres its `EmptyState`. Cards and fields keep their natural size, except a text box for a whole message, which grows up to a limit.
- **`Modal` `full`**: long writing, or a list that grows (the citation form, the guest inbox). Covers a phone; a tall card from `sm` up.
- **`Modal` `sheet`**: a few controls or choices (station timing, a member's details, the backup menu, the unite choice, sharing citations). Rises from the bottom, in thumb reach, only as tall as its content; a centred card from `sm` up.
- **A held panel** (`SwapChooser`): choices paired with something on the page, so the page has to stay usable. `sticky` at the bottom in place of the bar, capped at 30% of the screen and scrolling inside.
- **`Modal` `dialog`** (default): one question or one field (`ConfirmDialog`, a new group). Small, in the upper part of the screen so the keyboard never covers it.

Heights use `dvh`, and the viewport's `interactive-widget=resizes-content` shrinks them with the on-screen keyboard on Android, so bars and footers stay above it.

## Fields and the keyboard

`useFieldAboveKeyboard`, mounted once in `App`, keeps the focused field in view while the on-screen keyboard is open, on every page and in every modal, and puts the scroll back when it closes unless the user scrolled or left the screen meanwhile. A new field needs nothing of its own.

- The browser counts a field under the `BottomBar` as visible, so the hook asks for a scroll itself, and `scroll-padding` on `html` (`src/index.css`) says how much the header and the bar cover. The bar is found by its `data-bottom-bar`; a taller bar needs a larger value there. `scroll-margin` on the fields leaves room for the label and the hint or error.
- Where the keyboard is laid over the page instead of shrinking it (iOS Safari, some in-app browsers), and the browser hasn't scrolled the field clear by itself, the hook sets `--keyboard` to the covered height. Pages get that much more to scroll and modals end above it, so anything `fixed` that holds a field takes `bottom-[var(--keyboard)]` instead of `bottom-0`.
- The scroll is instant: it lands together with the browser's own resize, so there is no motion to reduce.

- A tap that opens a field puts the cursor in it: `autoFocus` on the field (`WhatsAppPreview`, the new group). `ref={cursorAtEnd}` beside it (`Field` has it built in) sets the cursor after the text already there and scrolls to it; a name opened to be replaced (the round name) is selected whole instead. Phones raise the keyboard only for a focus inside the tap itself, so never one from a timer. A field that is also there when its screen opens (Step 2's duration, a manual quote) takes the cursor only after a tap on the control that shows it. A screen or sheet with several things to do (the timing sheet, a search) opens without the keyboard.

## Motion

Motion shows that something happened: quick, not instant, and never on a screen that is only being read. The rest stays subtle: color and a 0.98 press scale on buttons (hover styles are for a mouse only, `hoverOnlyWhenSupported`, as a phone keeps them on the last button tapped), the 0.18s `animate-fadein` (opacity only) on screens and modals, the progress bar's width.

- **A deleted row** (`exit` on `ListRow`, timed in `useRowMotion`) turns red and holds still for a moment, slides out to the left and closes up, about half a second in all. The item is deleted at once; `useLeavingItems` only keeps its row in place, untappable, until it has left. Where another row takes the same spot, as in "לוח השמירה האחרון", the spot keeps its height and the next row rises into it with a blue tint, so two lists with the same name still read as two.
- **A shuffle** (`useShuffleMotion` in Step 3) moves each row from its old place to the new one in 0.45s. Every row also sways sideways on the way, so a shuffle that lands on the same order still shows. Starting a drag ends it.
- **A name draw** (`useDrawMotion`) drops the names into their rows one after another, half a second in all; a larger number drops in only the added ones.
- **A created list** (`playGlow` in `src/shared/ui/glow.ts`, called by Step 4's create button) opens with a glow: light turns round the screen's edges while a soft wave falls from top to bottom, 1.5s in all. It is white in dark mode and a faint light blue in light mode, where white wouldn't show. It is an overlay outside React that takes no taps and removes itself, and only the tap starts it, so opening an old list, a reload or coming back never plays it.
- **A tapped bar button** (`showPress` in `src/shared/ui/press.ts`) turns a shade darker, or lighter in dark mode, and fades back over 0.3s. When the tap also changes the screen, a copy of the button fades where it was. Only that button moves: the bar lives in the body, outside the screen's fade-in, which would blink every button on each step.

- **A tap whose result may look the same** (another random quote that lands on the same one) gives what it acted on a short blue glow, `flash()`.

These run on the Web Animations API through `play()` (`src/shared/ui/motion.ts`), which ends at once where there is none, as in jsdom. A row leaving or opening is the only thing that animates its size. Never put a transform or a filled-forwards animation on a screen: it would pin the screen's fixed bars and modals to the page instead of the viewport.

With `prefers-reduced-motion`, `animate-fadein` is off and nothing moves: a deleted row turns red and fades in place, shuffled rows fade back in, and the glow is a still light at the edges that fades in and out.
