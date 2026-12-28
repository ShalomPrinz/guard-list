import type { Locator, Page } from '@playwright/test'
import { test, expect, seed, group } from './fixtures'
import { schedule } from './helpers/home'

/** Taps like a finger: down for a moment, then up. */
async function touch(page: Page, target: Locator): Promise<void> {
  const box = await target.boundingBox()
  if (!box) throw new Error('touch: target not visible')
  const cdp = await page.context().newCDPSession(page)
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
  await page.waitForTimeout(60)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

/**
 * Taps the bar button called `name` and returns, for each button text, how many different looks
 * (color, shade, size, opacity with all it sits in) it had on screen over the next half second.
 */
async function looksDuringTap(page: Page, name: string): Promise<Record<string, number>> {
  const target = page.getByRole('button', { name, exact: true })
  const top = (await target.boundingBox())!.y
  await page.evaluate((top) => {
    const looks: Record<string, string[]> = {}
    const until = performance.now() + 600
    const look = (el: Element) => {
      const { backgroundColor, boxShadow, transform } = getComputedStyle(el)
      let opacity = 1
      for (let e: Element | null = el; e; e = e.parentElement)
        opacity *= Number(getComputedStyle(e).opacity)
      return `${backgroundColor} ${boxShadow} ${transform} ${opacity}`
    }
    const frame = () => {
      for (const el of document.querySelectorAll('button')) {
        if (Math.abs(el.getBoundingClientRect().top - top) > 5) continue
        const seen = (looks[el.textContent!.trim()] ??= [])
        if (!seen.includes(look(el))) seen.push(look(el))
      }
      if (performance.now() < until) requestAnimationFrame(frame)
      else Object.assign(window, { __looks: looks })
    }
    frame()
  }, top)
  await touch(page, target)
  const looks = await page.waitForFunction(
    () => (window as unknown as { __looks?: Record<string, string[]> }).__looks,
  )
  const counts = Object.entries((await looks.jsonValue())!).map(([text, l]) => [text, l.length])
  await page.evaluate(() => Reflect.deleteProperty(window, '__looks'))
  return Object.fromEntries(counts)
}

test.beforeEach(async ({ page, user: _ }) => {
  await seed(page, {
    groups: [group('צוות', ['אורי', 'דני'], 'g1')],
    schedules: [schedule('s1', 'ערב', 'g1', 10)],
  })
})

test('only the tapped button of the wizard bar moves', async ({ page }) => {
  await page.goto('/schedule/new/step1')

  const next = await looksDuringTap(page, 'הבא')
  await expect(page).toHaveURL(/step2/)
  expect(next['הבא']).toBeGreaterThan(1)
  expect(next['חזרה']).toBe(1)

  const back = await looksDuringTap(page, 'חזרה')
  await expect(page).toHaveURL(/step1/)
  expect(back['חזרה']).toBeGreaterThan(1)
  expect(back['הבא']).toBe(1)
})

test('a tap that stays on the screen shows on its button alone', async ({ page }) => {
  await page.goto('/schedule/new/step1')
  await page.getByRole('button', { name: 'הבא' }).click()
  await page.waitForTimeout(500)
  // Nothing is filled in, so Step 2 answers with an error.
  const looks = await looksDuringTap(page, 'הבא')
  await expect(page.getByRole('alert')).toBeVisible()
  expect(looks['הבא']).toBeGreaterThan(1)
  expect(looks['חזרה']).toBe(1)
})

test('only the tapped button of the name draw bar moves', async ({ page }) => {
  await page.goto('/short-list/step1/g1')
  const looks = await looksDuringTap(page, 'רשימת שמירה')
  await expect(page).toHaveURL(/short-list\/step2/)
  expect(looks['רשימת שמירה']).toBeGreaterThan(1)
  expect(looks['שלח בוואצאפ']).toBe(1)
})

test('a phone keeps no hover look on a button after the tap', async ({ page }) => {
  await page.goto('/schedule/s1/result')
  const whatsApp = page.getByRole('button', { name: 'שלח בוואצאפ' })
  const color = () => whatsApp.evaluate((el) => getComputedStyle(el).backgroundColor)
  const before = await color()
  await whatsApp.hover()
  await page.waitForTimeout(200)
  expect(await color()).toBe(before)
})
