import { test, expect, seed, group } from './fixtures'
import { GROUP_ID, schedule, station, expectWhatsApp } from './helpers/rounds'

const members = ['אבי', 'בני', 'גדי', 'דני', 'הדס']

const roundA = schedule(
  's-a',
  'סבב א',
  [
    station('st-gate', 'ש.ג', [
      ['20:00', '21:00', 'אבי'],
      ['21:00', '22:00', 'בני'],
    ]),
    station('st-patrol', 'סיור', [['20:00', '22:00', 'גדי']]),
  ],
  { createdAt: '2026-01-15T10:00:00.000Z', quote: 'שומרים על הבסיס', quoteAuthor: 'א. כהן' },
)

const roundB = schedule(
  's-b',
  'סבב ב',
  [
    station('st-gate', 'ש.ג', [['18:00', '19:00', 'דני']]),
    station('st-kitchen', 'מטבח', [['18:00', '19:00', 'הדס']]),
  ],
  { createdAt: '2026-01-15T12:00:00.000Z', quote: 'ציטוט של הסבב המאוחר' },
)

const roundC = schedule('s-c', 'סבב ג', [station('st-gate', 'ש.ג', [['10:00', '11:00', 'אבי']])], {
  createdAt: '2026-01-15T11:00:00.000Z',
})

test.describe('unite lists', () => {
  test('the picker lists the other lists newest first and unites the chosen one', async ({
    page,
    context,
    user: _user,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await seed(page, {
      groups: [group('מחלקה', members, GROUP_ID)],
      schedules: [roundA, roundB, roundC],
    })

    await page.goto('/schedule/s-b/result')
    await page.getByRole('button', { name: '🔗 איחוד רשימות' }).click()
    await expect(page).toHaveURL(/\/schedule\/s-b\/unite-picker$/)
    await expect(page.getByRole('heading', { name: 'בחר רשימה לאיחוד' })).toBeVisible()

    const candidates = page.getByRole('button', { name: /עמדות/ })
    await expect(candidates).toHaveText([/^סבב ג.*1 עמדות$/, /^סבב א.*2 עמדות$/])

    const search = page.getByPlaceholder('חיפוש לפי שם סבב...')
    await search.fill('ג')
    await expect(candidates).toHaveText([/^סבב ג/])
    await search.fill('אין כזה')
    await expect(page.getByText('לא נמצאו רשימות.')).toBeVisible()
    await search.fill('')
    await expect(candidates).toHaveCount(2)

    await candidates.filter({ hasText: 'סבב א' }).click()
    await expect(page).toHaveURL(/\/schedule\/s-b\/unite\/s-a$/)
    // Name and quote come from the earlier-created list; each station merges by time and
    // a station only the later list has comes last.
    await expect(page.getByRole('heading', { name: '🔒 סבב א' })).toBeVisible()
    await expect(page.getByText('רשימה מאוחדת')).toBeVisible()
    const united = [
      '🔒 סבב א',
      '',
      '📍 ש.ג',
      '18:00 דני',
      '20:00 אבי',
      '21:00 בני',
      '',
      '📍 סיור',
      '20:00 גדי',
      '',
      '📍 מטבח',
      '18:00 הדס',
      '',
      '"שומרים על הבסיס" (א. כהן)',
    ].join('\n')
    await expectWhatsApp(page, united)

    // The edited text is what gets copied, until the original is restored.
    await page.getByRole('button', { name: 'ערוך טקסט' }).click()
    await page.getByRole('textbox').fill('רשימה מאוחדת ערוכה')
    await page.getByRole('button', { name: 'אשר', exact: true }).click()
    await expectWhatsApp(page, 'רשימה מאוחדת ערוכה')
    await page.getByRole('button', { name: '📋 העתק לוואצאפ' }).click()
    await expect(page.getByRole('button', { name: '✓ הועתק!' })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('רשימה מאוחדת ערוכה')
    await page.getByRole('button', { name: '↩ חזור לטקסט המקורי' }).click()
    await expectWhatsApp(page, united)

    // The united list is never saved: an edit is gone after a reload.
    await page.getByRole('button', { name: 'ערוך טקסט' }).click()
    await page.getByRole('textbox').fill('לא נשמר')
    await page.getByRole('button', { name: 'אשר', exact: true }).click()
    await expectWhatsApp(page, 'לא נשמר')
    await page.reload()
    await expectWhatsApp(page, united)
  })

  test('a continued round offers its previous list or another one', async ({
    page,
    user: _user,
  }) => {
    await seed(page, {
      groups: [group('מחלקה', members, GROUP_ID)],
      schedules: [roundA, { ...roundB, parentScheduleId: 's-a' }],
    })

    await page.goto('/schedule/s-b/result')
    const unite = page.getByRole('button', { name: '🔗 איחוד רשימות' })
    const dialog = page.getByRole('dialog')
    await unite.click()
    await expect(dialog.getByRole('heading', { name: 'בחר רשימה לאיחוד' })).toBeVisible()
    await dialog.getByRole('button', { name: 'ביטול' }).click()
    await expect(dialog).toBeHidden()

    await unite.click()
    await dialog.getByRole('button', { name: 'איחוד עם רשימה אחרת' }).click()
    await expect(page).toHaveURL(/\/schedule\/s-b\/unite-picker$/)
    await expect(page.getByRole('button', { name: /עמדות/ })).toHaveText([/^סבב א/])
  })
})
