import { expect, type Locator, type Page } from '@playwright/test'
import type { ScheduledParticipant, Schedule } from '../../src/shared/types'

export const STEP_HEADINGS = ['הגדרת עמדות', 'הגדרת זמנים', 'סדר שומרים', 'סקירה ועריכה'] as const

/** Asserts the wizard is on `step` (1-4) by its heading and URL. */
export async function expectStep(page: Page, step: 1 | 2 | 3 | 4): Promise<void> {
  await expect(page).toHaveURL(new RegExp(`/schedule/new/step${step}$`))
  await expect(page.getByRole('heading', { name: STEP_HEADINGS[step - 1] })).toBeVisible()
}

/** From the home screen, opens step 1 of a new schedule. */
export async function startWizard(page: Page): Promise<void> {
  await page.getByRole('button', { name: '+ צור לוח שמירה', exact: true }).click()
  await expectStep(page, 1)
}

export async function next(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'הבא →', exact: true }).click()
}

export async function back(page: Page): Promise<void> {
  await page.getByRole('button', { name: '← חזרה', exact: true }).click()
}

/**
 * Sets the `index`-th TimePicker in `scope`. Pixel 7 is a touch device, so TimePicker renders a
 * native `<input type="time">` with no label (it needs an aria-label to be found by role).
 */
export async function setTime(scope: Page | Locator, index: number, value: string): Promise<void> {
  await timeInputs(scope).nth(index).fill(value)
}

export function timeInputs(scope: Page | Locator): Locator {
  return scope.locator('input[type="time"]')
}

/** Step 1: picks the station count and names, then goes to step 2. Empty names keep the default. */
export async function setStations(page: Page, names: string[]): Promise<void> {
  await page.getByRole('button', { name: String(names.length), exact: true }).click()
  for (const [i, name] of names.entries()) {
    if (name) await page.getByPlaceholder(`עמדה ${i + 1}`, { exact: true }).fill(name)
  }
}

/** Drives home → step 4 with the given stations and an end-time window; step 3 keeps its draw. */
export async function toStep4(
  page: Page,
  opts: { stations?: string[]; start?: string; end: string },
): Promise<void> {
  await startWizard(page)
  if (opts.stations) await setStations(page, opts.stations)
  await next(page)
  await expectStep(page, 2)
  if (opts.start) await setTime(page, 0, opts.start)
  await setTime(page, 1, opts.end)
  await next(page)
  await expectStep(page, 3)
  await next(page)
  await expectStep(page, 4)
}

/** The "HH:MM–HH:MM" range of every Step 4 row, stations in order. */
export function timeRanges(page: Page): Locator {
  return page.getByText(/^\d{2}:\d{2}–\d{2}:\d{2}$/)
}

/** Elements whose whole text is one of `names`, in DOM order (Step 3 rows). */
export function namesText(page: Page, names: string[]): Locator {
  return page.getByText(new RegExp(`^(${names.join('|')})$`))
}

/** Step 4's participant name buttons for `names`, in DOM order. */
export function nameButtons(page: Page, names: string[]): Locator {
  return page.getByRole('button', { name: new RegExp(`^(${names.join('|')})$`) })
}

/** Reads the current order once all `count` names are rendered. */
export async function readOrder(names: Locator, count: number): Promise<string[]> {
  await expect(names).toHaveCount(count)
  return names.allTextContents()
}

/** Drags with @dnd-kit's pointer sensor: hold past its 300ms delay, then move in steps. */
export async function drag(page: Page, from: Locator, to: Locator): Promise<void> {
  await from.scrollIntoViewIfNeeded()
  const src = await from.boundingBox()
  const dst = await to.boundingBox()
  if (!src || !dst) throw new Error('drag: element not visible')
  await page.mouse.move(src.x + src.width / 2, src.y + src.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(350)
  await page.mouse.move(dst.x + dst.width / 2, dst.y + dst.height / 2, { steps: 15 })
  await page.mouse.up()
  // dnd-kit swallows clicks for a moment after a drop; a click straight after would be lost.
  await page.waitForTimeout(100)
}

/** The schedule id in /schedule/:id/result. */
export async function resultScheduleId(page: Page): Promise<string> {
  await expect(page).toHaveURL(/\/schedule\/[^/]+\/result$/)
  return new URL(page.url()).pathname.split('/')[2]
}

/** The WhatsApp preview's exact text, newlines included. */
export async function whatsAppText(page: Page): Promise<string> {
  const pre = page.locator('pre')
  await expect(pre).toBeVisible()
  return (await pre.textContent()) ?? ''
}

function shift(
  name: string,
  startTime: string,
  endTime: string,
  date: string,
): ScheduledParticipant {
  return { name, startTime, endTime, date, durationMinutes: 120 }
}

/** A saved two-station night round crossing midnight, with a quote; its text is NIGHT_TEXT. */
export function nightSchedule(groupId: string, extra: Partial<Schedule> = {}): Schedule {
  return {
    id: 's-night',
    name: 'סבב לילה',
    groupId,
    createdAt: '2026-01-15T18:00:00.000Z',
    date: '2026-01-15',
    stations: [
      {
        stationConfigId: 'st-gate',
        stationName: 'ש.ג',
        stationType: 'time-based',
        participants: [
          shift('אבי', '22:00', '00:00', '2026-01-15'),
          shift('בני', '00:00', '02:00', '2026-01-16'),
        ],
      },
      {
        stationConfigId: 'st-patrol',
        stationName: 'סיור',
        stationType: 'time-based',
        participants: [
          shift('גדי', '22:00', '00:00', '2026-01-15'),
          shift('דני', '00:00', '02:00', '2026-01-16'),
        ],
      },
    ],
    unevenDistributionMode: 'equal-duration',
    quote: 'שומר ישראל',
    quoteAuthor: 'י. ישראלי',
    ...extra,
  }
}

export const NIGHT_TEXT = [
  '🔒 סבב לילה',
  '',
  '📍 ש.ג',
  '22:00 אבי',
  '00:00 בני',
  '',
  '📍 סיור',
  '22:00 גדי',
  '00:00 דני',
  '',
  '"שומר ישראל" (י. ישראלי)',
].join('\n')
