import type { Page } from '@playwright/test'
import { test, expect, seed, group } from './fixtures'
import { GROUP_ID, expectWhatsApp, schedule, scheduleIdFromUrl, station } from './helpers/rounds'
import {
  back,
  drag,
  expectStep,
  nameButtons,
  namesText,
  next,
  setTime,
  startWizard,
  timeRanges,
  whatsAppText,
} from './helpers/wizard'

const NAMES = Array.from({ length: 12 }, (_, i) => `לוחם ${String(i + 1).padStart(2, '0')}`)

const limitSwitch = (page: Page) => page.getByRole('switch', { name: 'סיום מדויק או מספר לוחמים' })
const count = (page: Page) => page.getByLabel('כמה לוחמים שומרים')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function setShift(page: Page, minutes: number): Promise<void> {
  await button(page, 'זמן קבוע לכל לוחם').click()
  await page.getByPlaceholder('למשל: 90').fill(String(minutes))
}

/** The warriors in Step 3's stations, in order: only their rows have a remove button. */
async function placed(page: Page, n: number): Promise<string[]> {
  await expect(button(page, 'הסר')).toHaveCount(n)
  return (await namesText(page, NAMES).allTextContents()).slice(0, n)
}

async function create(page: Page): Promise<string[]> {
  await next(page)
  await expectStep(page, 4)
  await button(page, 'צור לוח שמירה').click()
  await expect(page).toHaveURL(/\/result$/)
  return (await whatsAppText(page)).split('\n').filter((line) => /^\d{2}:\d{2} /.test(line))
}

async function continueRound(page: Page): Promise<void> {
  await button(page, 'המשך סבב').click()
  await button(page, 'התחל סבב').click()
  await expectStep(page, 1)
  await next(page)
  await expectStep(page, 2)
}

const without = (names: string[], out: string[]) => names.filter((n) => !out.includes(n))

test('fixed shifts stop at an exact hour and the next ones go on with whoever guarded least recently', async ({
  page,
  user: _user,
}) => {
  await seed(page, { groups: [group('מחלקה', NAMES, GROUP_ID)] })
  await startWizard(page)
  await next(page)
  await expectStep(page, 2)
  await setTime(page, 0, '23:00')
  await setShift(page, 30)

  // Closed, the option changes nothing.
  await expect(limitSwitch(page)).not.toBeChecked()
  await expect(page.getByText('× 12 שומרים', { exact: true })).toBeVisible()

  await limitSwitch(page).click()
  await expect(page.getByText('נחשב כמה לוחמים צריך')).toBeVisible()
  await setTime(page, 1, '03:00')
  await expect(page.getByText('שומרים 8 מתוך 12. השאר ראשונים בתור לסבב הבא')).toBeVisible()
  await expect(page.getByText('× 8 שומרים', { exact: true })).toBeVisible()
  await expect(page.getByText('עד 03:00', { exact: true })).toBeVisible()
  await next(page)

  await expectStep(page, 3)
  const first = await placed(page, 8)
  const waiting = without(NAMES, first)
  await expect(button(page, 'בסיס')).toHaveCount(4)
  const shifts = await create(page)
  expect(shifts).toHaveLength(8)
  expect(shifts[0]).toBe(`23:00 ${first[0]}`)
  expect(shifts[7]).toBe(`02:30 ${first[7]}`)

  // Round two, by a number of warriors: the four who waited, then the first two of round one.
  await continueRound(page)
  await expect(limitSwitch(page)).not.toBeChecked()
  await setShift(page, 30)
  await limitSwitch(page).click()
  await button(page, 'מספר לוחמים').click()
  await expect(count(page)).toBeFocused()
  await count(page).fill('6')
  await expect(page.getByText('שומרים עד 06:00. השאר ראשונים בתור לסבב הבא')).toBeVisible()
  await next(page)
  const second = await placed(page, 6)
  expect(second.slice(0, 4).sort()).toEqual(waiting)
  expect(second.slice(4)).toEqual(first.slice(0, 2))
  await create(page)

  // Round three looks back past round two: the rest of round one are still ahead of it.
  await continueRound(page)
  await setShift(page, 30)
  await limitSwitch(page).click()
  await button(page, 'מספר לוחמים').click()
  await count(page).fill('8')
  await next(page)
  expect(await placed(page, 8)).toEqual([...first.slice(2), ...second.slice(0, 2)])
})

test('changing the limit draws the board again, and leaving it alone keeps the board', async ({
  page,
  user: _user,
}) => {
  await seed(page, { groups: [group('מחלקה', NAMES, GROUP_ID)] })
  await startWizard(page)
  await next(page)
  // With an end time, the number of warriors sets how long each one guards.
  await setTime(page, 1, '00:00')
  await limitSwitch(page).click()
  await button(page, 'מספר לוחמים').click()
  await expect(count(page)).toBeFocused()
  await expect(page.getByText('נחשב כמה זמן כל לוחם שומר')).toBeVisible()
  await count(page).fill('4')
  await expect(page.getByText('כל לוחם שומר 60 דקות. השאר ראשונים בתור לסבב הבא')).toBeVisible()
  await next(page)
  await placed(page, 4)
  await button(page, 'הסר').first().click()
  const kept = await placed(page, 3)

  await back(page)
  await expect(limitSwitch(page)).toBeChecked()
  await expect(count(page)).toHaveValue('4')
  await next(page)
  expect(await placed(page, 3)).toEqual(kept)

  await back(page)
  await count(page).fill('6')
  await next(page)
  await placed(page, 6)

  await back(page)
  await limitSwitch(page).click()
  await next(page)
  await placed(page, 12)
})

test('explains a limit it cannot meet', async ({ page, user: _user }) => {
  await seed(page, {
    groups: [group('מחלקה', NAMES.slice(0, 3), GROUP_ID)],
    schedules: [
      schedule('prev', 'ערב', [
        station('a', 'ש.ג', [['20:00', '21:00', NAMES[0]]]),
        station('b', 'סיור', [['20:00', '23:00', NAMES[1]]]),
      ]),
    ],
  })
  await page.goto('/schedule/prev/continue')
  await page.getByRole('radio', { name: /זמן סיום בפועל לכל עמדה/ }).check()
  await button(page, 'התחל סבב').click()
  await next(page)
  await setShift(page, 60)
  await limitSwitch(page).click()
  await next(page)
  await expect(page.getByRole('alert')).toHaveText('יש להזין שעת סיום')
  await setTime(page, 1, '23:00')
  await next(page)
  await expect(page.getByRole('alert')).toHaveText('סיור מתחילה ב-23:00. יש לבחור שעה מאוחרת יותר')
  await setTime(page, 1, '01:00')
  await expect(page.getByText('יש רק 3 לשמירה, אז השמירה נגמרת לפני 01:00')).toBeVisible()

  await button(page, 'מספר לוחמים').click()
  await next(page)
  await expect(page.getByRole('alert')).toHaveText('יש להזין כמה לוחמים שומרים')
  await count(page).fill('1')
  await next(page)
  await expect(page.getByRole('alert')).toHaveText('יש לבחור לפחות לוחם אחד לכל עמדה')
  await count(page).fill('2')
  await next(page)
  await placed(page, 2)
})

test('an end hour is exact once asked for, and whoever does not fit opens the next round', async ({
  page,
  user: _user,
}) => {
  const seven = NAMES.slice(0, 7)
  await seed(page, { groups: [group('מחלקה', seven, GROUP_ID)] })
  await startWizard(page)
  await next(page)
  await setTime(page, 0, '23:00')
  await setTime(page, 1, '03:00')
  // Closed, everyone guards and the rounding runs past the hour.
  await expect(page.getByText('עד 03:40', { exact: true })).toBeVisible()

  await limitSwitch(page).click()
  await expect(page.getByText('שומרים 6 מתוך 7. השאר ראשונים בתור לסבב הבא')).toBeVisible()
  await expect(page.getByText('עד 03:00', { exact: true })).toBeVisible()
  await next(page)
  const first = await placed(page, 6)
  const shifts = await create(page)
  expect(shifts[5]).toBe(`02:20 ${first[5]}`)

  await continueRound(page)
  await expect(page.locator('input[type="time"]').first()).toHaveValue('03:00')
  await setTime(page, 1, '05:00')
  await next(page)
  expect(await placed(page, 7)).toEqual([...without(seven, first), ...first])
})

test('a list cut at its hour keeps its short last shift when reordered and reopened', async ({
  page,
  user: _user,
}) => {
  const five = NAMES.slice(0, 5)
  await seed(page, { groups: [group('מחלקה', five, GROUP_ID)] })
  await startWizard(page)
  await next(page)
  await setTime(page, 0, '20:00')
  await setShift(page, 60)
  await limitSwitch(page).click()
  await setTime(page, 1, '23:30')
  await expect(page.getByText("האחרון שומר 30 דק'")).toBeVisible()
  await next(page)
  await placed(page, 4)
  await expect(page.getByText('זמן שמירה לכל לוחם: 60 דקות (האחרון 30)')).toBeVisible()
  await next(page)
  await expectStep(page, 4)
  const rows = nameButtons(page, five)
  const order = await rows.allTextContents()
  await drag(
    page,
    page.getByRole('button', { name: 'גרור לסידור מחדש' }).last(),
    page.getByRole('button', { name: 'גרור לסידור מחדש' }).first(),
  )
  const expected = ['20:00–21:00', '21:00–22:00', '22:00–23:00', '23:00–23:30']
  await expect(timeRanges(page)).toHaveText(expected)
  await expect(rows).toHaveText([order[3], ...order.slice(0, 3)])
  await button(page, 'צור לוח שמירה').click()
  await expect(page).toHaveURL(/\/result$/)

  // A reload drops the session, so the list itself must hold its times.
  await page.reload()
  await button(page, 'חזרה לעריכה').click()
  await expect(timeRanges(page)).toHaveText(expected)
  await back(page)
  await back(page)
  await expect(limitSwitch(page)).toBeChecked()
  await expect(page.getByPlaceholder('למשל: 90')).toHaveValue('60')
  await expect(page.getByLabel('שעת סיום')).toHaveValue('23:30')
})

test('a saved round reopens with its limit, and stays linked to the round before it', async ({
  page,
  user: _user,
}) => {
  const shift = (i: number): [string, string, string] => [`2${i}:00`, `2${i}:30`, NAMES[i]]
  await seed(page, {
    groups: [group('מחלקה', NAMES.slice(0, 4), GROUP_ID)],
    schedules: [
      schedule('prev', 'ערב', [station('a', 'ש.ג', [shift(0), shift(1)])]),
      schedule('next', 'לילה', [station('a', 'ש.ג', [['22:00', '22:30', NAMES[2]]])], {
        parentScheduleId: 'prev',
        roundLimit: { by: 'hour', stopTime: '22:30' },
        timeConfig: {
          startTime: '22:00',
          fixedDurationMinutes: 30,
          roundingAlgorithm: 'round-up-10',
          unevenMode: 'equal-duration',
          timeInputMode: 'fixed-duration',
          limit: { by: 'hour', stopTime: '22:30' },
        },
      }),
    ],
  })
  await page.goto('/schedule/next/result')
  await button(page, 'חזרה לעריכה').click()
  await expectStep(page, 4)
  await back(page)
  expect(await placed(page, 1)).toEqual([NAMES[2]])
  await back(page)
  await expect(limitSwitch(page)).toBeChecked()

  // A later hour takes two more: whoever never guarded, then whoever guarded first.
  await setTime(page, 1, '23:30')
  await next(page)
  const order = await placed(page, 3)
  expect(order.slice(0, 2).sort()).toEqual([NAMES[2], NAMES[3]])
  expect(order[2]).toBe(NAMES[0])
  await create(page)
  expect(scheduleIdFromUrl(page)).toBe('next')
  await expectWhatsApp(page, [
    '🔒 לילה',
    '',
    '📍 ש.ג',
    `22:00 ${order[0]}`,
    `22:30 ${order[1]}`,
    `23:00 ${order[2]}`,
  ])
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('schedules')!))
  expect(saved.find((s: { id: string }) => s.id === 'next')).toMatchObject({
    parentScheduleId: 'prev',
    roundLimit: { by: 'hour', stopTime: '23:30' },
  })
})

test('a round saved with an hour but no times keeps its shifts and board', async ({
  page,
  user: _user,
}) => {
  await seed(page, {
    groups: [group('מחלקה', NAMES.slice(0, 4), GROUP_ID)],
    schedules: [
      schedule(
        'old',
        'לילה',
        [
          station('a', 'ש.ג', [
            ['22:00', '22:30', NAMES[2]],
            ['22:30', '23:00', NAMES[0]],
          ]),
        ],
        { roundLimit: { by: 'hour', stopTime: '22:40' } },
      ),
    ],
  })
  await page.goto('/schedule/old/result')
  await button(page, 'חזרה לעריכה').click()
  await expect(timeRanges(page)).toHaveText(['22:00–22:30', '22:30–23:00'])
  await back(page)
  await back(page)
  await expect(limitSwitch(page)).not.toBeChecked()
  await next(page)
  expect(await placed(page, 2)).toEqual([NAMES[2], NAMES[0]])
})
