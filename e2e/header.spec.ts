import type { Page } from '@playwright/test'
import { test, expect, seed, group, signIn, uniqueName, type KvStore } from './fixtures'
import { schedule, waitForStartupSync } from './helpers/home'

const backupMenu = (page: Page) =>
  page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'גיבוי נתונים' }) })

test('the home button returns home and the header greets the user', async ({ page, user }) => {
  await seed(page, { groups: [group('צוות', ['אורי'], 'g1')] })
  await page.goto('/statistics')
  await expect(page.getByText(`שלום, ${user}`)).toBeVisible()

  await page.getByRole('button', { name: 'חזרה לדף הבית' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { name: 'קבוצות שמורות' })).toBeVisible()
})

test('the home button brings a scrolled home page back to its top', async ({ page, user: _ }) => {
  const groups = Array.from({ length: 15 }, (_, i) => group(`צוות ${i}`, ['אורי'], `g${i}`))
  await seed(page, { groups })
  await page.goto('/')
  await page.getByText('צוות 14').scrollIntoViewIfNeeded()
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'חזרה לדף הבית' }).click()
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

test.describe('dark mode', () => {
  test.use({ colorScheme: 'light' })

  test('the toggle switches the theme and the choice survives a reload', async ({
    page,
    user: _,
  }) => {
    const html = page.locator('html')
    // The phone's status bar, in the header's own color.
    const statusBar = page.locator('meta[name="theme-color"]')
    await page.goto('/')
    await expect(html).not.toHaveClass(/\bdark\b/)
    await expect(statusBar).toHaveAttribute('content', '#ffffff')

    await page.getByRole('button', { name: 'עבור למצב כהה' }).click()
    await expect(html).toHaveClass(/\bdark\b/)
    await expect(statusBar).toHaveAttribute('content', '#0f172a')
    await page.reload()
    await expect(html).toHaveClass(/\bdark\b/)
    await expect(statusBar).toHaveAttribute('content', '#0f172a')

    await page.getByRole('button', { name: 'עבור למצב בהיר' }).click()
    await expect(html).not.toHaveClass(/\bdark\b/)
    await expect(statusBar).toHaveAttribute('content', '#ffffff')
    await page.reload()
    await expect(html).not.toHaveClass(/\bdark\b/)
    await expect(page.getByRole('button', { name: 'עבור למצב כהה' })).toBeVisible()
  })
})

// These run on the real clock: the server compares the backup suspension with its own time.
test.describe('cloud backup menu', () => {
  async function signInNow(page: Page, kv: KvStore): Promise<string> {
    const user = uniqueName()
    await signIn(page, kv, user)
    return user
  }

  test('"שמור לענן" uploads every local group and schedule', async ({ page, kv }) => {
    const user = await signInNow(page, kv)
    const g = group('צוות', ['אורי'], 'g1')
    const s = schedule('s1', 'ערב', 'g1', 10)
    await seed(page, { groups: [g], schedules: [s] })
    await waitForStartupSync(page)
    expect(await kv.get(`${user}:groups:g1`)).toBeNull()

    await page.getByRole('button', { name: 'גיבוי ענן' }).click()
    await backupMenu(page).getByRole('button', { name: 'שמור לענן' }).click()
    await expect(backupMenu(page).getByText('הנתונים נשמרו')).toBeVisible()

    expect(await kv.get(`${user}:groups:g1`)).toEqual(g)
    expect(await kv.get(`${user}:schedules:g1:s1`)).toEqual(s)
  })

  test('"שמור לענן" says it failed when the server refuses an item, and a second tap sends only that item', async ({
    page,
    kv,
  }) => {
    const user = await signInNow(page, kv)
    const g1 = group('צוות', ['אורי'], 'g1')
    const g2 = group('משמרת', ['דנה'], 'g2')
    await seed(page, { groups: [g1, g2] })
    await waitForStartupSync(page)

    // The real handler answers 429 to a throttled IP, as it does past 60 calls a minute.
    let throttle = true
    const writes: string[] = []
    await page.route('**/api/kv', async (route) => {
      const body = route.request().postDataJSON() as { action?: string; key?: string } | null
      if (body?.action === 'set' && body.key) writes.push(body.key)
      const refuse = throttle && body?.key === `${user}:groups:g2`
      if (refuse) throttle = false
      await route.continue(
        refuse ? { headers: { ...route.request().headers(), 'x-forwarded-for': 'throttled' } } : {},
      )
    })

    await page.getByRole('button', { name: 'גיבוי ענן' }).click()
    const save = backupMenu(page).getByRole('button', { name: 'שמור לענן' })
    await save.click()
    await expect(backupMenu(page).getByRole('alert')).toHaveText(
      'השמירה נכשלה — חלק מהנתונים לא נשמרו בענן. לחץ שוב על "שמור לענן" כדי לנסות שוב.',
    )
    await expect(backupMenu(page).getByText('הנתונים נשמרו')).toHaveCount(0)
    expect(await kv.get(`${user}:groups:g1`)).toEqual(g1)
    expect(await kv.get(`${user}:groups:g2`)).toBeNull()

    await expect(save).toBeEnabled()
    writes.length = 0
    await save.click()
    await expect(backupMenu(page).getByText('הנתונים נשמרו')).toBeVisible()
    await expect(backupMenu(page).getByRole('alert')).toHaveCount(0)
    expect(writes).toEqual([`${user}:groups:g2`])
    expect(await kv.get(`${user}:groups:g2`)).toEqual(g2)
  })

  test('"סנכרן מהענן" brings in backed-up groups missing on this device', async ({ page, kv }) => {
    const user = await signInNow(page, kv)
    await page.goto('/')
    await waitForStartupSync(page)
    await kv.put(`${user}:groups:g9`, group('מהענן', ['אורי'], 'g9'))

    await page.getByRole('button', { name: 'גיבוי ענן' }).click()
    await backupMenu(page).getByRole('button', { name: 'סנכרן מהענן' }).click()
    await expect(backupMenu(page).getByText('הסנכרון הושלם')).toBeVisible()

    // Startup sync already ran on this device, so only the menu's sync can have added it.
    await page.reload()
    await expect(page.getByText('מהענן', { exact: true })).toBeVisible()
  })

  test('"הסר גיבוי" clears KV, stops later writes and suspends re-enabling for 24 hours', async ({
    page,
    kv,
  }) => {
    const user = await signInNow(page, kv)
    const g = group('צוות', ['אורי'], 'g1')
    const s = schedule('s1', 'ערב', 'g1', 10)
    await seed(page, { groups: [g], schedules: [s] })
    await waitForStartupSync(page)
    await kv.put(`${user}:groups:g1`, g)
    await kv.put(`${user}:schedules:g1:s1`, s)

    await page.getByRole('button', { name: 'גיבוי ענן' }).click()
    await backupMenu(page).getByRole('button', { name: 'הסר גיבוי' }).click()
    const confirm = page.getByRole('dialog').filter({
      hasText:
        'למחוק את כל הנתונים מהענן? הנתונים יישארו במכשיר זה בלבד, והגיבוי יהיה מושהה למשך 24 שעות.',
    })
    await confirm.getByRole('button', { name: 'מחיקה' }).click()
    await expect(backupMenu(page).getByText('הגיבוי הוסר')).toBeVisible()
    await expect(backupMenu(page).getByRole('button', { name: 'סנכרן מהענן' })).toBeDisabled()
    await expect(backupMenu(page).getByRole('button', { name: 'שמור לענן' })).toBeDisabled()

    expect(await kv.get(`${user}:groups:g1`)).toBeNull()
    expect(await kv.get(`${user}:schedules:g1:s1`)).toBeNull()
    expect(await kv.get(`${user}:prefs:noBackup`)).toBe(true)
    await expect
      .poll(async () => (await kv.get<number>(`${user}:backupSuspendedUntil`)) ?? 0)
      .toBeGreaterThan(Date.now() + 23 * 60 * 60 * 1000)

    await backupMenu(page).getByRole('button', { name: 'סגור' }).click()
    await expect(page.getByText('צוות', { exact: true })).toBeVisible()

    const groupWrites: string[] = []
    page.on('request', (req) => {
      if (!req.url().endsWith('/api/kv')) return
      const body = req.postDataJSON() as { action?: string; key?: string } | null
      if (body?.action === 'set' && body.key?.includes(':groups:')) groupWrites.push(body.key)
    })
    await page.getByText('צוות', { exact: true }).click()
    await page.getByRole('textbox').first().fill('צוות חדש')
    await page.getByRole('button', { name: 'חזרה', exact: true }).click()
    await expect(page.getByText('צוות חדש', { exact: true })).toBeVisible()

    // The header re-reads the suspension on load, which also flushes any write the edit sent.
    const suspensionRead = page.waitForResponse(
      (res) =>
        res.url().endsWith('/api/kv') &&
        (res.request().postDataJSON() as { action?: string } | null)?.action ===
          'checkBackupSuspension',
    )
    await page.reload()
    await suspensionRead
    expect(groupWrites).toEqual([])
    expect(await kv.get(`${user}:groups:g1`)).toBeNull()

    await page.getByRole('button', { name: 'גיבוי ענן' }).click()
    await expect(backupMenu(page).getByRole('button', { name: 'חדש גיבוי' })).toBeDisabled()
    await expect(
      backupMenu(page).getByText('גיבוי מושהה — ניתן להפעיל מחדש בעוד 24 שעות'),
    ).toBeVisible()
  })

  /** A device of a user who removed the backup and whose 24-hour suspension has ended. */
  async function optedOutDevice(page: Page, kv: KvStore): Promise<string> {
    const user = await signInNow(page, kv)
    await kv.put(`${user}:prefs:noBackup`, true)
    await kv.put(`${user}:backupSuspendedUntil`, Date.now() - 60_000)
    await seed(page, { groups: [group('צוות', ['אורי'], 'g1')] })
    // Startup sync copies the KV opt-out onto this device; the header reads it on the next load.
    await expect.poll(() => page.evaluate(() => localStorage.getItem('noBackup'))).toBe('1')
    await page.reload()
    return user
  }

  async function reenable(page: Page): Promise<void> {
    await page.getByRole('button', { name: 'גיבוי ענן' }).click()
    await expect(backupMenu(page).getByRole('button', { name: 'סנכרן מהענן' })).toBeDisabled()
    await backupMenu(page).getByRole('button', { name: 'חדש גיבוי' }).click()
    await page
      .getByRole('dialog')
      .filter({ hasText: 'להפעיל מחדש את הגיבוי בענן? כל הנתונים בהתקן יעלו לענן.' })
      .getByRole('button', { name: 'הפעל' })
      .click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }

  test('"חדש גיבוי" after the suspension ends lifts the opt-out and edits back up again', async ({
    page,
    kv,
  }) => {
    const user = await optedOutDevice(page, kv)
    await reenable(page)

    await expect.poll(() => kv.get(`${user}:prefs:noBackup`)).toBeNull()
    await expect.poll(() => kv.get(`${user}:backupSuspendedUntil`)).toBeNull()

    await page.getByText('צוות', { exact: true }).click()
    await page.getByRole('textbox').first().fill('צוות חדש')
    await expect
      .poll(async () => (await kv.get<{ name: string }>(`${user}:groups:g1`))?.name)
      .toBe('צוות חדש')
  })

  test('"חדש גיבוי" uploads the device data, as its confirmation says', async ({ page, kv }) => {
    const user = await optedOutDevice(page, kv)
    await reenable(page)
    await expect.poll(() => kv.get(`${user}:groups:g1`)).toEqual(group('צוות', ['אורי'], 'g1'))
  })
})
