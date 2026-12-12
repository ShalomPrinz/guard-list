import { test, expect, uniqueName } from './fixtures'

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

  test('a username registered on another device is blocked', async ({ page, kv }) => {
    const name = uniqueName()
    await kv.put(`device:${name}`, 'someone-elses-device')
    await page.goto('/')
    await page.getByPlaceholder('שם משתמש').fill(name)
    await page.getByRole('button', { name: 'כניסה' }).click()

    await expect(page.getByRole('heading', { name: 'גישה נחסמה' })).toBeVisible()
    await page.getByRole('button', { name: 'חזרה' }).click()
    await expect(page.getByPlaceholder('שם משתמש')).toBeVisible()
  })
})
