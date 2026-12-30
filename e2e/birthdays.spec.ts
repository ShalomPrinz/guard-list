import type { Page } from '@playwright/test'
import type { Birthday } from '../src/shared/types'
import { test, expect, seed, group, member } from './fixtures'

const born = (name: string, day: number, month: number, year?: number) => {
  const birthday: Birthday = { day, month, ...(year && { year }) }
  return member(name, { details: { birthday } })
}

/** Moves the clock and lets the app notice, as when the phone wakes up. */
async function wakeAt(page: Page, time: string) {
  await page.clock.setFixedTime(new Date(time))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
}

const rows = (page: Page) => page.getByRole('listitem')
const day = (page: Page, name: RegExp) => page.getByRole('button', { name })

test.beforeEach(async ({ page, user: _ }) => {
  await page.clock.setFixedTime(new Date('2026-12-30T10:00:00+02:00'))
})

test.describe('calendar', () => {
  const members = [
    born('דניאל', 30, 12, 2004),
    born('תמר', 8, 12),
    born('מאיה', 8, 12),
    born('נועה', 5, 1),
    born('ליאור', 29, 2),
    member('יונתן'),
  ]

  test('opens from the group on this month and lists its people by day', async ({ page }) => {
    await seed(page, { groups: [group('צוות', members, 'g1')] })
    await page.goto('/group/g1/edit')
    await page.getByRole('button', { name: 'ימי הולדת' }).click()

    await expect(page.getByRole('heading', { name: 'דצמבר 2026' })).toBeVisible()
    await expect(rows(page)).toHaveText(['תמר08/12', 'מאיה08/12', 'דניאלהיום'])
    await expect(day(page, /^30 בדצמבר, דניאל$/)).toHaveAttribute('aria-current', 'date')
    await expect(day(page, /^8 בדצמבר, תמר, מאיה$/)).toBeVisible()

    await page.getByRole('button', { name: 'חזרה', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'עריכת קבוצה' })).toBeVisible()
  })

  test('the arrows move over the turn of the year, and a reload stays on the month', async ({
    page,
  }) => {
    await seed(page, { groups: [group('צוות', members, 'g1')] })
    await page.goto('/group/g1/birthdays')
    await page.getByRole('button', { name: 'חודש הבא' }).click()
    await expect(page.getByRole('heading', { name: 'ינואר 2027' })).toBeVisible()
    await expect(rows(page)).toHaveText(['נועה05/01'])

    // 2027 has no 29 February, so that birthday is kept on the 28th
    await page.getByRole('button', { name: 'חודש הבא' }).click()
    await page.reload()
    await expect(page.getByRole('heading', { name: 'פברואר 2027' })).toBeVisible()
    await expect(rows(page)).toHaveText(['ליאור29/02'])
    await expect(day(page, /^28 בפברואר, ליאור$/)).toBeVisible()

    await page.getByRole('button', { name: 'חודש הבא' }).click()
    await expect(page.getByText('אין ימי הולדת במרץ')).toBeVisible()
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'חודש קודם' }).click()
    await expect(page.getByRole('heading', { name: 'דצמבר 2026' })).toBeVisible()
  })

  test('follows the day while it stays open', async ({ page }) => {
    await seed(page, { groups: [group('צוות', members, 'g1')] })
    await page.goto('/group/g1/birthdays')
    await expect(rows(page).last()).toHaveText('דניאלהיום')
    await wakeAt(page, '2026-12-31T00:01:00+02:00')
    await expect(rows(page).last()).toHaveText('דניאל30/12')
    await wakeAt(page, '2027-01-05T08:00:00+02:00')
    await expect(page.getByRole('heading', { name: 'ינואר 2027' })).toBeVisible()
    await expect(rows(page)).toHaveText(['נועההיום'])
  })

  test('a day points at its people, below the edge too', async ({ page }) => {
    const many = Array.from({ length: 14 }, (_, i) => born(`חבר ${i + 1}`, i + 1, 12))
    await seed(page, { groups: [group('צוות', many, 'g1')] })
    await page.goto('/group/g1/birthdays')
    const last = rows(page).filter({ hasText: 'חבר 14' })
    await expect(last).toBeAttached()
    await expect(last).not.toBeInViewport()
    await day(page, /^14 בדצמבר/).click()
    await expect(last).toBeInViewport({ ratio: 1 })
  })

  test('a person opens in the group, in view, and going back returns to the month', async ({
    page,
  }) => {
    const others = Array.from({ length: 20 }, (_, i) => `חבר ${i + 1}`)
    await seed(page, { groups: [group('צוות', [...others, born('נועה', 5, 1)], 'g1')] })
    await page.goto('/group/g1/birthdays')
    await page.getByRole('button', { name: 'חודש הבא' }).click()
    await page.getByRole('button', { name: /^נועה/ }).click()
    await expect(page.getByRole('heading', { name: 'עריכת קבוצה' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'נועה', expanded: true })).toBeInViewport()
    await expect(page.getByText('05/01')).toBeInViewport()
    await page.goBack()
    await expect(page.getByRole('heading', { name: 'ינואר 2027' })).toBeVisible()
  })

  test('says how to start when no one has a birthday', async ({ page }) => {
    await seed(page, { groups: [group('צוות', ['אבי'], 'g1')] })
    await page.goto('/group/g1/birthdays')
    await expect(page.getByText('אין עדיין ימי הולדת')).toBeVisible()
    await expect(page.getByRole('button', { name: 'חודש הבא' })).toBeHidden()
  })
})

test.describe('home row', () => {
  test('shows one person from 7 days before until the day itself', async ({ page }) => {
    await seed(page, { groups: [group('צוות', [born('נועה', 7, 1), member('אבי')], 'g1')] })
    await expect(page.getByRole('heading', { name: 'קבוצות שמורות' })).toBeVisible()
    const row = page.getByRole('button', { name: /יום ההולדת של נועה/ })
    await expect(row).toBeHidden()

    await wakeAt(page, '2026-12-31T08:00:00+02:00')
    await expect(row).toContainText('בעוד 7 ימים · 07/01')
    await wakeAt(page, '2027-01-06T08:00:00+02:00')
    await expect(row).toContainText('מחר')
    await wakeAt(page, '2027-01-07T08:00:00+02:00')
    await expect(row).toContainText('היום יום ההולדת של נועה')
    await row.click()
    await expect(page.getByRole('button', { name: 'נועה', expanded: true })).toBeVisible()
    await page.goBack()
    await wakeAt(page, '2027-01-08T00:01:00+02:00')
    await expect(row).toBeHidden()
  })

  test('folds several people of two groups into one row that opens in place', async ({ page }) => {
    await seed(page, {
      groups: [
        group('מחלקה 1', [born('נועה', 5, 1), born('דניאל', 30, 12)], 'g1'),
        group('מחלקה 2', [born('איתי', 31, 12)], 'g2'),
      ],
    })
    const row = page.getByRole('button', { name: /3 ימי הולדת קרובים/ })
    await expect(row).toContainText('דניאל היום, איתי מחר, נועה בעוד 6 ימים')
    await expect(row).toHaveAttribute('aria-expanded', 'false')
    await row.click()
    const people = page.getByRole('listitem').filter({ hasText: /היום|מחר|בעוד/ })
    await expect(people).toHaveText([
      'דניאלמחלקה 1היום',
      'איתימחלקה 2מחר',
      'נועהמחלקה 1בעוד 6 ימים',
    ])
    await row.click()
    await expect(people).toHaveCount(0)
    await row.click()
    await people.filter({ hasText: 'איתי' }).getByRole('button').click()
    await expect(page).toHaveURL(/\/group\/g2\/edit/)
    await expect(page.getByRole('button', { name: 'איתי', expanded: true })).toBeVisible()
  })
})
