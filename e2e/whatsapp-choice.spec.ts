import type { Page } from '@playwright/test'
import { test, expect, seed, group } from './fixtures'
import { schedule, station, whatsapp } from './helpers/rounds'

// No WhatsApp here to open: `window.open` is recorded instead, and the links are read from there.
const opened = (page: Page) =>
  page.evaluate(() => (window as unknown as { opened: string[] }).opened)
const sendButton = (page: Page) => page.getByRole('button', { name: 'שלח בוואצאפ', exact: true })
const choice = (page: Page) => page.getByRole('dialog', { name: 'מאיזה וואצאפ לשלוח?' })

test.beforeEach(async ({ page, user: _user }) => {
  await page.addInitScript(() => {
    const links: string[] = []
    Object.assign(window, { opened: links })
    window.open = (url) => {
      links.push(String(url))
      return null
    }
  })
  await seed(page, {
    groups: [group('מחלקה א', ['אבי', 'בני'], 'g1')],
    schedules: [
      schedule('s1', 'סבב "לילה"; #1', [
        station('st-0', 'ש״ג', [
          ['20:00', '22:00', 'אבי'],
          ['22:00', '00:00', 'בני'],
        ]),
      ]),
    ],
  })
  await page.goto('/schedule/s1/result')
})

/** A finger on the send button, through the browser's real touch handling. */
async function finger(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  const box = (await sendButton(page).boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', dy = 0) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + dy }],
    })
  return {
    down: () => send('touchStart'),
    moveBy: (dy: number) => send('touchMove', dy),
    up: () => send('touchEnd'),
  }
}

for (const [label, androidPackage] of [
  ['וואצאפ אישי', 'com.whatsapp'],
  ['וואצאפ עסקי', 'com.whatsapp.w4b'],
]) {
  test(`a long press sends from the app picked: ${label}`, async ({ page }) => {
    const text = (await whatsapp(page).textContent())!
    const touch = await finger(page)
    await touch.down()
    await expect(choice(page)).toBeVisible()
    await touch.up()
    // Lifting the finger neither sends nor picks what rose under it.
    await expect(choice(page)).toBeVisible()
    expect(await opened(page)).toEqual([])

    await choice(page).getByRole('button', { name: label, exact: true }).tap()
    await expect(choice(page)).toBeHidden()
    const [link, ...more] = await opened(page)
    expect(more).toEqual([])
    const [data, intent] = link.split('#Intent;')
    expect(intent).toContain(`;package=${androidPackage};`)
    expect(new URL(data.replace('intent:', 'https:')).searchParams.get('text')).toBe(text)
  })
}

test('a short tap sends at once, without asking', async ({ page }) => {
  await sendButton(page).tap()
  await expect
    .poll(() => opened(page))
    .toEqual([expect.stringMatching(/^https:\/\/wa\.me\/\?text=/)])
  await expect(choice(page)).toBeHidden()
})

test('a finger that moves away does not ask or send', async ({ page }) => {
  const touch = await finger(page)
  await touch.down()
  await touch.moveBy(-60)
  await page.waitForTimeout(900)
  await touch.up()
  await expect(choice(page)).toBeHidden()
  expect(await opened(page)).toEqual([])
})

test('the keyboard opens the choice and picks from it', async ({ page }) => {
  await sendButton(page).focus()
  await page.keyboard.press('Shift+F10')
  await expect(choice(page).getByRole('button', { name: 'וואצאפ אישי' })).toBeFocused()
  await page.keyboard.press('Enter')
  expect(await opened(page)).toEqual([expect.stringContaining('package=com.whatsapp;')])
})

test.describe('on an iPhone', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1' })

  test('a long press asks nothing', async ({ page }) => {
    const touch = await finger(page)
    await touch.down()
    await page.waitForTimeout(900)
    await touch.up()
    await expect(choice(page)).toBeHidden()
  })
})
