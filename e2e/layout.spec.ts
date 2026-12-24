import type { Locator, Page, TestInfo } from '@playwright/test'
import { test, expect, seed, group } from './fixtures'
import { schedule } from './helpers/home'

/** Keeps a picture of the screen in the CI report, for judging the look without a local browser. */
async function snap(page: Page, info: TestInfo, name: string): Promise<void> {
  await page.screenshot({ path: info.outputPath(`${name}.png`) })
}

/** Distance from the element's bottom edge to the bottom of the visible screen. */
async function gapBelow(page: Page, element: Locator): Promise<number> {
  const box = await element.boundingBox()
  const height = page.viewportSize()?.height
  if (!box || !height) throw new Error('gapBelow: element not visible')
  return height - (box.y + box.height)
}

const barScreens = [
  { name: 'step1', path: '/short-list/step1/g1', button: 'הבא' },
  { name: 'continue', path: '/schedule/s1/continue', button: 'התחל סבב' },
  { name: 'commanders', path: '/group/g1/commanders', button: 'שמור וחזור' },
  { name: 'standby', path: '/standby', button: 'שלח בוואצאפ' },
  { name: 'citations', path: '/citations', button: 'הוסף ציטוט' },
]

for (const { name, path, button } of barScreens) {
  test(`the action bar of ${name} sits at the bottom of the screen`, async ({
    page,
    user: _,
  }, info) => {
    test.fail(true, 'the entrance animation leaves a transform that pins the bar to the page')
    await seed(page, {
      groups: [group('צוות', ['אורי', 'דני'], 'g1')],
      schedules: [schedule('s1', 'ערב', 'g1', 10)],
    })
    await page.goto(path)
    const action = page.getByRole('button', { name: button, exact: true })
    await expect(action).toBeVisible()
    await page.waitForTimeout(400) // past the 0.18s entrance animation
    await snap(page, info, name)
    expect(await gapBelow(page, action)).toBeLessThan(20)
  })
}
