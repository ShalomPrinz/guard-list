import type { Citation } from '../src/shared/types'
import { test, expect, seed, group } from './fixtures'
import { GROUP_ID, createShortList } from './helpers/rounds'
import { waitForStartupSync } from './helpers/home'

// The screens write hours with a Hebrew geresh (U+05F3) and minutes with a prime (U+2032).
const H = 'ש\u05F3'
const MIN = '\u2032'

test.describe('statistics', () => {
  test('totals per participant, newest data from created lists, and a participant history', async ({
    page,
    user,
    kv,
  }) => {
    const names = ['אבי', 'בני', 'גדי', 'דני']
    await seed(page, { groups: [group('מחלקה', names, GROUP_ID)] })
    // Everyone guards 60 minutes, then two of them another 45.
    await createShortList(page, { stations: 2, perStation: 2, minutesPerWarrior: 60 })
    await createShortList(page, { stations: 1, perStation: 2, minutesPerWarrior: 45 })

    await page.goto('/')
    await page.getByRole('button', { name: 'סטטיסטיקות' }).click()
    await expect(page).toHaveURL(/\/statistics$/)
    await expect(page.getByRole('heading', { name: 'סטטיסטיקות' })).toBeVisible()

    // Rows sort by total guard time, most first.
    await expect(page.getByText(new RegExp(`^1${H}( 45${MIN})?$`))).toHaveText([
      `1${H} 45${MIN}`,
      `1${H} 45${MIN}`,
      `1${H}`,
      `1${H}`,
    ])
    await expect(page.getByText(/^[12]$/)).toHaveText(['2', '2', '1', '1'])
    const rowNames = page.getByText(new RegExp(`^(${names.join('|')})$`))
    await expect(rowNames).toHaveCount(4)
    const top = (await rowNames.first().textContent())!

    await expect
      .poll(() => kv.get(`${user}:statistics:${top}`))
      .toMatchObject({ totalShifts: 2, totalMinutes: 105 })

    await page.getByRole('button', { name: 'היסטוריה' }).first().click()
    await expect(page).toHaveURL(new RegExp(`/statistics/${encodeURIComponent(top)}$`))
    await expect(page.getByRole('heading', { name: top, exact: true })).toBeVisible()
    await expect(page.getByText('2 משמרות · 1 ש\u05F3 45 דק\u05F3')).toBeVisible()
    await expect(page.getByText(/^\d\d:\d\d – \d\d:\d\d$/)).toHaveCount(2)
    await expect(page.getByText('45 דק\u05F3', { exact: true })).toBeVisible()
    await expect(page.getByText('1 ש\u05F3', { exact: true })).toBeVisible()
    await expect(page.getByText('15/01/2026', { exact: true })).toHaveCount(2)

    await page.getByRole('button', { name: 'חזרה', exact: true }).click()
    await expect(page).toHaveURL(/\/statistics$/)
    await page.getByRole('button', { name: 'איפוס כל הסטטיסטיקות' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'איפוס', exact: true }).click()
    await expect(
      page.getByText('אין נתונים עדיין. צור לוח שמירה כדי לצבור סטטיסטיקות.'),
    ).toBeVisible()
  })

  test('a reset made with no connection clears the backup too at the next start', async ({
    page,
    user,
    kv,
  }) => {
    await seed(page, { groups: [group('מחלקה', ['אבי', 'בני'], GROUP_ID)] })
    await createShortList(page, { stations: 1, perStation: 2, minutesPerWarrior: 60 })
    const key = `${user}:statistics:אבי`
    // Someone only the cloud still remembers.
    const cloudOnly = `${user}:statistics:ותיק`
    await kv.put(cloudOnly, { totalShifts: 1, totalMinutes: 60, history: [] })
    await expect.poll(() => kv.get(key)).not.toBeNull()

    await page.goto('/statistics')
    await waitForStartupSync(page)
    await page.route('**/api/kv', (route) => route.abort())
    await page.getByRole('button', { name: 'איפוס כל הסטטיסטיקות' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'איפוס', exact: true }).click()
    await expect(page.getByText(/^אין נתונים עדיין/)).toBeVisible()
    expect(await kv.get(key)).not.toBeNull()

    await page.unroute('**/api/kv')
    await page.reload()
    await expect.poll(() => kv.get(key)).toBeNull()
    await expect.poll(() => kv.get(cloudOnly)).toBeNull()
    await expect(page.getByText(/^אין נתונים עדיין/)).toBeVisible()
  })

  test('the citations tab counts each warrior’s citations in the collection and in use', async ({
    page,
    user: _user,
  }) => {
    const citations: Citation[] = [
      { id: 'c1', text: 'ציטוט ראשון', author: 'י. לוי', usedInListIds: ['s1'] },
      { id: 'c2', text: 'ציטוט שני', author: 'י. לוי', usedInListIds: [] },
      { id: 'c3', text: 'ציטוט של מישהו אחר', author: 'מ. אחר', usedInListIds: [] },
    ]
    await seed(page, { groups: [group('מחלקה', ['יוסי לוי', 'דנה'], GROUP_ID)], citations })
    await page.goto('/statistics')

    await page.getByRole('button', { name: 'ציטוטים', exact: true }).click()
    const row = page.getByRole('listitem').filter({ hasText: 'יוסי לוי' })
    await expect(row.getByText('2', { exact: true })).toBeVisible()
    await expect(row.getByText('1', { exact: true })).toBeVisible()
    await expect(page.getByText('דנה')).toHaveCount(0)
  })
})
