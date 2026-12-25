import { test, expect, seed, group } from './fixtures'
import type { Citation } from '../src/shared/types'
import {
  back,
  expectStep,
  nameButtons,
  namesText,
  next,
  readOrder,
  resultScheduleId,
  setStations,
  setTime,
  startWizard,
  timeInputs,
  timeRanges,
  toStep4,
  whatsAppText,
} from './helpers/wizard'

const TRIO = ['אבי', 'בני', 'גדי']

test.describe('step 4 — review', () => {
  test('uneven split: equal duration ends the small station early, equal end time stretches it', async ({
    page,
    user: _user,
  }) => {
    await seed(page, { groups: [group('מחלקה א', TRIO, 'g1')] })
    await startWizard(page)
    await setStations(page, ['', ''])
    await next(page)
    await expectStep(page, 2)

    await expect(
      page.getByText('חלוקה לא שווה — 3 חיילים על 2 עמדות', { exact: true }),
    ).toBeVisible()
    await expect(page.getByRole('radio', { name: /משך שווה לכולם/ })).toBeChecked()
    await setTime(page, 1, '23:00')
    await expect(page.getByText("1 ש' 30 דק'", { exact: true })).toHaveCount(2)
    await next(page)
    await next(page)
    await expectStep(page, 4)
    await expect(timeRanges(page)).toHaveText(['20:00–21:30', '21:30–23:00', '20:00–21:30'])

    // Back to step 2 keeps the end time; switch the split mode and come forward again.
    await back(page)
    await expectStep(page, 3)
    await back(page)
    await expectStep(page, 2)
    await expect(timeInputs(page).nth(1)).toHaveValue('23:00')
    await page.getByRole('radio', { name: /סיום שווה לכולם/ }).check()
    await expect(page.getByText("1 ש' 30 דק'", { exact: true })).toHaveCount(1)
    await expect(page.getByText("3 ש'", { exact: true })).toBeVisible()
    await next(page)
    await expectStep(page, 3)
    await expect(page.getByText('זמן שמירה לכל לוחם: 180 דקות', { exact: true })).toBeVisible()
    await next(page)
    await expectStep(page, 4)
    await expect(timeRanges(page)).toHaveText(['20:00–21:30', '21:30–23:00', '20:00–23:00'])
  })

  test('the station timing modal switches between a constant duration and an end time past midnight', async ({
    page,
    user: _user,
  }) => {
    await seed(page, { groups: [group('מחלקה א', TRIO, 'g1')] })
    await toStep4(page, { stations: ['ש.ג'], end: '23:00' })
    await expect(timeRanges(page)).toHaveText(['20:00–21:00', '21:00–22:00', '22:00–23:00'])

    const settings = page.getByRole('button', { name: 'הגדרות תזמון עמדה ש.ג', exact: true })
    const dialog = page.getByRole('dialog')
    await settings.click()
    await expect(dialog.getByRole('heading', { name: 'הגדרות תזמון — ש.ג' })).toBeVisible()
    await expect(timeInputs(dialog).nth(0)).toHaveValue('20:00')
    await expect(timeInputs(dialog).nth(1)).toHaveValue('23:00')

    // Constant duration uses the minutes exactly as typed.
    await dialog.getByRole('button', { name: 'זמן קבוע לכל לוחם', exact: true }).click()
    await expect(timeInputs(dialog)).toHaveCount(1)
    await expect(dialog.getByPlaceholder('למשל: 60')).toHaveValue('60')
    await dialog.getByPlaceholder('למשל: 60').fill('45')
    await dialog.getByRole('button', { name: 'שמור', exact: true }).click()
    await expect(dialog).toBeHidden()
    await expect(timeRanges(page)).toHaveText(['20:00–20:45', '20:45–21:30', '21:30–22:15'])

    // End-time mode across midnight shows both dates and splits the window evenly.
    await settings.click()
    await dialog.getByRole('button', { name: 'זמן סיום', exact: true }).click()
    await setTime(dialog, 0, '23:00')
    await setTime(dialog, 1, '02:00')
    await expect(dialog.getByText('15/01/2026', { exact: true })).toBeVisible()
    await expect(dialog.getByText('16/01/2026', { exact: true })).toBeVisible()
    await dialog.getByRole('button', { name: 'שמור', exact: true }).click()
    await expect(timeRanges(page)).toHaveText(['23:00–00:00', '00:00–01:00', '01:00–02:00'])

    // Cancel drops the draft.
    await settings.click()
    await setTime(dialog, 0, '21:00')
    await dialog.getByRole('button', { name: 'ביטול', exact: true }).click()
    await expect(dialog).toBeHidden()
    await expect(timeRanges(page)).toHaveText(['23:00–00:00', '00:00–01:00', '01:00–02:00'])
  })

  test('renaming, re-timing and adding a participant shape the created text', async ({
    page,
    user: _user,
  }) => {
    await seed(page, { groups: [group('מחלקה א', TRIO, 'g1')] })
    await toStep4(page, { end: '23:00' })
    const [first, second, third] = await readOrder(nameButtons(page, TRIO), 3)

    // A name tap opens an inline input (the second textbox, after the round name).
    await page.getByRole('button', { name: first, exact: true }).click()
    const rename = page.getByRole('textbox').nth(1)
    await expect(rename).toHaveValue(first)
    await rename.fill('יוני')
    await rename.press('Enter')
    await expect(page.getByRole('button', { name: 'יוני', exact: true })).toBeVisible()

    await page.getByRole('button', { name: '60′', exact: true }).first().click()
    await page.getByRole('spinbutton').fill('30')
    await page.getByRole('spinbutton').press('Enter')
    await expect(page.getByRole('button', { name: '30′', exact: true })).toBeVisible()
    await expect(timeRanges(page)).toHaveText(['20:00–20:30', '20:30–21:30', '21:30–22:30'])

    await page.getByPlaceholder('הוסף משתתף...').fill('זאב')
    await page.getByRole('button', { name: 'הוסף', exact: true }).click()
    await expect(timeRanges(page)).toHaveText([
      '20:00–20:30',
      '20:30–21:30',
      '21:30–22:30',
      '22:30–23:30',
    ])

    await page.getByRole('button', { name: 'צור לוח שמירה', exact: true }).click()
    await resultScheduleId(page)
    expect(await whatsAppText(page)).toBe(
      [
        '🔒 רשימת שמירה',
        '',
        '📍 עמדה 1',
        '20:00 יוני',
        `20:30 ${second}`,
        `21:30 ${third}`,
        '22:30 זאב',
      ].join('\n'),
    )
  })

  test('a random quote prefers an unused one; a collection pick is used and marked', async ({
    page,
    user,
    kv,
  }) => {
    const used: Citation = {
      id: 'c-used',
      text: 'אין דבר העומד בפני הרצון',
      author: 'ת. הרצל',
      usedInListIds: ['older-list'],
    }
    const fresh: Citation = {
      id: 'c-fresh',
      text: 'קום והתהלך בארץ',
      author: 'א. אבינו',
      usedInListIds: [],
    }
    await seed(page, { groups: [group('מחלקה א', TRIO, 'g1')], citations: [used, fresh] })
    await toStep4(page, { end: '23:00' })

    await page.getByRole('button', { name: 'ציטוט אקראי', exact: true }).click()
    await expect(page.getByText('״קום והתהלך בארץ״', { exact: true })).toBeVisible()
    await expect(page.getByText('— א. אבינו', { exact: true })).toBeVisible()
    // Only one unused quote, so the draw lands on it again and the card glows to show it ran.
    const glows = () =>
      page.evaluate(() => document.getAnimations().map((a) => a.effect!.getTiming().duration))
    expect(await glows()).not.toContain(700)
    await page.getByRole('button', { name: 'הגרל שוב', exact: true }).click()
    expect(await glows()).toContain(700)
    await expect(page.getByText('״קום והתהלך בארץ״', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'בחר מהאוסף', exact: true }).click()
    await page.getByRole('button', { name: 'פתח את האוסף', exact: true }).click()
    await expect(page).toHaveURL(/\/citations$/)
    await expect(page.getByRole('heading', { name: 'בחר ציטוט' })).toBeVisible()
    await page.getByRole('button', { name: /אין דבר העומד בפני הרצון/ }).click()

    await expectStep(page, 4)
    await expect(page.getByText('״אין דבר העומד בפני הרצון״', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'צור לוח שמירה', exact: true }).click()
    const id = await resultScheduleId(page)
    const lines = (await whatsAppText(page)).split('\n')
    expect(lines[lines.length - 1]).toBe('"אין דבר העומד בפני הרצון" (ת. הרצל)')
    await expect
      .poll(async () => (await kv.get<Citation>(`${user}:citations:c-used`))?.usedInListIds)
      .toEqual(['older-list', id])
  })

  test('Back from step 4 keeps the round name and quote', async ({ page, user: _user }) => {
    await seed(page, { groups: [group('מחלקה א', TRIO, 'g1')] })
    await toStep4(page, { end: '23:00' })
    await page.getByPlaceholder('רשימת שמירה').fill('סבב לילה')
    await page.getByPlaceholder('הוסף ציטוט...').fill('שומר ישראל')

    await back(page)
    await expectStep(page, 3)
    await next(page)
    await expectStep(page, 4)
    await expect(page.getByPlaceholder('רשימת שמירה')).toHaveValue('סבב לילה')
    await expect(page.getByPlaceholder('הוסף ציטוט...')).toHaveValue('שומר ישראל')
  })

  test('Create glows over the new list without blocking it; opening the list again does not', async ({
    page,
    user: _user,
  }) => {
    await seed(page, { groups: [group('מחלקה א', TRIO, 'g1')] })
    await toStep4(page, { end: '23:00' })
    // Counts every glow the page ever adds, so a slow run can't miss one that has already gone.
    await page.evaluate(() => {
      new MutationObserver((changes) => {
        for (const node of changes.flatMap((c) => [...c.addedNodes]))
          if (node instanceof Element && node.classList.contains('glow'))
            document.body.dataset.glows = String(Number(document.body.dataset.glows ?? 0) + 1)
      }).observe(document.body, { childList: true })
    })
    await page.getByRole('button', { name: 'צור לוח שמירה', exact: true }).click()
    await resultScheduleId(page)
    await page.getByRole('button', { name: 'חזרה לעריכה', exact: true }).click()
    await expectStep(page, 4)
    await page.goBack()
    await resultScheduleId(page)
    await expect(page.locator('body')).toHaveAttribute('data-glows', '1')
    await expect(page.locator('.glow')).toHaveCount(0)
  })

  test('Create is refused when every warrior was sent home in step 3', async ({
    page,
    user: _user,
  }) => {
    await seed(page, { groups: [group('מחלקה א', ['אבי', 'בני'], 'g1')] })
    await startWizard(page)
    await next(page)
    await setTime(page, 1, '22:00')
    await next(page)
    await expectStep(page, 3)
    const sendHome = page.getByRole('button', { name: 'הביתה', exact: true })
    await sendHome.first().click()
    await sendHome.first().click()
    await expect(page.getByText('גרור שומר לכאן', { exact: true })).toBeVisible()
    await next(page)

    await expectStep(page, 4)
    await expect(timeRanges(page)).toHaveCount(0)
    await page.getByRole('button', { name: 'צור לוח שמירה', exact: true }).click()
    await expect(page.getByText('יש להוסיף לפחות משתתף אחד', { exact: true })).toBeVisible()
    await expectStep(page, 4)
  })

  test('Back through every step keeps what each step set', async ({ page, user: _user }) => {
    await seed(page, { groups: [group('מחלקה א', TRIO, 'g1')] })
    await startWizard(page)
    await setStations(page, ['ש.ג', 'סיור'])
    await next(page)
    await expectStep(page, 2)
    await page.getByRole('button', { name: 'זמן קבוע לכל לוחם', exact: true }).click()
    await page.getByPlaceholder('למשל: 90').fill('45')
    await page.getByRole('combobox').selectOption({ label: 'עיגול למעלה ל-5 דקות' })
    await next(page)
    await expectStep(page, 3)
    const order = await readOrder(namesText(page, TRIO), 3)
    await next(page)
    await expectStep(page, 4)
    await expect(nameButtons(page, TRIO)).toHaveText(order)
    const ranges = ['20:00–20:45', '20:45–21:30', '20:00–20:45']
    await expect(timeRanges(page)).toHaveText(ranges)

    await back(page)
    await expectStep(page, 3)
    await expect(namesText(page, TRIO)).toHaveText(order)
    await back(page)
    await expectStep(page, 2)
    await expect(page.getByPlaceholder('למשל: 90')).toHaveValue('45')
    await expect(page.getByRole('combobox')).toHaveValue('round-up-5')
    await back(page)
    await expectStep(page, 1)
    await expect(page.getByPlaceholder('עמדה 1', { exact: true })).toHaveValue('ש.ג')
    await expect(page.getByPlaceholder('עמדה 2', { exact: true })).toHaveValue('סיור')

    await next(page)
    await expectStep(page, 2)
    await expect(page.getByPlaceholder('למשל: 90')).toHaveValue('45')
    await next(page)
    await next(page)
    await expectStep(page, 4)
    await expect(timeRanges(page)).toHaveText(ranges)
  })
})
