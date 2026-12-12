import { test, expect, seed, group } from './fixtures'

test('the fallback screen explains itself and a tap anywhere goes home', async ({
  page,
  user: _,
}) => {
  await seed(page, { groups: [group('צוות', ['אורי'], 'g1')] })
  await page.goto('/fallback')
  const message = page.getByText(/^לא ברור איך הגעת לפה, בוא נחזור לדף הבית ונמשיך משם\./)
  await expect(message).toBeVisible()

  await message.click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { name: 'קבוצות שמורות' })).toBeVisible()
})

test('an unknown route redirects home', async ({ page, user: _ }) => {
  await seed(page, { groups: [group('צוות', ['אורי'], 'g1')] })
  await page.goto('/no/such/page')
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { name: 'קבוצות שמורות' })).toBeVisible()
})
