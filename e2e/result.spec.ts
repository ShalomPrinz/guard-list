import { test, expect, seed, group, member } from './fixtures'
import type { Schedule } from '../src/shared/types'
import {
  NIGHT_TEXT,
  back,
  drag,
  expectStep,
  namesText,
  next,
  nightSchedule,
  readOrder,
  resultScheduleId,
  setStations,
  setTime,
  startHours,
  startWizard,
  whatsAppText,
} from './helpers/wizard'

const SQUAD = ['אבי', 'בני', 'גדי', 'דני']

test('a created round shows its WhatsApp text, is listed on home and is backed up', async ({
  page,
  user,
  kv,
}) => {
  await seed(page, { groups: [group('מחלקה א', SQUAD, 'g1')] })
  await startWizard(page)
  await setStations(page, ['ש.ג', 'סיור'])
  await next(page)
  await setTime(page, 0, '22:00')
  await setTime(page, 1, '02:00')
  await next(page)
  await expectStep(page, 3)
  const [a, b, c, d] = await readOrder(namesText(page, SQUAD), 4)
  await expect(startHours(page)).toHaveText(['22:00', '00:00', '22:00', '00:00'])
  await next(page)
  await expectStep(page, 4)

  await page.getByPlaceholder('רשימת שמירה').fill('סבב לילה')
  await page.getByPlaceholder('הוסף ציטוט...').fill('שומר ישראל')
  const author = page.getByPlaceholder('שם המחבר...')
  await author.fill('יוסי ישראלי')
  await author.press('Tab')
  await expect(author).toHaveValue('י. ישראלי')
  await page.getByRole('button', { name: 'צור לוח שמירה', exact: true }).click()

  const id = await resultScheduleId(page)
  await expect(page.getByRole('button', { name: 'סבב לילה', exact: true })).toBeVisible()
  await expect(page.getByText('15/01/2026', { exact: true })).toBeVisible()
  expect(await whatsAppText(page)).toBe(
    [
      '🔒 סבב לילה',
      '',
      '📍 ש.ג',
      `22:00 ${a}`,
      `00:00 ${b}`,
      '',
      '📍 סיור',
      `22:00 ${c}`,
      `00:00 ${d}`,
      '',
      '"שומר ישראל" (י. ישראלי)',
    ].join('\n'),
  )

  // The backup carries each shift's own date: the second shift starts after midnight.
  const shifts = (first: string, second: string) => [
    { name: first, startTime: '22:00', endTime: '00:00', date: '2026-01-15', durationMinutes: 120 },
    {
      name: second,
      startTime: '00:00',
      endTime: '02:00',
      date: '2026-01-16',
      durationMinutes: 120,
    },
  ]
  await expect
    .poll(() => kv.get<Schedule>(`${user}:schedules:g1:${id}`))
    .toMatchObject({
      id,
      name: 'סבב לילה',
      groupId: 'g1',
      date: '2026-01-15',
      quote: 'שומר ישראל',
      quoteAuthor: 'י. ישראלי',
      stations: [
        { stationName: 'ש.ג', participants: shifts(a, b) },
        { stationName: 'סיור', participants: shifts(c, d) },
      ],
    })

  await page.getByRole('button', { name: 'חזרה לדף הבית', exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
  const card = page.getByRole('listitem').filter({ hasText: 'סבב לילה' })
  await expect(card).toContainText('היום 20:00 · 2 עמדות')

  // The manual quote was saved to the collection (its switch is on by default).
  await page.getByRole('button', { name: 'ציטוטים', exact: true }).click()
  await expect(page.getByText('שומר ישראל', { exact: true })).toBeVisible()
  await page.goBack()
  await card.click()
  await expect(page).toHaveURL(new RegExp(`/schedule/${id}/result$`))
})

test.describe('result screen of a saved round', () => {
  test.beforeEach(async ({ page, user: _user }) => {
    await seed(page, {
      groups: [group('מחלקה א', SQUAD, 'g1')],
      schedules: [nightSchedule('g1')],
    })
    await page.goto('/schedule/s-night/result')
  })

  test('copies the exact text and shares it through wa.me', async ({ page, context }) => {
    expect(await whatsAppText(page)).toBe(NIGHT_TEXT)

    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.getByRole('button', { name: 'העתק', exact: true }).click()
    await expect(page.getByRole('button', { name: 'הועתק!', exact: true })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(NIGHT_TEXT)
    await expect(page.getByRole('button', { name: 'העתק', exact: true })).toBeVisible()

    // The share button opens wa.me in a new tab; answer it locally instead of hitting the network.
    await context.route(/^https:\/\/wa\.me\//, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<p>wa</p>' }),
    )
    const popupOpened = page.waitForEvent('popup')
    await page.getByRole('button', { name: 'שלח בוואצאפ', exact: true }).click()
    const popup = await popupOpened
    await popup.waitForLoadState()
    const url = new URL(popup.url())
    expect(url.origin + url.pathname).toBe('https://wa.me/')
    expect(url.searchParams.get('text')).toBe(NIGHT_TEXT)
  })

  test('an inline text edit is kept and backed up until reverted', async ({ page, user, kv }) => {
    const key = `${user}:schedules:g1:s-night`
    const edited = '🔒 סבב לילה\n\nאבי ובני בש.ג'
    const editor = page.getByRole('textbox')

    // Cancel drops the draft.
    await page.getByRole('button', { name: 'ערוך טקסט', exact: true }).click()
    await expect(editor).toHaveValue(NIGHT_TEXT)
    await editor.fill('טיוטה')
    await page.getByRole('button', { name: 'בטל', exact: true }).click()
    expect(await whatsAppText(page)).toBe(NIGHT_TEXT)

    await page.getByRole('button', { name: 'ערוך טקסט', exact: true }).click()
    await editor.fill(edited)
    await page.getByRole('button', { name: 'אשר', exact: true }).click()
    expect(await whatsAppText(page)).toBe(edited)
    await expect.poll(async () => (await kv.get<Schedule>(key))?.customWhatsAppText).toBe(edited)

    // The edit survives a reload, then the original comes back on request.
    await page.reload()
    expect(await whatsAppText(page)).toBe(edited)
    const revert = page.getByRole('button', { name: 'חזור לטקסט המקורי', exact: true })
    await revert.click()
    expect(await whatsAppText(page)).toBe(NIGHT_TEXT)
    await expect(revert).toBeHidden()
    await expect
      .poll(async () => {
        const saved = await kv.get<Schedule>(key)
        return saved !== null && !('customWhatsAppText' in saved)
      })
      .toBe(true)
  })

  test('the round name is renamed from its title', async ({ page, user, kv }) => {
    await page.getByRole('button', { name: 'סבב לילה', exact: true }).click()
    const title = page.getByRole('textbox')
    await expect(title).toHaveValue('סבב לילה')
    await title.fill('סבב בוקר')
    await title.press('Enter')

    await expect(page.getByRole('button', { name: 'סבב בוקר', exact: true })).toBeVisible()
    expect((await whatsAppText(page)).split('\n')[0]).toBe('🔒 סבב בוקר')
    await expect
      .poll(async () => (await kv.get<Schedule>(`${user}:schedules:g1:s-night`))?.name)
      .toBe('סבב בוקר')
  })
})

test('back to editing asks before dropping a custom text, then re-saves over the same round', async ({
  page,
  user,
  kv,
}) => {
  await seed(page, {
    groups: [group('מחלקה א', SQUAD, 'g1')],
    schedules: [nightSchedule('g1', { customWhatsAppText: 'טקסט שנערך' })],
  })
  await page.goto('/schedule/s-night/result')
  expect(await whatsAppText(page)).toBe('טקסט שנערך')

  const backToEdit = page.getByRole('button', { name: 'חזרה לעריכה', exact: true })
  const dialog = page.getByRole('dialog')
  await backToEdit.click()
  await expect(dialog.getByRole('heading', { name: 'עריכת רשימה שנערכה ידנית' })).toBeVisible()
  await dialog.getByRole('button', { name: 'אני רוצה להישאר עם הטקסט שערכתי', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(/\/schedule\/s-night\/result$/)
  expect(await whatsAppText(page)).toBe('טקסט שנערך')

  await backToEdit.click()
  await dialog
    .getByRole('button', { name: 'מעדיף למחוק את השינויים שלי ולערוך את הרשימה', exact: true })
    .click()

  // Step 4 is rebuilt from the saved round.
  await expectStep(page, 4)
  await expect(page.getByPlaceholder('רשימת שמירה')).toHaveValue('סבב לילה')
  await expect(page.getByPlaceholder('הוסף ציטוט...')).toHaveValue('שומר ישראל')
  await back(page)
  await expect(namesText(page, SQUAD)).toHaveText(SQUAD)
  await expect(startHours(page)).toHaveText(['22:00', '00:00', '22:00', '00:00'])
  await next(page)

  await page.getByRole('button', { name: 'צור לוח שמירה', exact: true }).click()
  await expect(page).toHaveURL(/\/schedule\/s-night\/result$/)
  expect(await whatsAppText(page)).toBe(NIGHT_TEXT)
  await expect
    .poll(async () => {
      const saved = await kv.get<Schedule>(`${user}:schedules:g1:s-night`)
      return saved !== null && !('customWhatsAppText' in saved)
    })
    .toBe(true)

  await page.getByRole('button', { name: 'חזרה לדף הבית', exact: true }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'סבב לילה' })).toHaveCount(1)
})

test('a warrior who was left out is counted above the text, and is swapped in from step 3', async ({
  page,
  user: _user,
}) => {
  const away = member('נועם', { availability: 'home' })
  await seed(page, {
    groups: [group('מחלקה א', [...SQUAD, 'הדס', 'ורד', away], 'g1')],
    schedules: [nightSchedule('g1')],
  })
  await page.goto('/schedule/s-night/result')
  await expect(page.getByText('להחליף מישהו? · יש 2 לא משובצים', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'חזרה לעריכה', exact: true }).click()
  await back(page)
  await expectStep(page, 3)

  // Out goes the first one, and in his place, dragged from the waiting ones, comes הדס.
  await page.getByRole('button', { name: 'הסר', exact: true }).first().click()
  const waiting = page.getByRole('button', { name: 'גרור לא משובץ', exact: true })
  await drag(page, waiting.first(), page.getByRole('button', { name: 'גרור', exact: true }).first())
  await expect(startHours(page)).toHaveText(['22:00', '00:00', '22:00', '00:00'])
  await next(page)
  await page.getByRole('button', { name: 'צור לוח שמירה', exact: true }).click()
  await expect(page).toHaveURL(/\/schedule\/s-night\/result$/)
  expect(await whatsAppText(page)).toBe(NIGHT_TEXT.replace('אבי', 'הדס'))
})

test('an unknown round offers the way home', async ({ page, user: _user }) => {
  await page.goto('/schedule/missing/result')
  await expect(page.getByText('לוח שמירה לא נמצא.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'לדף הבית', exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
})

test('back to editing blocks Create while every group member is home, saving nothing', async ({
  page,
  user,
  kv,
}) => {
  await seed(page, {
    groups: [
      group(
        'מחלקה א',
        SQUAD.map((name) => member(name, { availability: 'home' })),
        'g1',
      ),
    ],
    schedules: [nightSchedule('g1')],
  })
  await page.goto('/schedule/s-night/result')
  await page.getByRole('button', { name: 'חזרה לעריכה', exact: true }).click()
  await expectStep(page, 4)

  await page.getByPlaceholder('רשימת שמירה').fill('שם חדש')
  await page.getByRole('button', { name: 'צור לוח שמירה', exact: true }).click()

  await expect(
    page.getByText('כל חברי הקבוצה מסומנים כ"בית". יש לסמן לפחות חבר אחד כ"בסיס".'),
  ).toBeVisible()
  await expect(page).toHaveURL(/\/schedule\/new\/step4$/)
  const saved = await kv.get<Schedule>(`${user}:schedules:g1:s-night`)
  expect(saved === null || saved.name === 'סבב לילה').toBe(true)
  const stored = await page.evaluate(() => localStorage.getItem('schedules'))
  expect(stored).toContain('סבב לילה')
  expect(stored).not.toContain('שם חדש')
})
