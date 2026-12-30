import type { Page } from '@playwright/test'
import { test, expect, seed, group, member } from './fixtures'

const details = {
  birthday: { day: 15, month: 1, year: 2004 },
  habits: ['קפה בכל שעה', 'גיטרה', 'איחורים'],
  note: 'עוגת גבינה',
}

const rows = (page: Page) => page.getByRole('listitem')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

/** The text the WhatsApp button would send now. */
async function sent(page: Page): Promise<string> {
  const popup = page.waitForEvent('popup')
  await button(page, 'שלח בוואצאפ').click()
  const opened = await popup
  const text = new URL(opened.url()).searchParams.get('text')!
  await opened.close()
  return text
}

/** From the member's row, the way a user gets there. */
async function openMessage(page: Page, name: string): Promise<void> {
  await page.goto('/group/g1/edit')
  await button(page, name).click()
  await button(page, 'הודעה').click()
}

test.beforeEach(async ({ page, context, user: _ }) => {
  await context.route('https://wa.me/**', (route) => route.fulfill({ body: '' }))
  const members = [member('דניאל אזולאי', { details }), 'נועה']
  await seed(page, { groups: [group('מחלקה 1', members, 'g1')] })
})

test('a ready message with the age and two habits, sent as it shows, without the note', async ({
  page,
}) => {
  await openMessage(page, 'דניאל אזולאי')
  await expect(page.getByRole('heading', { name: 'יום הולדת לדניאל' })).toBeVisible()
  await expect(rows(page)).toHaveCount(4)
  await expect(rows(page).nth(0)).toContainText('דניאל')
  await expect(rows(page).nth(0)).toContainText('22')
  await expect(rows(page).nth(1)).toContainText('קפה בכל שעה')
  await expect(rows(page).nth(2)).toContainText('גיטרה')
  await expect(button(page, 'חזור לטקסט המקורי')).toBeHidden()

  const shown = await rows(page).allInnerTexts()
  const text = await sent(page)
  expect(text).toBe(`${shown[0]}\n\n${shown[1]}\n${shown[2]}\n\n${shown[3]}`)
  expect(text).not.toContain(details.note)
})

test('going back finds the row it was opened from, open and in view', async ({ page }) => {
  const others = Array.from({ length: 20 }, (_, i) => `חבר ${i + 1}`)
  await seed(page, { groups: [group('מחלקה 1', [...others, member('נועה', { details })], 'g1')] })
  const row = page.getByRole('button', { name: 'נועה', expanded: true })
  await openMessage(page, 'נועה')
  await button(page, 'חזרה').click()
  await expect(row).toBeInViewport()
  await expect(button(page, 'הודעה')).toBeInViewport()

  // Opened by its address alone, there is nowhere else to go back to
  await page.goto('about:blank')
  const { id } = member('נועה')
  await page.goto(`/group/g1/message/${id}`)
  await button(page, 'חזרה').click()
  await expect(page.getByRole('heading', { name: 'עריכת קבוצה' })).toBeVisible()
})

test('switching, editing, adding and taking out are sent, and kept until taken back', async ({
  page,
}) => {
  await openMessage(page, 'דניאל אזולאי')
  await expect(rows(page)).toHaveCount(4)
  const ready = await sent(page)

  const opening = await rows(page).nth(0).innerText()
  await rows(page).nth(0).getByRole('button', { name: 'ניסוח אחר' }).click()
  await expect(rows(page).nth(0)).not.toHaveText(opening)

  // The sentence opens with the cursor after its text
  await rows(page).nth(1).getByTitle('עריכת המשפט').click()
  const field = page.getByLabel('המשפט', { exact: true })
  await expect(field).toBeFocused()
  await page.keyboard.type(' תמיד')
  expect(await sent(page)).toContain(`${await field.inputValue()}\n`)
  await button(page, 'סיום').click()
  await expect(rows(page).nth(1)).toContainText(' תמיד')

  await rows(page).nth(2).getByTitle('עריכת המשפט').click()
  await button(page, 'מחיקת המשפט').click()
  await expect(rows(page)).toHaveCount(3)
  await expect(page.getByText('גיטרה')).toBeHidden()

  // The next habit, not the one just taken out
  await button(page, 'עוד משפט').click()
  await expect(rows(page)).toHaveCount(4)
  await expect(rows(page).nth(2)).toContainText('איחורים')

  const changed = await sent(page)
  expect(changed).toContain(' תמיד')
  await page.goto('/')
  await openMessage(page, 'דניאל אזולאי')
  await expect(rows(page)).toHaveCount(4)
  expect(await sent(page)).toBe(changed)

  await button(page, 'חזור לטקסט המקורי').click()
  await expect(button(page, 'חזור לטקסט המקורי')).toBeHidden()
  expect(await sent(page)).toBe(ready)
})

test('a sentence left with no text goes, and an empty message has nothing to send', async ({
  page,
}) => {
  await openMessage(page, 'נועה')
  for (let left = 4; left > 0; left--) {
    await expect(rows(page)).toHaveCount(left)
    await rows(page).first().getByTitle('עריכת המשפט').click()
    await page.getByLabel('המשפט', { exact: true }).fill('')
    await button(page, 'סיום').click()
  }
  await expect(rows(page)).toHaveCount(0)
  await expect(button(page, 'שלח בוואצאפ')).toBeHidden()
  await button(page, 'עוד משפט').click()
  await expect(rows(page)).toHaveCount(1)
  await expect(button(page, 'שלח בוואצאפ')).toBeVisible()
})

test('someone with nothing filled in still gets a whole message', async ({ page }) => {
  await openMessage(page, 'נועה')
  await expect(rows(page)).toHaveCount(4)
  await expect(rows(page).nth(0)).toContainText('נועה')
  expect(await sent(page)).not.toMatch(/undefined|\d{2}/)
})

test('"עוד משפט" stays in reach however long the message gets', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 600 })
  await openMessage(page, 'נועה')
  for (let count = 5; count <= 8; count++) {
    await button(page, 'עוד משפט').click()
    await expect(rows(page)).toHaveCount(count)
    await expect(button(page, 'עוד משפט')).toBeInViewport({ ratio: 1 })
    await expect
      .poll(async () => {
        const [add, bar] = await Promise.all([
          button(page, 'עוד משפט').boundingBox(),
          button(page, 'שלח בוואצאפ').boundingBox(),
        ])
        return add!.y + add!.height <= bar!.y
      })
      .toBe(true)
  }
})

test('a member who is gone shows the way home', async ({ page }) => {
  await page.goto('/group/g1/message/nobody')
  await expect(page.getByText('החבר לא נמצא.')).toBeVisible()
  await button(page, 'לדף הבית').click()
  await expect(page).toHaveURL(/\/$/)
})
