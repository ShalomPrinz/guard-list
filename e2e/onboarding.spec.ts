import { test, expect, group, uniqueName } from './fixtures'

test.describe('username gate', () => {
  test('a new username registers this device and opens the welcome screen', async ({
    page,
    kv,
  }) => {
    const name = uniqueName('New')
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'רשימת שמירה' })).toBeVisible()
    await page.getByPlaceholder('שם משתמש').fill(name)
    await page.getByRole('button', { name: 'כניסה' }).click()

    await expect(page.getByText('ברוך הבא! כדי להתחיל, צור קבוצת לוחמים שמורה')).toBeVisible()
    const deviceId = await page.evaluate(() => localStorage.getItem('device_id'))
    expect(await kv.get(`device:${name.toLowerCase()}`)).toBe(deviceId)
  })

  test('a username shorter than 2 characters is rejected', async ({ page }) => {
    await page.goto('/')
    await page.getByPlaceholder('שם משתמש').fill('a')
    await page.getByPlaceholder('שם משתמש').press('Enter')
    await expect(page.getByText(/שם משתמש חייב להכיל לפחות 2 תווים/)).toBeVisible()
  })

  test('an existing username moves to a new device once and gets its data back', async ({
    page,
    kv,
    browser,
  }) => {
    const name = `דנה ${uniqueName()}`
    await kv.put(`device:${name}`, 'lost-phone')
    await kv.put(`${name}:groups:g1`, group('מחלקה 1', ['אורי'], 'g1'))
    await page.goto('/')
    await page.getByPlaceholder('שם משתמש').fill(name)
    await page.getByRole('button', { name: 'כניסה' }).click()

    await expect(page.getByRole('heading', { name: 'זה שם המשתמש שלך?' })).toBeVisible()
    expect(await kv.get(`device:${name}`)).toBe('lost-phone')
    await page.getByRole('button', { name: 'כן, זה השם שלי' }).click()

    await expect(page.getByText('מחלקה 1')).toBeVisible()
    const deviceId = await page.evaluate(() => localStorage.getItem('device_id'))
    expect(await kv.get(`device:${name}`)).toBe(deviceId)

    const third = await browser.newContext()
    const other = await third.newPage()
    await other.goto('/')
    await other.getByPlaceholder('שם משתמש').fill(name)
    await other.getByRole('button', { name: 'כניסה' }).click()
    await expect(other.getByRole('heading', { name: 'גישה נחסמה' })).toBeVisible()
    await third.close()
  })

  test('an app added from Safari opens with its username and lists, and no other phone does', async ({
    browser,
    kv,
  }) => {
    /** What tells Safari's tab from an app on the iPhone's Home Screen. */
    const iPhone = async (standalone: boolean) => {
      const context = await browser.newContext()
      await context.addInitScript(
        (value) => Object.defineProperty(navigator, 'standalone', { value }),
        standalone,
      )
      return context
    }
    const name = `דנה ${uniqueName()}`
    const safari = await iPhone(false)
    const tab = await safari.newPage()
    await tab.goto('/')
    await tab.getByPlaceholder('שם משתמש').fill(name)
    await tab.getByRole('button', { name: 'כניסה' }).click()
    await expect(tab.getByText('ברוך הבא! כדי להתחיל, צור קבוצת לוחמים שמורה')).toBeVisible()
    await kv.put(`${name}:groups:g1`, group('מחלקה 1', ['אורי'], 'g1'))

    // As iOS does: the app gets a copy of the cookies and nothing else.
    const installed = await iPhone(true)
    await installed.addCookies(await safari.cookies())
    const app = await installed.newPage()
    await app.goto('/')
    await expect(app.getByText('מחלקה 1')).toBeVisible()
    expect(await installed.cookies()).toEqual([])
    await app.reload()
    await expect(app.getByText('מחלקה 1')).toBeVisible()

    const stranger = await iPhone(true)
    const other = await stranger.newPage()
    await other.goto('/')
    await other.getByPlaceholder('שם משתמש').fill(name)
    await other.getByRole('button', { name: 'כניסה' }).click()
    await expect(other.getByRole('heading', { name: 'גישה נחסמה' })).toBeVisible()
    await expect(other.getByText(/הוסף אותו שוב, והשם יעבור איתו/)).toBeVisible()

    for (const context of [safari, installed, stranger]) await context.close()
  })

  test('with no answer from the server the gate says so and lets them try again', async ({
    page,
  }) => {
    await page.goto('/')
    await page.route('**/api/kv', (route) => route.abort())
    await page.getByPlaceholder('שם משתמש').fill(uniqueName())
    await page.getByRole('button', { name: 'כניסה' }).click()
    await expect(page.getByRole('alert')).toContainText('אין כרגע חיבור לשרת')

    await page.unroute('**/api/kv')
    await page.getByRole('button', { name: 'כניסה' }).click()
    await expect(page.getByText('ברוך הבא! כדי להתחיל, צור קבוצת לוחמים שמורה')).toBeVisible()
  })

  test('a username that already moved is blocked', async ({ page, kv }) => {
    const name = uniqueName()
    await kv.put(`device:${name}`, 'someone-elses-device')
    await kv.put(`deviceMove:${name}`, 'someone-elses-device')
    await page.goto('/')
    await page.getByPlaceholder('שם משתמש').fill(name)
    await page.getByRole('button', { name: 'כניסה' }).click()

    await expect(page.getByRole('heading', { name: 'גישה נחסמה' })).toBeVisible()
    await page.getByRole('button', { name: 'חזרה' }).click()
    await expect(page.getByPlaceholder('שם משתמש')).toBeVisible()
  })
})
