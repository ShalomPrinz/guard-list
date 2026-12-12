import { test, expect, seed, group } from './fixtures'
import { citation, localCitations } from './helpers/sharing'

test.describe('citations', () => {
  test('adding a citation formats its author and backs it up', async ({ page, user, kv }) => {
    await page.goto('/citations')
    await expect(page.getByText('אין ציטוטים עדיין.')).toBeVisible()

    await page.getByRole('button', { name: '+ הוסף ציטוט' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: 'ציטוט חדש' })).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'שמור' })).toBeDisabled()

    await dialog.getByPlaceholder('הכנס טקסט ציטוט...').fill('הכי חשוך לפני השחר')
    const author = dialog.getByPlaceholder('שם המחבר...')
    await author.fill('יוסי ישראלי')
    await expect(dialog.getByText('יוצג כ: י. ישראלי')).toBeVisible()
    await author.blur()
    await expect(author).toHaveValue('י. ישראלי')
    await dialog.getByRole('button', { name: 'שמור' }).click()

    await expect(dialog).toBeHidden()
    await expect(page.getByRole('heading', { name: 'הציטוטים שלי' })).toBeVisible()
    await expect(page.getByText('הכי חשוך לפני השחר')).toBeVisible()
    await expect(page.getByText('— י. ישראלי')).toBeVisible()

    const [saved] = await localCitations(page)
    await expect
      .poll(() => kv.get(`${user}:citations:${saved.id}`))
      .toEqual({
        id: saved.id,
        text: 'הכי חשוך לפני השחר',
        author: 'י. ישראלי',
        usedInListIds: [],
        createdByUsername: user,
      })
  })

  test('editing a citation updates the list and the backup', async ({ page, user, kv }) => {
    await seed(page, { citations: [citation('c1', 'ישן מדי', 'י. ישראלי', user)] })
    await page.goto('/citations')

    await page.getByText('ישן מדי').click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: 'עריכת ציטוט' })).toBeVisible()
    await expect(dialog.getByPlaceholder('שם המחבר...')).toHaveValue('י. ישראלי')
    await dialog.getByPlaceholder('הכנס טקסט ציטוט...').fill('חדש לגמרי')
    await dialog.getByPlaceholder('שם המחבר...').fill('דוד בן גוריון')
    await dialog.getByRole('button', { name: 'שמור' }).click()

    await expect(page.getByText('חדש לגמרי')).toBeVisible()
    await expect(page.getByText('— ד. בן גוריון')).toBeVisible()
    await expect(page.getByText('ישן מדי')).toBeHidden()
    await expect
      .poll(() => kv.get(`${user}:citations:c1`))
      .toMatchObject({ text: 'חדש לגמרי', author: 'ד. בן גוריון' })
  })

  test('deleting a citation asks first, then removes it and its backup', async ({
    page,
    user,
    kv,
  }) => {
    const c = citation('c1', 'למחיקה', 'י. ישראלי', user)
    await kv.put(`${user}:citations:c1`, c)
    await seed(page, { citations: [c] })
    await page.goto('/citations')

    await page.getByText('למחיקה').click()
    await page.getByRole('dialog').getByRole('button', { name: 'מחיקה' }).click()
    const confirm = page.getByRole('dialog').filter({ hasText: 'למחוק את הציטוט?' })
    await confirm.getByRole('button', { name: 'מחיקה' }).click()

    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByText('אין ציטוטים עדיין.')).toBeVisible()
    await expect.poll(() => kv.get(`${user}:citations:c1`)).toBeNull()
  })

  test('search filters by text or author and says when nothing matches', async ({ page, user }) => {
    await seed(page, {
      citations: [
        citation('c1', 'הכי חשוך לפני השחר', 'י. ישראלי', user),
        citation('c2', 'מי שמתמיד מצליח', 'ד. כהן', user),
        citation('c3', 'השחר תמיד מגיע', 'ר. לוי', user),
      ],
    })
    await page.goto('/citations')
    const search = page.getByPlaceholder('חיפוש לפי טקסט או מחבר...')

    await search.fill('השחר')
    await expect(page.getByText('הכי חשוך לפני השחר')).toBeVisible()
    await expect(page.getByText('השחר תמיד מגיע')).toBeVisible()
    await expect(page.getByText('מי שמתמיד מצליח')).toBeHidden()

    await search.fill('כהן')
    await expect(page.getByText('מי שמתמיד מצליח')).toBeVisible()
    await expect(page.getByRole('listitem')).toHaveCount(1)

    await search.fill('אין כזה ציטוט')
    await expect(page.getByText('אין תוצאות לחיפוש זה.')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'הציטוטים שלי' })).toBeHidden()

    await search.fill('')
    await expect(page.getByRole('listitem')).toHaveCount(3)
  })

  test('a long list shows 3, then loads more on demand and on scroll', async ({ page, user }) => {
    const many = Array.from({ length: 15 }, (_, i) =>
      citation(`c${i + 1}`, `ציטוט מספר ${i + 1}`, 'י. ישראלי', user),
    )
    await seed(page, { citations: many })
    await page.goto('/citations')
    const cards = page.getByRole('listitem')
    const loadMore = page.getByRole('button', { name: 'טען עוד ציטוטים' })

    await expect(cards).toHaveCount(3)
    await loadMore.click()
    await expect(cards).not.toHaveCount(3)
    // Bringing the add button into view brings the section's scroll sentinel with it.
    await page.getByRole('button', { name: '+ הוסף ציטוט' }).scrollIntoViewIfNeeded()
    await expect(cards).toHaveCount(15)
    await expect(loadMore).toBeHidden()
  })

  test("a citation's author can be linked to a warrior", async ({ page, user }) => {
    await seed(page, {
      groups: [group('מחלקה א', ['יוסי', 'דנה'])],
      citations: [citation('c1', 'הכי חשוך לפני השחר', 'י. ישראלי', user)],
    })
    await page.goto('/citations')

    const card = page.getByRole('listitem').filter({ hasText: 'הכי חשוך לפני השחר' })
    await card.getByRole('combobox').selectOption({ label: 'יוסי' })
    await page.reload()

    await expect(card.getByRole('combobox')).toHaveValue('m-יוסי')
    await page.getByText('הכי חשוך לפני השחר').click()
    await expect(page.getByRole('dialog').getByRole('combobox')).toHaveValue('m-יוסי')
  })
})
