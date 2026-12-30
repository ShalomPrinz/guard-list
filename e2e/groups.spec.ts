import type { Page } from '@playwright/test'
import { test, expect, seed, group, member, type KvStore } from './fixtures'
import { toStep4 } from './helpers/wizard'
import type { Group } from '../src/shared/types'

// The group-name input's <label> is not associated with it; it is the screen's first textbox.
const groupNameInput = (page: Page) => page.getByRole('textbox').first()

const memberRow = (page: Page, name: string) =>
  page.getByRole('listitem').filter({ has: page.getByRole('button', { name, exact: true }) })

/** Opens a member's row in place. */
const openRow = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click()

const backedUp = (kv: KvStore, user: string, id: string) => kv.get<Group>(`${user}:groups:${id}`)

test.describe('creating a group', () => {
  test('the welcome screen creates the first group, which needs a name', async ({
    page,
    kv,
    user,
  }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'צור קבוצה', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: 'קבוצה חדשה' })).toBeVisible()

    await dialog.getByRole('button', { name: 'צור', exact: true }).click()
    await expect(dialog.getByText('שם הקבוצה נדרש')).toBeVisible()

    await dialog.getByPlaceholder("למשל: מחלקה א'").fill('  מחלקה א  ')
    await expect(dialog.getByText('שם הקבוצה נדרש')).toBeHidden()
    await dialog.getByRole('button', { name: 'צור', exact: true }).click()

    await expect(page).toHaveURL(/\/group\/[\w-]+\/edit$/)
    await expect(page.getByRole('heading', { name: 'עריכת קבוצה' })).toBeVisible()
    await expect(groupNameInput(page)).toHaveValue('מחלקה א')
    await expect(page.getByRole('heading', { name: 'חברים — 0 בסיס / 0 בית' })).toBeVisible()

    const id = new URL(page.url()).pathname.split('/')[2]
    await expect.poll(async () => (await backedUp(kv, user, id))?.name).toBe('מחלקה א')
  })

  test('"קבוצה חדשה" adds another group, and cancel adds none', async ({ page, user: _ }) => {
    await seed(page, { groups: [group('פלוגה ב', ['אבי'], 'g1')] })

    await page.getByRole('button', { name: 'קבוצה חדשה', exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'ביטול' }).click()
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect(page.getByRole('listitem')).toHaveCount(1)

    await page.getByRole('button', { name: 'קבוצה חדשה', exact: true }).click()
    await page.getByRole('dialog').getByPlaceholder("למשל: מחלקה א'").fill('מחלקה ג')
    await page.getByRole('dialog').getByRole('button', { name: 'צור', exact: true }).click()
    await expect(page).toHaveURL(/\/group\/[\w-]+\/edit$/)
    await expect(groupNameInput(page)).toHaveValue('מחלקה ג')

    await page.getByRole('button', { name: 'חזרה', exact: true }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('listitem')).toHaveCount(2)
    await expect(page.getByRole('listitem').filter({ hasText: 'מחלקה ג' })).toContainText(
      '0 חברים · 0 בסיס',
    )
  })
})

test.describe('editing a group', () => {
  test('renames the group and adds members singly, by Enter and in bulk', async ({
    page,
    kv,
    user,
  }) => {
    await seed(page, { groups: [group('צוות', ['אבי'], 'g1')] })
    await page.goto('/group/g1/edit')

    await groupNameInput(page).fill('צוות אלפא')

    const addInput = page.getByPlaceholder('הוסף חבר…')
    await addInput.fill('בני')
    await page.getByRole('button', { name: 'הוסף', exact: true }).click()
    await expect(addInput).toHaveValue('')
    await addInput.fill('גדי')
    await addInput.press('Enter')
    await expect(memberRow(page, 'גדי')).toBeVisible()

    await page.getByRole('button', { name: 'הוסף מספר חברים בבת אחת' }).click()
    // Two "הוסף" buttons now: the single add (disabled, empty) and the bulk add below it.
    await page.getByPlaceholder(/^שם, שם, שם/).fill('דנה, הדס\nויקי\n\nאבי, דנה')
    await page.getByRole('button', { name: 'הוסף', exact: true }).last().click()
    await expect(page.getByPlaceholder(/^שם, שם, שם/)).toBeHidden()

    const names = ['אבי', 'בני', 'גדי', 'דנה', 'הדס', 'ויקי']
    await expect(page.getByRole('listitem')).toHaveCount(names.length)
    await expect(page.getByRole('listitem')).toContainText(names)
    await expect(page.getByRole('heading', { name: 'חברים — 6 בסיס / 0 בית' })).toBeVisible()

    await expect
      .poll(async () => {
        const g = await backedUp(kv, user, 'g1')
        return { name: g?.name, members: g?.members.map((m) => m.name) }
      })
      .toEqual({ name: 'צוות אלפא', members: names })
  })

  test('renames a member, toggles availability and removes a member after confirming', async ({
    page,
    kv,
    user,
  }) => {
    await seed(page, { groups: [group('צוות', ['אבי', 'בני', 'גדי'], 'g1')] })
    await page.goto('/group/g1/edit')
    await expect(page.getByRole('heading', { name: 'חברים — 3 בסיס / 0 בית' })).toBeVisible()

    await openRow(page, 'בני')
    await memberRow(page, 'בני').getByRole('button', { name: 'עריכה' }).click()
    const sheet = page.getByRole('dialog', { name: 'בני' })
    await sheet.getByRole('button', { name: 'שינוי שם' }).click()
    await sheet.getByLabel('שם החבר').fill('בנימין')
    await page.getByRole('button', { name: 'סיום' }).click()
    await expect(memberRow(page, 'בנימין')).toBeVisible()
    await expect(page.getByRole('button', { name: 'בני', exact: true })).toBeHidden()

    await memberRow(page, 'גדי').getByRole('button', { name: 'בסיס', exact: true }).click()
    await expect(
      memberRow(page, 'גדי').getByRole('button', { name: 'בית', exact: true }),
    ).toBeVisible()
    await expect(page.getByRole('heading', { name: 'חברים — 2 בסיס / 1 בית' })).toBeVisible()

    await openRow(page, 'אבי')
    await memberRow(page, 'אבי').getByRole('button', { name: 'הסר חבר' }).click()
    await expect(page.getByRole('dialog')).toContainText('להסיר את "אבי" מהקבוצה?')
    await page.getByRole('dialog').getByRole('button', { name: 'ביטול' }).click()
    await expect(memberRow(page, 'אבי')).toBeVisible()

    await memberRow(page, 'אבי').getByRole('button', { name: 'הסר חבר' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'הסרה' }).click()
    await expect(memberRow(page, 'אבי')).toBeHidden()
    await expect(page.getByRole('heading', { name: 'חברים — 1 בסיס / 1 בית' })).toBeVisible()

    await page.reload()
    await expect(page.getByRole('listitem')).toHaveCount(2)
    await expect(memberRow(page, 'בנימין').getByRole('button', { name: 'בסיס' })).toBeVisible()
    await expect(memberRow(page, 'גדי').getByRole('button', { name: 'בית' })).toBeVisible()

    await page.getByRole('button', { name: 'חזרה', exact: true }).click()
    await expect(page.getByRole('listitem').filter({ hasText: 'צוות' })).toContainText(
      '2 חברים · 1 בסיס',
    )

    await expect
      .poll(async () =>
        (await backedUp(kv, user, 'g1'))?.members.map((m) => [m.name, m.availability]),
      )
      .toEqual([
        ['בנימין', 'base'],
        ['גדי', 'home'],
      ])
  })

  test('the bulk-add box hints one name per line', async ({ page, user: _ }) => {
    await seed(page, { groups: [group('צוות', [], 'g1')] })
    await page.goto('/group/g1/edit')
    await page.getByRole('button', { name: 'הוסף מספר חברים בבת אחת' }).click()
    await expect(page.getByPlaceholder(/^שם, שם, שם/)).toHaveAttribute(
      'placeholder',
      'שם, שם, שם\nאו שורה לכל חבר',
    )
  })
})

test.describe('member details', () => {
  const details = {
    birthday: { day: 5, month: 1 },
    habits: ['קפה בכל שעה', 'גיטרה'],
    note: 'עוגת גבינה',
  }

  test('are filled in a sheet, shown in the row, and come back from the backup', async ({
    page,
    kv,
    user,
  }) => {
    await seed(page, { groups: [group('צוות', ['אבי', 'בני'], 'g1')] })
    await page.goto('/group/g1/edit')
    await openRow(page, 'אבי')
    const row = memberRow(page, 'אבי')
    await expect(row).toContainText('אין עדיין פרטים')

    await row.getByRole('button', { name: 'עריכה' }).click()
    const sheet = page.getByRole('dialog', { name: 'אבי' })
    await sheet.getByLabel('יום', { exact: true }).selectOption('5')
    await sheet.getByLabel('שנת לידה').fill('2004')
    await sheet.getByRole('button', { name: 'סיום' }).click()
    await expect(sheet.getByRole('alert')).toHaveText('צריך לבחור יום וחודש')
    await sheet.getByLabel('חודש').selectOption('ינואר')
    await sheet.getByLabel('שנת לידה').fill('')

    const habit = sheet.getByLabel('הרגלים')
    await habit.fill('קפה בכל שעה')
    await sheet.getByRole('button', { name: 'הוספת הרגל' }).click()
    await expect(habit).toBeFocused()
    await habit.fill('גיטרה')
    await habit.press('Enter')
    await habit.fill('גיטרה ')
    await habit.press('Enter')
    await expect(sheet.getByRole('listitem')).toHaveText(details.habits)
    await sheet.getByRole('button', { name: 'הוספת הערה' }).click()
    await sheet.getByLabel('הערה').fill(details.note)
    await sheet.getByRole('button', { name: 'סיום' }).click()

    await expect(sheet).toBeHidden()
    const texts = ['05/01', 'קפה בכל שעה, גיטרה', 'עוגת גבינה']
    for (const text of texts) await expect(row).toContainText(text)
    await expect
      .poll(async () => (await backedUp(kv, user, 'g1'))?.members.map((m) => m.details))
      .toEqual([details, undefined])

    // A phone that lost the group gets it back with the details.
    await page.evaluate(() => {
      localStorage.removeItem('groups')
      localStorage.removeItem('synced')
    })
    await page.goto('/')
    await page.getByText('צוות').first().waitFor()
    await page.goto('/group/g1/edit')
    await openRow(page, 'אבי')
    for (const text of texts) await expect(row).toContainText(text)

    // Removing the member removes them from the backup too.
    await row.getByRole('button', { name: 'הסר חבר' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'הסרה' }).click()
    await expect
      .poll(async () => JSON.stringify(await backedUp(kv, user, 'g1')))
      .not.toContain('גיטרה')
  })

  test('never reach a list or its WhatsApp text', async ({ page, kv, user }) => {
    const members = ['אבי', 'בני', 'גדי'].map((name) => member(name, { details }))
    await seed(page, { groups: [group('צוות', members, 'g1')] })
    await toStep4(page, { end: '08:00' })
    await page.getByRole('button', { name: 'צור לוח שמירה' }).click()
    await expect(page.locator('pre')).toContainText('אבי')

    const id = new URL(page.url()).pathname.split('/')[2]
    const saved = async () => JSON.stringify(await kv.get(`${user}:schedules:g1:${id}`))
    await expect.poll(saved).toContain('אבי')
    for (const text of [await saved(), await page.locator('pre').innerText()])
      for (const detail of [...details.habits, details.note, 'birthday', '05/01'])
        expect(text).not.toContain(detail)
  })

  test('a row opens where it was tapped, all of it in view', async ({ page, user: _ }) => {
    const names = Array.from({ length: 20 }, (_, i) => `חבר ${i + 1}`)
    const members = names.map((name) => member(name, { details }))
    await seed(page, { groups: [group('צוות', members, 'g1')] })
    await page.goto('/group/g1/edit')
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const top = async (name: string) => Math.round((await button(name).boundingBox())!.y)

    await button('חבר 10').click()
    await button('חבר 12').evaluate((el) => el.scrollIntoView({ block: 'center' }))
    const before = await top('חבר 12')
    await button('חבר 12').click()
    await expect(button('חבר 10')).toHaveAttribute('aria-expanded', 'false')
    await expect.poll(async () => Math.abs((await top('חבר 12')) - before)).toBeLessThanOrEqual(1)

    // The last row on the screen: the page moves up to show what opened
    await button('חבר 16').evaluate((el) => el.scrollIntoView({ block: 'end' }))
    await button('חבר 16').click()
    await expect(memberRow(page, 'חבר 16').getByRole('button', { name: 'עריכה' })).toBeInViewport({
      ratio: 1,
    })
  })
})

test('marking a commander moves them to the מפקדים section with their rank, kept by the backup', async ({
  page,
  kv,
  user,
}) => {
  await seed(page, { groups: [group('צוות', ['אורי', 'בועז', 'גיל'], 'g1')] })
  await page.goto('/group/g1/edit')
  await expect(page.getByText('לא נבחרו מפקדים')).toBeVisible()

  await page.getByRole('button', { name: /בחר מפקדים/ }).click()
  await expect(page).toHaveURL(/\/group\/g1\/commanders$/)
  await expect(page.getByRole('heading', { name: 'בחר מפקדים' })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'גיל' })).not.toBeChecked()

  await page.getByRole('checkbox', { name: 'גיל' }).click()
  await expect(page.getByRole('checkbox', { name: 'גיל' })).toBeChecked()
  await expect(page.getByText('לא נבחרו מפקדים')).toBeHidden()
  // The row stays under the finger; only its role changes.
  await expect(page.getByRole('listitem').last()).toContainText('גיל')
  await expect(page.getByRole('listitem').last()).toContainText('מפקד')
  await expect(page.getByRole('button', { name: 'סמל', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByRole('button', { name: 'מפקד מחלקה', exact: true }).click()

  await page.getByRole('button', { name: 'סיום' }).click()
  await expect(page).toHaveURL(/\/group\/g1\/edit$/)
  await expect(page.getByText('לא נבחרו מפקדים')).toBeHidden()
  await expect(page.getByRole('listitem').first()).toContainText('גיל')
  await expect(page.getByRole('listitem').first()).toContainText('מפקד מחלקה')
  await expect(page.getByRole('listitem')).toContainText(['גיל', 'אורי', 'בועז'])

  await expect
    .poll(async () => (await backedUp(kv, user, 'g1'))?.members.find((m) => m.name === 'גיל'))
    .toMatchObject({ role: 'commander', commanderRank: 'platoon-commander' })

  // A phone that lost the group gets it back with the rank.
  await page.evaluate(() => {
    localStorage.removeItem('groups')
    localStorage.removeItem('synced')
  })
  await page.goto('/')
  await page.getByText('צוות').first().waitFor()
  await page.goto('/group/g1/edit')
  await expect(page.getByRole('listitem').first()).toContainText('מפקד מחלקה')

  // Back to a warrior, the rank goes too.
  await page.getByRole('button', { name: /בחר מפקדים/ }).click()
  await page.getByRole('checkbox', { name: 'גיל' }).click()
  await expect(page.getByRole('button', { name: 'מפקד מחלקה', exact: true })).toHaveCount(0)
  await page.getByRole('checkbox', { name: 'גיל' }).click()
  await expect(page.getByRole('button', { name: 'סמל', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})
