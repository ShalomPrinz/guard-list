import { test, expect, seed, group, member } from './fixtures'
import {
  GROUP_ID,
  continueToOrder,
  schedule,
  scheduleIdFromUrl,
  station,
  expectWhatsApp,
} from './helpers/rounds'

test.describe('continue round', () => {
  test('continues after the previous end: new warriors first, then by earliest start, home excluded', async ({
    page,
    user,
    kv,
  }) => {
    const previous = schedule('prev', 'ערב', [
      station('st-gate', 'ש.ג', [
        ['14:00', '15:00', 'אבי'],
        ['15:00', '16:00', 'בני'],
        ['16:00', '17:00', 'גדי'],
      ]),
    ])
    await seed(page, {
      groups: [
        group(
          'מחלקה',
          ['גדי', 'בני', 'אבי', 'דני', member('הדס', { availability: 'home' })],
          GROUP_ID,
        ),
      ],
      schedules: [previous],
    })

    await page.goto('/schedule/prev/result')
    await page.getByRole('button', { name: '↩ המשך סבב' }).click()
    await expect(page).toHaveURL(/\/schedule\/prev\/continue$/)
    await expect(page.getByRole('heading', { name: 'המשך סבב' })).toBeVisible()
    await expect(page.getByRole('textbox')).toHaveValue('המשך — ערב')
    // One station ends at one time, so there is no planned/actual choice.
    await expect(page.getByRole('radio')).toHaveCount(0)

    await page.getByRole('button', { name: 'התחל סבב →' }).click()
    await expect(page).toHaveURL(/\/schedule\/new\/step1$/)
    await expect(page.getByPlaceholder('עמדה 1', { exact: true })).toHaveValue('ש.ג')
    await expect(page.getByText('עמדה חדשה — יש לבחור שעת התחלה')).toHaveCount(0)
    await page.getByRole('button', { name: 'הבא →' }).click()
    await expect(page).toHaveURL(/\/schedule\/new\/step2$/)

    await page.getByRole('button', { name: 'זמן קבוע לכל לוחם' }).click()
    await page.getByPlaceholder('למשל: 90').fill('60')
    await page.getByRole('button', { name: 'הבא →' }).click()

    await expect(page).toHaveURL(/\/schedule\/new\/step3$/)
    // דני was not in the previous round so leads; the rest follow their earliest start;
    // הדס is home and waits under "לא משובצים".
    await expect(page.getByText(/^(אבי|בני|גדי|דני|הדס)$/)).toHaveText([
      'דני',
      'אבי',
      'בני',
      'גדי',
      'הדס',
    ])
    await page.getByRole('button', { name: 'הבא →' }).click()

    await expect(page).toHaveURL(/\/schedule\/new\/step4$/)
    await page.getByRole('button', { name: 'צור לוח שמירה ✓' }).click()

    await expect(page).toHaveURL(/\/schedule\/[^/]+\/result$/)
    const childId = scheduleIdFromUrl(page)
    expect(childId).not.toBe('prev')
    await expectWhatsApp(page, [
      '🔒 המשך — ערב',
      '',
      '📍 ש.ג',
      '17:00 דני',
      '18:00 אבי',
      '19:00 בני',
      '20:00 גדי',
    ])

    // The new round is linked to the previous one, locally and in the backup.
    await expect
      .poll(
        async () =>
          (await kv.get<{ parentScheduleId?: string }>(`${user}:schedules:${GROUP_ID}:${childId}`))
            ?.parentScheduleId,
      )
      .toBe('prev')
    await page.getByRole('button', { name: '🔗 איחוד רשימות' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: 'בחר רשימה לאיחוד' })).toBeVisible()
    await dialog.getByRole('button', { name: 'איחוד עם הרשימה הקודמת' }).click()
    await expect(page).toHaveURL(new RegExp(`/schedule/${childId}/unite/prev$`))
    await expectWhatsApp(page, [
      '🔒 ערב',
      '',
      '📍 ש.ג',
      '14:00 אבי',
      '15:00 בני',
      '16:00 גדי',
      '17:00 דני',
      '18:00 אבי',
      '19:00 בני',
      '20:00 גדי',
    ])
  })

  test('"actual" end starts each station at its own end; a new station can inherit a start; warriors rotate stations', async ({
    page,
    user: _user,
  }) => {
    await seed(page, {
      groups: [group('מחלקה', ['אבי', 'בני', 'גדי'], GROUP_ID)],
      schedules: [
        schedule('prev', 'לילה', [
          station('st-a', 'ש.ג', [
            ['14:00', '15:00', 'אבי'],
            ['15:00', '16:00', 'בני'],
          ]),
          station('st-b', 'סיור', [['14:30', '16:30', 'גדי']]),
        ]),
      ],
    })

    await page.goto('/schedule/prev/continue')
    await expect(page.getByText('זמן התחלה לסבב החדש')).toBeVisible()
    await expect(page.getByRole('radio', { name: /זמן סיום מתוכנן \(16:30\)/ })).toBeChecked()
    await page.getByRole('radio', { name: /זמן סיום בפועל לכל עמדה/ }).check()
    await page.getByRole('button', { name: 'התחל סבב →' }).click()

    // Add a third station; it gets its own start, taken from the previous round's "סיור".
    await expect(page).toHaveURL(/\/schedule\/new\/step1$/)
    await page.getByRole('button', { name: '3', exact: true }).click()
    await page.getByPlaceholder('עמדה 3', { exact: true }).fill('מטבח')
    await expect(page.getByText('עמדה חדשה — יש לבחור שעת התחלה')).toHaveCount(1)
    await page.getByRole('radio', { name: 'התחל לפי עמדה קיימת' }).check()
    await page.getByRole('combobox').selectOption({ label: 'סיור (16:30)' })
    await page.getByRole('button', { name: 'הבא →' }).click()

    await expect(page).toHaveURL(/\/schedule\/new\/step2$/)
    await page.getByRole('button', { name: 'זמן קבוע לכל לוחם' }).click()
    await page.getByPlaceholder('למשל: 90').fill('60')
    await page.getByRole('button', { name: 'הבא →' }).click()
    await expect(page).toHaveURL(/\/schedule\/new\/step3$/)
    await page.getByRole('button', { name: 'הבא →' }).click()
    await expect(page).toHaveURL(/\/schedule\/new\/step4$/)
    await page.getByRole('button', { name: 'צור לוח שמירה ✓' }).click()

    await expect(page).toHaveURL(/\/schedule\/[^/]+\/result$/)
    // אבי and גדי swap stations so neither repeats; בני takes the new one.
    await expectWhatsApp(page, [
      '🔒 המשך — לילה',
      '',
      '📍 ש.ג',
      '16:00 גדי',
      '',
      '📍 סיור',
      '16:30 אבי',
      '',
      '📍 מטבח',
      '16:30 בני',
    ])
  })

  test('warriors tied on their previous start get the same order every time', async ({
    page,
    user: _user,
  }) => {
    test.fail(true, 'buildContinueRoundQueue breaks start-time ties with Math.random()')
    // Seven warriors all start at 20:00 in seven stations: a random tie-break repeats one
    // order across three opens with probability 1/5040² ≈ 4e-8.
    const names = Array.from({ length: 7 }, (_, i) => `לוחם ${i + 1}`)
    await seed(page, {
      groups: [group('מחלקה', names, GROUP_ID)],
      schedules: [
        schedule(
          'tie',
          'תיקו',
          names.map((name, i) =>
            station(`st-${i + 1}`, `עמדה ${i + 1}`, [['20:00', '21:00', name]]),
          ),
        ),
      ],
    })

    const orders: string[][] = []
    for (let run = 0; run < 3; run++) {
      await continueToOrder(page, 'tie', { oneStation: true })
      const warriors = page.getByText(/^לוחם \d$/)
      await expect(warriors).toHaveCount(7)
      orders.push(await warriors.allTextContents())
    }
    expect(orders[1]).toEqual(orders[0])
    expect(orders[2]).toEqual(orders[0])
  })
})
