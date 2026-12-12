import { expect, type Locator, type Page } from '@playwright/test'
import type { Schedule, ScheduleStation } from '../../src/shared/types'

/** Every seeded schedule belongs to this group id unless a spec says otherwise. */
export const GROUP_ID = 'g1'

function minutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

/** A finished station; each row is [start, end, name] on `date`. */
export function station(
  id: string,
  name: string,
  rows: [string, string, string][],
  date = '2026-01-15',
): ScheduleStation {
  return {
    stationConfigId: id,
    stationName: name,
    stationType: 'time-based',
    participants: rows.map(([startTime, endTime, participant]) => ({
      name: participant,
      startTime,
      endTime,
      date,
      durationMinutes: (minutes(endTime) - minutes(startTime) + 1440) % 1440,
    })),
  }
}

/** A saved schedule of group GROUP_ID dated 2026-01-15. */
export function schedule(
  id: string,
  name: string,
  stations: ScheduleStation[],
  extra: Partial<Schedule> = {},
): Schedule {
  return {
    id,
    name,
    groupId: GROUP_ID,
    createdAt: '2026-01-15T10:00:00.000Z',
    date: '2026-01-15',
    stations,
    unevenDistributionMode: 'equal-duration',
    ...extra,
  }
}

/** The WhatsApp preview every result-like screen renders in its one `<pre>`. */
export function whatsapp(page: Page): Locator {
  return page.locator('pre')
}

/** Asserts the WhatsApp preview's exact text, line breaks included (toHaveText collapses them). */
export async function expectWhatsApp(page: Page, text: string | string[]): Promise<void> {
  const expected = Array.isArray(text) ? text.join('\n') : text
  await expect.poll(() => whatsapp(page).textContent()).toBe(expected)
}

/** The schedule id in a `/schedule/:id/...` URL. */
export function scheduleIdFromUrl(page: Page): string {
  const match = new URL(page.url()).pathname.match(/^\/schedule\/([^/]+)\//)
  if (!match) throw new Error(`not a schedule URL: ${page.url()}`)
  return match[1]
}

/**
 * Opens continue round for `scheduleId` and walks the wizard to Step3 with a fixed
 * 60-minute shift, optionally cutting the round down to one station in Step1.
 */
export async function continueToOrder(
  page: Page,
  scheduleId: string,
  { oneStation = false }: { oneStation?: boolean } = {},
): Promise<void> {
  await page.goto(`/schedule/${scheduleId}/continue`)
  await page.getByRole('button', { name: 'התחל סבב →' }).click()
  await expect(page).toHaveURL(/\/schedule\/new\/step1$/)
  if (oneStation) await page.getByRole('button', { name: '1', exact: true }).click()
  await page.getByRole('button', { name: 'הבא →' }).click()
  await expect(page).toHaveURL(/\/schedule\/new\/step2$/)
  await page.getByRole('button', { name: 'זמן קבוע לכל לוחם' }).click()
  await page.getByPlaceholder('למשל: 90').fill('60')
  await page.getByRole('button', { name: 'הבא →' }).click()
  await expect(page).toHaveURL(/\/schedule\/new\/step3$/)
}

/**
 * Creates a short list from Home with default start time 14:00 and returns the result's
 * schedule id. Station names are left at their defaults ("עמדה 1", ...).
 */
export async function createShortList(
  page: Page,
  {
    stations,
    perStation,
    minutesPerWarrior,
  }: {
    stations: number
    perStation: number
    minutesPerWarrior: number
  },
): Promise<string> {
  await page.goto('/')
  await page.getByRole('button', { name: '⚡ רשימה קצרה' }).click()
  await expect(page).toHaveURL(new RegExp(`/short-list/step1/${GROUP_ID}$`))
  await page.getByRole('button', { name: String(stations), exact: true }).click()
  await page.getByRole('button', { name: 'הבא →' }).click()
  await expect(page).toHaveURL(/\/short-list\/step2$/)
  // The two number inputs have no label; minutes per warrior comes first (see report).
  const [minutesInput, perStationInput] = [
    page.getByRole('spinbutton').nth(0),
    page.getByRole('spinbutton').nth(1),
  ]
  await minutesInput.fill(String(minutesPerWarrior))
  await perStationInput.fill(String(perStation))
  await page.getByRole('button', { name: '✓ צור רשימה' }).click()
  await expect(page).toHaveURL(/\/schedule\/[^/]+\/result$/)
  return scheduleIdFromUrl(page)
}
