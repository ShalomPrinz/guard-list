import type { Page } from '@playwright/test'
import { test, expect, seed, group } from './fixtures'
import { schedule, waitForStartupSync } from './helpers/home'

// History rows are the only list items that mention עמדות; group rows say חברים.
const historyRows = (page: Page) => page.getByRole('listitem').filter({ hasText: 'עמדות' })

test.describe('history', () => {
  test('lists schedules newest first with name, date and station count, 5 until loading more', async ({
    page,
    user: _,
  }) => {
    const schedules = [1, 2, 3, 4, 5, 6, 7].map((day) =>
      schedule(
        `s${day}`,
        day === 1 ? '' : `רשימה ${day}`,
        'g1',
        day,
        day % 2 ? ['ש״ג'] : ['ש״ג', 'מגדל'],
      ),
    )
    await seed(page, { groups: [group('צוות', ['אורי'], 'g1')], schedules })

    const rows = historyRows(page)
    await expect(rows).toHaveCount(5)
    await expect(rows).toContainText(['רשימה 7', 'רשימה 6', 'רשימה 5', 'רשימה 4', 'רשימה 3'])
    await expect(rows.nth(0)).toContainText('07/01/2026 20:30 · 1 עמדות')
    await expect(rows.nth(1)).toContainText('06/01/2026 20:30 · 2 עמדות')

    await page.getByRole('button', { name: 'טען רשימות ישנות' }).click()
    await expect(rows).toHaveCount(7)
    await expect(page.getByRole('button', { name: 'טען רשימות ישנות' })).toBeHidden()
    await expect(rows.nth(5)).toContainText('רשימה 2')
    await expect(rows.nth(6)).toContainText('ללא שם')
  })

  test('opening a schedule shows its result', async ({ page, user: _ }) => {
    await seed(page, {
      groups: [group('צוות', ['אורי'], 'g1')],
      schedules: [schedule('s1', 'ערב', 'g1', 10)],
    })
    await page.getByText('ערב', { exact: true }).click()
    await expect(page).toHaveURL(/\/schedule\/s1\/result$/)
    await expect(page.locator('pre')).toContainText('🔒 ערב')
    await expect(page.locator('pre')).toContainText('20:00 אורי')
  })

  test('deleting a schedule asks first and removes its backup', async ({ page, kv, user }) => {
    const s = schedule('s1', 'ערב', 'g1', 10)
    await seed(page, { groups: [group('צוות', ['אורי'], 'g1')], schedules: [s] })
    await waitForStartupSync(page)
    await kv.put(`${user}:schedules:g1:s1`, s)

    await historyRows(page).getByRole('button', { name: 'מחיקה' }).click()
    await expect(page.getByRole('dialog')).toContainText('למחוק את "ערב"?')
    await page.getByRole('dialog').getByRole('button', { name: 'ביטול' }).click()
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect(historyRows(page)).toHaveCount(1)

    await historyRows(page).getByRole('button', { name: 'מחיקה' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'מחיקה' }).click()
    await expect(historyRows(page)).toHaveCount(0)
    await expect(page.getByText('אין לוחות שמירה עדיין.')).toBeVisible()
    await expect.poll(() => kv.get(`${user}:schedules:g1:s1`)).toBeNull()
  })

  test('deleting the latest schedule brings the next one into its place', async ({
    page,
    user: _,
  }) => {
    const schedules = [1, 2, 3, 4, 5, 6, 7].map((day) =>
      schedule(`s${day}`, `רשימה ${day}`, 'g1', day),
    )
    await seed(page, { groups: [group('צוות', ['אורי'], 'g1')], schedules })
    const rows = historyRows(page)

    await rows.first().getByRole('button', { name: 'מחיקה' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'מחיקה' }).click()
    await expect(rows).toHaveCount(5)
    await expect(rows).toContainText(['רשימה 6', 'רשימה 5', 'רשימה 4', 'רשימה 3', 'רשימה 2'])

    await rows.nth(2).getByRole('button', { name: 'מחיקה' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'מחיקה' }).click()
    await expect(rows).toContainText(['רשימה 6', 'רשימה 5', 'רשימה 3', 'רשימה 2', 'רשימה 1'])
    await rows
      .first()
      .getByRole('button', { name: /רשימה 6/ })
      .click()
    await expect(page).toHaveURL(/\/schedule\/s6\/result$/)
  })
})

test('deleting a group asks first, removes its backup, and the last one returns to welcome', async ({
  page,
  kv,
  user,
}) => {
  const first = group('מחלקה 1', ['אבי'], 'g1')
  await seed(page, { groups: [first, group('מחלקה 2', ['בני'], 'g2')] })
  await waitForStartupSync(page)
  await kv.put(`${user}:groups:g1`, first)
  const row = (name: string) => page.getByRole('listitem').filter({ hasText: name })

  await row('מחלקה 1').getByRole('button', { name: 'מחיקה' }).click()
  await expect(page.getByRole('dialog')).toContainText('למחוק את "מחלקה 1"?')
  await page.getByRole('dialog').getByRole('button', { name: 'ביטול' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(row('מחלקה 1')).toBeVisible()

  await row('מחלקה 1').getByRole('button', { name: 'מחיקה' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'מחיקה' }).click()
  await expect(row('מחלקה 1')).toBeHidden()
  await expect(row('מחלקה 2')).toBeVisible()
  await expect.poll(() => kv.get(`${user}:groups:g1`)).toBeNull()

  await row('מחלקה 2').getByRole('button', { name: 'מחיקה' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'מחיקה' }).click()
  await expect(page.getByText('ברוך הבא! כדי להתחיל, צור קבוצת לוחמים שמורה')).toBeVisible()
})

test.describe('navigation', () => {
  const routes: [RegExp, RegExp][] = [
    [/צור לוח שמירה/, /\/schedule\/new\/step1$/],
    [/רשימה קצרה/, /\/short-list\/step1\/g1$/],
    [/כיתת כוננות/, /\/standby$/],
    [/סטטיסטיקות/, /\/statistics$/],
    [/ציטוטים/, /\/citations$/],
  ]
  for (const [button, url] of routes) {
    test(`home button ${button.source} opens its screen`, async ({ page, user: _ }) => {
      await seed(page, { groups: [group('צוות', ['אורי'], 'g1')] })
      await page.getByRole('button', { name: button }).click()
      await expect(page).toHaveURL(url)
    })
  }

  test('a group card opens its edit screen', async ({ page, user: _ }) => {
    await seed(page, { groups: [group('צוות', ['אורי'], 'g1')] })
    await page.getByText('צוות', { exact: true }).click()
    await expect(page).toHaveURL(/\/group\/g1\/edit$/)
    await expect(page.getByRole('heading', { name: 'עריכת קבוצה' })).toBeVisible()
  })
})
