import { uniqueName } from './fixtures'
import { test, expect, submission, localCitations } from './helpers/sharing'

// The guest form is public: these tests use a page that never signs in.
test.describe('guest citation form', () => {
  test('a visitor submits a citation without signing in', async ({ page }) => {
    const owner = uniqueName()
    await page.goto(`/guest/${owner}`)
    await expect(page.getByRole('heading', { name: `הוסף ציטוט לאוסף של ${owner}` })).toBeVisible()

    await page.getByPlaceholder('כתוב את הציטוט כאן...').fill('הכי חשוך לפני השחר')
    await page.getByPlaceholder('שם המחבר...').fill('סבתא')
    await page.getByRole('button', { name: 'שלח ציטוט' }).click()

    await expect(page.getByText('הציטוט נשלח בהצלחה!')).toBeVisible()
    await expect(page.getByPlaceholder('כתוב את הציטוט כאן...')).toHaveValue('')
    await expect(page.getByPlaceholder('שם המחבר...')).toHaveValue('')
  })

  test('a submission missing text or author, or too long, is not accepted', async ({ page }) => {
    await page.goto(`/guest/${uniqueName()}`)
    const text = page.getByPlaceholder('כתוב את הציטוט כאן...')
    const send = page.getByRole('button', { name: 'שלח ציטוט' })

    await text.fill('ציטוט בלי מחבר')
    await send.click()
    await expect(page.getByText('נדרש טקסט וכותב')).toBeVisible()

    // Over the server's 500-character limit: the API answers 400.
    await text.fill('א'.repeat(501))
    await page.getByPlaceholder('שם המחבר...').fill('סבתא')
    await send.click()
    await expect(page.getByText('שגיאה בשליחה — נסה שוב')).toBeVisible()
    await expect(page.getByText('הציטוט נשלח בהצלחה!')).toBeHidden()
  })

  test.describe('from a rate-limited address', () => {
    test.use({ extraHTTPHeaders: { 'x-forwarded-for': 'throttled-1' } })

    test('too many submissions are refused with a retry hint', async ({ page }) => {
      await page.goto(`/guest/${uniqueName()}`)
      await page.getByPlaceholder('כתוב את הציטוט כאן...').fill('הכי חשוך לפני השחר')
      await page.getByPlaceholder('שם המחבר...').fill('סבתא')
      await page.getByRole('button', { name: 'שלח ציטוט' }).click()

      await expect(page.getByText('יותר מדי שליחות — נסה שוב בעוד דקה')).toBeVisible()
      await expect(page.getByText('הציטוט נשלח בהצלחה!')).toBeHidden()
    })
  })
})

test.describe('guest inbox', () => {
  test("the owner accepts a visitor's citation into their own", async ({
    page,
    user,
    kv,
    visitor,
  }) => {
    await visitor.goto(`/guest/${user}`)
    await visitor.getByPlaceholder('כתוב את הציטוט כאן...').fill('מי שמתמיד מצליח')
    await visitor.getByPlaceholder('שם המחבר...').fill('סבתא')
    await visitor.getByRole('button', { name: 'שלח ציטוט' }).click()
    await expect(visitor.getByText('הציטוט נשלח בהצלחה!')).toBeVisible()

    await page.goto('/sharing-center')
    await page.getByRole('button', { name: 'לבחירת ציטוטים שהתקבלו מהטופס' }).click()
    const inbox = page.getByRole('dialog')
    await expect(inbox.getByRole('heading', { name: 'ציטוטים ממבקרים' })).toBeVisible()
    await expect(inbox.getByText('מי שמתמיד מצליח')).toBeVisible()
    await expect(inbox.getByText('— סבתא')).toBeVisible()

    await inbox.getByRole('button', { name: 'קבל', exact: true }).click()
    await inbox.getByRole('button', { name: 'אשר' }).click()
    await expect(inbox.getByText('אין ציטוטים ממתינים')).toBeVisible()
    await inbox.getByRole('button', { name: 'סגור' }).click()

    await page.goto('/citations')
    await expect(page.getByRole('heading', { name: 'הציטוטים שלי' })).toBeVisible()
    await expect(page.getByText('מי שמתמיד מצליח')).toBeVisible()
    await expect(page.getByText('— סבתא')).toBeVisible()
    const [accepted] = await localCitations(page)
    await expect
      .poll(() => kv.get(`${user}:citations:${accepted.id}`))
      .toMatchObject({ text: 'מי שמתמיד מצליח', author: 'סבתא', createdByUsername: user })
  })

  test('the owner rejects one submission and accepts the rest at once', async ({
    page,
    user,
    kv,
  }) => {
    // Newest first in the inbox, so the rejected one is on top.
    const rejected = submission('g1', 'ציטוט דחוי', 'זר', 0)
    const kept = [
      submission('g2', 'ציטוט ראשון', 'סבתא', 1000),
      submission('g3', 'ציטוט שני', 'סבא', 2000),
    ]
    for (const s of [rejected, ...kept]) await kv.put(`${user}:guestCitations:${s.id}`, s)

    await page.goto('/sharing-center')
    await page.getByRole('button', { name: 'לבחירת ציטוטים שהתקבלו מהטופס' }).click()
    const inbox = page.getByRole('dialog')
    await expect(inbox.getByText('ציטוט דחוי')).toBeVisible()

    await inbox.getByRole('button', { name: 'דחה' }).first().click()
    await expect(inbox.getByText('ציטוט דחוי')).toBeHidden()
    await expect.poll(() => kv.get(`${user}:guestCitations:g1`)).toBeNull()

    await inbox.getByRole('button', { name: 'קבל הכל' }).click()
    await expect(inbox.getByText('אין ציטוטים ממתינים')).toBeVisible()
    for (const s of kept) {
      await expect.poll(() => kv.get(`${user}:guestCitations:${s.id}`)).toBeNull()
    }

    await page.goto('/citations')
    await expect(page.getByText('ציטוט ראשון')).toBeVisible()
    await expect(page.getByText('ציטוט שני')).toBeVisible()
    await expect(page.getByText('ציטוט דחוי')).toBeHidden()
  })
})
