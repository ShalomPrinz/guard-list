import type { Locator, Page } from '@playwright/test'
import { test, expect, seed, group } from './fixtures'
import { schedule } from './helpers/home'

async function seedOneOfEach(page: Page): Promise<void> {
  await seed(page, {
    groups: [group('צוות', ['אורי', 'דני'], 'g1')],
    schedules: [schedule('s1', 'ערב', 'g1', 10)],
  })
}

/** The element's top and bottom edges as fractions of the visible screen's height. */
async function edges(page: Page, element: Locator): Promise<{ top: number; bottom: number }> {
  const box = await element.boundingBox()
  const height = page.viewportSize()?.height
  if (!box || !height) throw new Error('edges: element not visible')
  return { top: box.y / height, bottom: (box.y + box.height) / height }
}

for (const { name, path, button } of [
  { name: 'step 1', path: '/schedule/new/step1', button: 'הבא' },
  { name: 'the name draw', path: '/short-list/step1/g1', button: 'רשימת שמירה' },
  { name: 'continue round', path: '/schedule/s1/continue', button: 'התחל סבב' },
  { name: 'commanders', path: '/group/g1/commanders', button: 'סיום' },
  { name: 'the result', path: '/schedule/s1/result', button: 'שלח בוואצאפ' },
  { name: 'citations', path: '/citations', button: 'הוסף ציטוט' },
]) {
  test(`the action bar of ${name} sits at the bottom of the screen`, async ({ page, user: _ }) => {
    await seedOneOfEach(page)
    await page.goto(path)
    const action = page.getByRole('button', { name: button, exact: true })
    await expect(action).toBeVisible()
    await expect.poll(async () => (await edges(page, action)).bottom).toBeGreaterThan(0.97)
  })
}

test('the citation form covers the whole screen', async ({ page, user: _ }) => {
  await seedOneOfEach(page)
  await page.goto('/citations')
  await page.getByRole('button', { name: 'הוסף ציטוט' }).click()
  const form = page.getByRole('dialog')
  await expect.poll(() => edges(page, form)).toEqual({ top: 0, bottom: 1 })
  const save = form.getByRole('button', { name: 'שמור' })
  expect((await edges(page, save)).bottom).toBeGreaterThan(0.97)
  // Above the app header too: a tap on the close button reaches it.
  await form.getByRole('button', { name: 'סגור' }).click()
  await expect(form).toBeHidden()
})

test('the backup menu is a sheet at the bottom of the screen', async ({ page, user: _ }) => {
  await seedOneOfEach(page)
  await page.getByRole('button', { name: 'גיבוי ענן' }).click()
  const { top, bottom } = await edges(page, page.getByRole('dialog'))
  expect(bottom).toBe(1)
  expect(top).toBeGreaterThan(0.5)
})

test('a question stays a small dialog, wherever the page is scrolled', async ({
  page,
  user: _,
}) => {
  await seed(page, {
    groups: Array.from({ length: 20 }, (_, i) => group(`צוות ${i}`, ['אורי'], `g${i}`)),
  })
  await page.getByRole('button', { name: 'מחיקה' }).last().click()
  const scrolled = await page.evaluate(() => window.scrollY)
  expect(scrolled).toBeGreaterThan(0)
  const { top, bottom } = await edges(page, page.getByRole('dialog'))
  expect(top).toBeGreaterThan(0.1)
  expect(bottom).toBeLessThan(0.5)
  await page.getByRole('dialog').getByRole('button', { name: 'ביטול' }).click()
  expect(await page.evaluate(() => window.scrollY)).toBe(scrolled)
})

test('an empty screen centres its note in the free height', async ({ page, user: _ }) => {
  await seedOneOfEach(page)
  await page.goto('/statistics')
  await page.getByRole('button', { name: 'ציטוטים', exact: true }).click()
  const { top, bottom } = await edges(page, page.getByText(/אין ציטוטים משויכים עדיין/))
  expect(top).toBeGreaterThan(0.4)
  expect(bottom).toBeLessThan(0.8)
})
