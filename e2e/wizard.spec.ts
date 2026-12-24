import { test, expect, seed, group, member } from './fixtures'
import {
  drag,
  expectStep,
  nameButtons,
  namesText,
  next,
  readOrder,
  setStations,
  setTime,
  startWizard,
  timeInputs,
  timeRanges,
} from './helpers/wizard'

const TRIO = ['אבי', 'בני', 'גדי']

test.describe('step 1 — stations', () => {
  test('without groups it points back home', async ({ page, user: _user }) => {
    await page.goto('/schedule/new/step1')
    await expect(page.getByText('אין קבוצות שמורות. צור קבוצה לפני יצירת לוח שמירה.')).toBeVisible()
    await page.getByRole('button', { name: 'לדף הבית', exact: true }).click()
    await expect(page).toHaveURL(/\/$/)
  })

  test('picks a group by its base count, names the stations, and refuses an all-home group', async ({
    page,
    user: _user,
  }) => {
    await seed(page, {
      groups: [
        group('מחלקה א', ['אבי', 'בני', member('גדי', { availability: 'home' })], 'g1'),
        group('כולם בבית', [member('דני', { availability: 'home' })], 'g2'),
      ],
    })
    await startWizard(page)

    const groupSelect = page.getByRole('combobox')
    await expect(groupSelect.getByRole('option')).toHaveText([
      'מחלקה א (2 זמינים)',
      'כולם בבית (0 זמינים)',
    ])
    await groupSelect.selectOption({ label: 'כולם בבית (0 זמינים)' })
    await next(page)
    const allHome = page.getByText('כל חברי הקבוצה מסומנים כ"בית". יש לסמן לפחות חבר אחד כ"בסיס".')
    await expect(allHome).toBeVisible()
    await expectStep(page, 1)

    await groupSelect.selectOption({ label: 'מחלקה א (2 זמינים)' })
    await expect(allHome).toBeHidden()

    // A custom count is clamped to 10 stations.
    const stationInputs = page.getByPlaceholder(/^עמדה \d+$/)
    await page.getByRole('button', { name: 'אחר', exact: true }).click()
    await page.getByPlaceholder('מספר עמדות').fill('12')
    await expect(page.getByPlaceholder('מספר עמדות')).toHaveValue('10')
    await expect(stationInputs).toHaveCount(10)

    await setStations(page, ['', 'ש.ג'])
    await expect(stationInputs).toHaveCount(2)
    // A cleared name falls back to the default one.
    await page.getByPlaceholder('עמדה 1', { exact: true }).fill('')
    await next(page)

    await expectStep(page, 2)
    await expect(page.getByText('עמדה 1', { exact: true })).toBeVisible()
    await expect(page.getByText('ש.ג', { exact: true })).toBeVisible()
    await expect(page.getByText('1 שומרים', { exact: true })).toHaveCount(2)
  })
})

test.describe('step 2 — time', () => {
  test.beforeEach(async ({ page, user: _user }) => {
    await seed(page, { groups: [group('מחלקה א', TRIO, 'g1')] })
    await startWizard(page)
    await next(page)
    await expectStep(page, 2)
  })

  test('refuses to go on while a field is missing or the shift is not positive', async ({
    page,
  }) => {
    await next(page)
    await expect(page.getByText('יש להזין שעת סיום', { exact: true })).toBeVisible()

    await setTime(page, 0, '')
    await next(page)
    await expect(page.getByText('יש להזין שעת התחלה', { exact: true })).toBeVisible()
    await setTime(page, 0, '20:00')

    await page.getByRole('button', { name: 'זמן קבוע לכל לוחם', exact: true }).click()
    await next(page)
    await expect(page.getByText('יש להזין משך קבוע', { exact: true })).toBeVisible()

    const fixed = page.getByPlaceholder('למשל: 90')
    await fixed.fill('-5')
    await next(page)
    await expect(page.getByText('משך חייב להיות מספר חיובי', { exact: true })).toBeVisible()

    // 0.4 minutes passes the number check but rounds to 0 at the nearest minute.
    await fixed.fill('0.4')
    await page.getByRole('combobox').selectOption({ label: 'עיגול לדקה הקרובה' })
    await next(page)
    await expect(page.getByText('משך המשמרת חייב להיות גדול מ-0', { exact: true })).toBeVisible()
    await expectStep(page, 2)
  })

  test('previews the rounded shift for an end time, past midnight, and a fixed duration', async ({
    page,
  }) => {
    await expect(page.getByText('15/01/2026', { exact: true })).toBeVisible()
    await expect(timeInputs(page).nth(0)).toHaveValue('20:00')

    // 190 minutes over 3 warriors = 63.3 minutes, rounded per the selected algorithm.
    await setTime(page, 1, '23:10')
    await expect(page.getByText('× 3 שומרים', { exact: true })).toBeVisible()
    await expect(page.getByText("1 ש' 10 דק'", { exact: true })).toBeVisible()
    const rounding = page.getByRole('combobox')
    await rounding.selectOption({ label: 'עיגול למעלה ל-5 דקות' })
    await expect(page.getByText("1 ש' 5 דק'", { exact: true })).toBeVisible()
    await rounding.selectOption({ label: 'עיגול לדקה הקרובה' })
    await expect(page.getByText("1 ש' 3 דק'", { exact: true })).toBeVisible()

    // An end before the start crosses midnight into the next date.
    await setTime(page, 1, '02:00')
    await expect(page.getByText('תאריך סיום', { exact: true })).toBeVisible()
    await expect(page.getByText('16/01/2026', { exact: true })).toBeVisible()
    await expect(page.getByText("2 ש'", { exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'זמן קבוע לכל לוחם', exact: true }).click()
    await expect(page.getByText('תאריך סיום', { exact: true })).toBeHidden()
    await expect(timeInputs(page)).toHaveCount(1)
    await page.getByPlaceholder('למשל: 90').fill('45')
    await expect(page.getByText("45 דק'", { exact: true })).toBeVisible()
    await rounding.selectOption({ label: 'עיגול למעלה ל-10 דקות (מומלץ)' })
    await expect(page.getByText("50 דק'", { exact: true })).toBeVisible()

    await next(page)
    await expectStep(page, 3)
    await expect(page.getByText('זמן שמירה לכל לוחם: 50 דקות', { exact: true })).toBeVisible()
    await next(page)
    await expectStep(page, 4)
    await expect(timeRanges(page)).toHaveText(['20:00–20:50', '20:50–21:40', '21:40–22:30'])
  })
})

test.describe('step 3 — order', () => {
  test('dragging a warrior to the top makes them guard first', async ({ page, user: _user }) => {
    await seed(page, { groups: [group('מחלקה א', TRIO, 'g1')] })
    await startWizard(page)
    await next(page)
    await setTime(page, 1, '23:00')
    await next(page)
    await expectStep(page, 3)
    await expect(page.getByText('זמן שמירה לכל לוחם: 60 דקות', { exact: true })).toBeVisible()

    const names = namesText(page, TRIO)
    const [first, second, third] = await readOrder(names, 3)
    const handles = page.getByRole('button', { name: 'גרור', exact: true })
    await drag(page, handles.nth(2), handles.nth(0))
    await expect(names).toHaveText([third, first, second])
    // Each row shows the hour its place means, the same ones Step 4 opens with.
    const hours = page.getByText(/^\d{2}:\d{2}$/)
    await expect(hours).toHaveText(['20:00', '21:00', '22:00'])

    await next(page)
    await expectStep(page, 4)
    await expect(nameButtons(page, TRIO)).toHaveText([third, first, second])
    await expect(timeRanges(page)).toHaveText(['20:00–21:00', '21:00–22:00', '22:00–23:00'])
  })

  test('shuffles keep the roster; home and removed warriors leave the station', async ({
    page,
    user: _user,
  }) => {
    await seed(page, {
      groups: [group('מחלקה א', [...TRIO, member('דני', { availability: 'home' })], 'g1')],
    })
    await startWizard(page)
    await next(page)
    await setTime(page, 1, '23:00')
    await next(page)
    await expectStep(page, 3)

    // The home member waits in "לא משובצים"; everyone on base is in the station.
    await expect(page.getByText('לא משובצים', { exact: true })).toBeVisible()
    const all = namesText(page, [...TRIO, 'דני'])
    const sendHome = page.getByRole('button', { name: 'הביתה', exact: true })
    const baseToggles = page.getByRole('button', { name: 'בסיס', exact: true })
    const homeToggles = page.getByRole('button', { name: 'בית', exact: true })
    await expect(all.last()).toHaveText('דני')
    await expect(sendHome).toHaveCount(3)
    await expect(homeToggles).toHaveCount(1)

    await page.getByRole('button', { name: 'ערבב סדר', exact: true }).click()
    await page.getByRole('button', { name: 'הגרלה מחדש', exact: true }).click()
    const order = await readOrder(all, 4)
    expect([...order.slice(0, 3)].sort()).toEqual([...TRIO].sort())
    expect(order[3]).toBe('דני')

    // Sending a station warrior home moves them out and lengthens everyone else's shift.
    await sendHome.first().click()
    await expect(homeToggles).toHaveCount(2)
    await expect(page.getByText('זמן שמירה לכל לוחם: 90 דקות', { exact: true })).toBeVisible()

    // ✕ moves a warrior out too, still marked as on base.
    await page.getByRole('button', { name: 'הסר', exact: true }).first().click()
    await expect(all).toHaveText([order[2], 'דני', order[0], order[1]])
    await expect(baseToggles).toHaveCount(1)
    await expect(page.getByText('זמן שמירה לכל לוחם: 180 דקות', { exact: true })).toBeVisible()

    await next(page)
    await expectStep(page, 4)
    await expect(nameButtons(page, [...TRIO, 'דני'])).toHaveText([order[2]])
    await expect(timeRanges(page)).toHaveText(['20:00–23:00'])
  })
})
