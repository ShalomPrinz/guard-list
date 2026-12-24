import type { Page } from '@playwright/test'
import { uniqueName } from './fixtures'
import {
  test,
  expect,
  citation,
  createSharingGroup,
  localCitations,
  seedSharing,
} from './helpers/sharing'

const NOT_IN_GROUP = 'אינך חלק מקבוצת שיתוף ציטוטים'

/** From the sharing center with no group yet, invites `target` by username. */
async function inviteFromScratch(page: Page, target: string): Promise<void> {
  await page.getByRole('button', { name: 'הזמן חבר לשיתוף אוסף ציטוטים' }).click()
  await page.getByPlaceholder('שם משתמש...').fill(target)
  await page.getByRole('button', { name: 'שלח הזמנה' }).click()
}

test.describe('sharing invitations', () => {
  test('an accepted invitation shares both users’ citations', async ({
    page,
    user,
    kv,
    partner,
  }) => {
    const mine = citation('a1', 'הכי חשוך לפני השחר', 'י. ישראלי', user)
    const theirs = citation('b1', 'מי שמתמיד מצליח', 'ד. כהן', partner.username)
    await seedSharing(page, kv, user, { citations: [mine] })
    await seedSharing(partner.page, kv, partner.username, { citations: [theirs] })

    await page.goto('/sharing-center')
    await expect(page.getByText(NOT_IN_GROUP)).toBeVisible()
    await inviteFromScratch(page, partner.username)
    await expect(page.getByText('ההזמנה נשלחה בהצלחה')).toBeVisible()
    await expect(page.getByText(`הזמנה נשלחה ל-${partner.username}`)).toBeVisible()

    const p = partner.page
    await p.goto('/sharing-center')
    await expect(p.getByText(`קיבלת הזמנה לקבוצת שיתוף מאת ${user}`)).toBeVisible()
    await p.getByRole('button', { name: 'אשר' }).click()
    await expect(p.getByText('הצטרפת לקבוצת השיתוף בהצלחה')).toBeVisible()
    await expect(p.getByRole('heading', { name: 'קבוצת שיתוף ציטוטים' })).toBeVisible()
    await expect(p.getByRole('listitem').filter({ hasText: user })).toBeVisible()
    await expect(
      p.getByRole('listitem').filter({ hasText: partner.username }).filter({ hasText: '(אתה)' }),
    ).toBeVisible()

    // The partner sees the inviter's citation in its own section, read-only.
    await p.goto('/citations')
    await expect(p.getByRole('heading', { name: user, exact: true })).toBeVisible()
    await p.getByText(mine.text).click()
    await expect(p.getByText('לא ניתן לערוך ציטוט שנוצר על ידי משתמש אחר')).toBeVisible()
    await expect(p.getByRole('dialog')).toHaveCount(0)

    // The inviter learns of the join on its next visit, then receives the partner's citations.
    await expect.poll(() => kv.get(`${user}:share:acceptNotification`)).not.toBeNull()
    await page.reload()
    await expect(page.getByText(`המשתמש ${partner.username} הצטרף לקבוצה`)).toBeVisible()
    await expect(page.getByRole('listitem').filter({ hasText: partner.username })).toBeVisible()
    await expect(page.getByText(`הזמנה נשלחה ל-${partner.username}`)).toBeHidden()

    await page.goto('/citations')
    await expect(page.getByRole('heading', { name: partner.username, exact: true })).toBeVisible()
    await expect(page.getByText(theirs.text)).toBeVisible()
  })

  test('a declined invitation is reported back to the inviter', async ({
    page,
    user,
    kv,
    partner,
  }) => {
    await page.goto('/sharing-center')
    await inviteFromScratch(page, partner.username)
    await expect(page.getByText('ההזמנה נשלחה בהצלחה')).toBeVisible()

    const p = partner.page
    await p.goto('/sharing-center')
    await p.getByRole('button', { name: 'דחה' }).click()
    await expect(p.getByText('ההזמנה נדחתה')).toBeVisible()
    await expect(p.getByText(NOT_IN_GROUP)).toBeVisible()
    await expect.poll(() => kv.get(`${partner.username}:share:groupInvitation`)).toBeNull()

    // Declined stays declined after a reload.
    await p.reload()
    await expect(p.getByText(NOT_IN_GROUP)).toBeVisible()
    await expect(p.getByRole('button', { name: 'אשר' })).toBeHidden()

    await expect.poll(() => kv.get(`${user}:share:rejectionNotification`)).not.toBeNull()
    await page.reload()
    await expect(page.getByText(`המשתמש ${partner.username} דחה את ההזמנה`)).toBeVisible()
    await expect(page.getByText(`הזמנה נשלחה ל-${partner.username}`)).toBeHidden()
  })

  test('the inviter can cancel an outgoing invitation, and holds one at a time', async ({
    page,
    user,
    kv,
    partner,
  }) => {
    await page.goto('/sharing-center')
    await inviteFromScratch(page, partner.username)
    await expect(page.getByText(`הזמנה נשלחה ל-${partner.username}`)).toBeVisible()

    const p = partner.page
    await p.goto('/sharing-center')
    await expect(p.getByText(`קיבלת הזמנה לקבוצת שיתוף מאת ${user}`)).toBeVisible()

    await page.getByRole('button', { name: 'הזמן משתמש' }).click()
    await page.getByPlaceholder('שם משתמש...').fill(uniqueName())
    await page.getByRole('button', { name: 'שלח הזמנה' }).click()
    await expect(page.getByText('כבר קיימת הזמנה ממתינה')).toBeVisible()

    await page.getByRole('button', { name: 'בטל', exact: true }).click()
    await expect(page.getByText('ההזמנה בוטלה')).toBeVisible()
    await expect(page.getByText(`הזמנה נשלחה ל-${partner.username}`)).toBeHidden()
    await expect.poll(() => kv.get(`${partner.username}:share:groupInvitation`)).toBeNull()

    await p.reload()
    await expect(p.getByText(`המשתמש "${user}" ביטל את ההזמנה לקבוצה שלו`)).toBeVisible()
    await expect(p.getByText(NOT_IN_GROUP)).toBeVisible()
    await expect(p.getByRole('button', { name: 'אשר' })).toBeHidden()
  })

  test('accepting an invitation the inviter already cancelled drops it', async ({
    page,
    user,
    partner,
  }) => {
    await page.goto('/sharing-center')
    await inviteFromScratch(page, partner.username)
    await expect(page.getByText(`הזמנה נשלחה ל-${partner.username}`)).toBeVisible()

    const p = partner.page
    await p.goto('/sharing-center')
    await expect(p.getByText(`קיבלת הזמנה לקבוצת שיתוף מאת ${user}`)).toBeVisible()
    await page.getByRole('button', { name: 'בטל', exact: true }).click()
    await expect(page.getByText('ההזמנה בוטלה')).toBeVisible()

    await p.getByRole('button', { name: 'אשר' }).click()
    await expect(p.getByText(`המשתמש "${user}" ביטל את ההזמנה לקבוצה שלו`)).toBeVisible()
    await expect(p.getByText(`קיבלת הזמנה לקבוצת שיתוף מאת ${user}`)).toBeHidden()
  })

  test("the inviter's pending invitation survives reopening the sharing center", async ({
    page,
    user: _user,
    partner,
  }) => {
    await page.goto('/sharing-center')
    await inviteFromScratch(page, partner.username)
    await expect(page.getByText(`הזמנה נשלחה ל-${partner.username}`)).toBeVisible()

    await page.reload()
    await expect(page.getByText(`הזמנה נשלחה ל-${partner.username}`)).toBeVisible()
  })

  test('an invitation the server refuses shows why and leaves no group behind', async ({
    page,
    user,
    kv,
  }) => {
    const inGroup = uniqueName()
    await kv.put(`device:${inGroup}`, `dev-${inGroup}`)
    await kv.put(`${inGroup}:share:groupId`, 'grp_elsewhere')
    const pending = uniqueName()
    await kv.put(`device:${pending}`, `dev-${pending}`)
    await kv.put(`${pending}:share:groupInvitation`, {
      groupId: 'grp_elsewhere',
      fromUsername: 'someone',
      sentAt: 0,
    })

    await page.goto('/sharing-center')
    await inviteFromScratch(page, user)
    await expect(page.getByText('לא ניתן להזמין את עצמך')).toBeVisible()

    const attempts: [string, string][] = [
      [uniqueName(), 'לא קיים משתמש בשם זה — בדוק שהשם מאויית נכון'],
      [inGroup, 'משתמש זה כבר שייך לקבוצת שיתוף — בקש ממנו להזמין אותך כדי לשתף איתו ציטוטים'],
      [pending, 'למשתמש זה כבר יש הזמנה ממתינה'],
    ]
    for (const [target, message] of attempts) {
      await page.getByPlaceholder('שם משתמש...').fill(target)
      await page.getByRole('button', { name: 'שלח הזמנה' }).click()
      await expect(page.getByText(message)).toBeVisible()
      // The group created for the invite is rolled back before the next attempt.
      await expect.poll(() => kv.get(`${user}:share:groupId`)).toBeNull()
    }

    await page.reload()
    await expect(page.getByText(NOT_IN_GROUP)).toBeVisible()
  })
})

test.describe('sharing group', () => {
  test("a partner's new and deleted citations reach the other member", async ({
    page,
    user,
    kv,
    partner,
  }) => {
    const doomed = citation('b1', 'ציטוט שיימחק', 'ד. כהן', partner.username)
    const group = await createSharingGroup(kv, [user, partner.username])
    await seedSharing(partner.page, kv, partner.username, { citations: [doomed], group })
    await seedSharing(page, kv, user, { citations: [doomed], group })

    await page.goto('/citations')
    await expect(page.getByText(doomed.text)).toBeVisible()

    const p = partner.page
    await p.goto('/citations')
    await p.getByRole('button', { name: 'הוסף ציטוט', exact: true }).click()
    await p.getByPlaceholder('הכנס טקסט ציטוט...').fill('ציטוט חדש מהשותף')
    await p.getByPlaceholder('שם המחבר...').fill('רונית לוי')
    await p.getByRole('button', { name: 'שמור' }).click()
    await expect(p.getByText('ציטוט חדש מהשותף')).toBeVisible()

    await p.getByText(doomed.text).click()
    await p.getByRole('dialog').getByRole('button', { name: 'מחיקה' }).click()
    await p
      .getByRole('dialog')
      .filter({ hasText: 'למחוק את הציטוט?' })
      .getByRole('button', { name: 'מחיקה' })
      .click()
    await expect(p.getByText(doomed.text)).toBeHidden()

    const [added] = (await localCitations(p)).filter((c) => c.text === 'ציטוט חדש מהשותף')
    await expect.poll(() => kv.get(`${partner.username}:citations:${added.id}`)).not.toBeNull()
    await expect.poll(() => kv.get(`${partner.username}:share:deleteLog`)).toEqual([doomed.id])

    await page.reload()
    await expect(page.getByText('ציטוט חדש מהשותף')).toBeVisible()
    await expect(page.getByText('— ר. לוי')).toBeVisible()
    await expect(page.getByText(doomed.text)).toBeHidden()
  })

  test('a citation its owner deleted stays deleted on their next visit', async ({
    page,
    user,
    kv,
    partner,
  }) => {
    const doomed = citation('b1', 'ציטוט שיימחק', 'ד. כהן', partner.username)
    const group = await createSharingGroup(kv, [user, partner.username])
    await seedSharing(partner.page, kv, partner.username, { citations: [doomed], group })
    await seedSharing(page, kv, user, { group })

    // The member's own sync copies the partner's citation into the member's KV namespace.
    await page.goto('/citations')
    await expect(page.getByText(doomed.text)).toBeVisible()
    await expect.poll(() => kv.get(`${user}:citations:${doomed.id}`)).not.toBeNull()

    const p = partner.page
    await p.goto('/citations')
    await p.getByText(doomed.text).click()
    await p.getByRole('dialog').getByRole('button', { name: 'מחיקה' }).click()
    await p
      .getByRole('dialog')
      .filter({ hasText: 'למחוק את הציטוט?' })
      .getByRole('button', { name: 'מחיקה' })
      .click()
    await expect(p.getByText(doomed.text)).toBeHidden()

    // A later citation of the member's marks the end of the partner's next group sync.
    await kv.put(`${user}:citations:a2`, citation('a2', 'ציטוט מאוחר', 'י. ישראלי', user))
    await p.reload()
    await expect(p.getByText('ציטוט מאוחר')).toBeVisible()
    await expect(p.getByText(doomed.text)).toBeHidden()
  })

  test("leaving the group drops the partner's citations; the last member is told", async ({
    page,
    user,
    kv,
    partner,
  }) => {
    const mine = citation('a1', 'הכי חשוך לפני השחר', 'י. ישראלי', user)
    const theirs = citation('b1', 'מי שמתמיד מצליח', 'ד. כהן', partner.username)
    const group = await createSharingGroup(kv, [user, partner.username])
    await seedSharing(page, kv, user, { citations: [mine, theirs], group })

    await page.goto('/sharing-center')
    await expect(page.getByRole('listitem').filter({ hasText: partner.username })).toBeVisible()
    await page.getByRole('button', { name: 'עזוב קבוצה' }).click()
    const confirm = page.getByRole('dialog')
    await expect(
      confirm.getByText('לעזוב את קבוצת השיתוף? הציטוטים של שאר חברי הקבוצה יימחקו מהמכשיר שלך.'),
    ).toBeVisible()
    await confirm.getByRole('button', { name: 'עזיבה' }).click()

    await expect(page).toHaveURL(/\/citations$/)
    await expect(page.getByText(mine.text)).toBeVisible()
    await expect(page.getByText(theirs.text)).toBeHidden()
    expect(await kv.get(`${user}:share:groupId`)).toBeNull()
    expect(await kv.get(`group:${group.groupId}:members`)).toEqual([partner.username])

    const p = partner.page
    await seedSharing(p, kv, partner.username, { citations: [theirs], group })
    await p.goto('/sharing-center')
    await expect(
      p.getByText('מצטערים, נשארת לבד בקבוצת השיתוף ולכן סגרנו אותה עבורך'),
    ).toBeVisible()
    await expect(p.getByText(NOT_IN_GROUP)).toBeVisible()
  })
})

test('the sharing center opens from saved data when the server never answers', async ({
  page,
  user,
  kv,
}) => {
  await seedSharing(page, kv, user, {
    group: { groupId: 'grp_saved', members: [user, 'bob'], joinedAt: 0 },
  })
  await page.route('**/api/kv', () => {})

  await page.goto('/sharing-center')
  await expect(page.getByRole('listitem').filter({ hasText: 'bob' })).toBeVisible()
  await expect(page.getByText('מתעדכן...')).toBeVisible()
  await expect(page.getByText('אין כרגע חיבור לשרת. מוצג המידע השמור במכשיר.')).toBeVisible({
    timeout: 15_000,
  })
})

test.describe('guest link', () => {
  test('copy and WhatsApp share both carry the guest form URL', async ({ page, user }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    await page
      .context()
      .route(/^https:\/\/wa\.me\//, (route) =>
        route.fulfill({ contentType: 'text/html', body: '<p>wa</p>' }),
      )
    await page.goto('/sharing-center')
    const guestUrl = new URL(`/guest/${user}`, page.url()).href

    await page.getByRole('button', { name: 'העתק קישור' }).click()
    await expect(page.getByRole('button', { name: 'הועתק!' })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(guestUrl)

    const popupPromise = page.waitForEvent('popup')
    await page.getByRole('button', { name: 'שתף בוואצאפ' }).click()
    const popup = await popupPromise
    await popup.waitForURL(/^https:\/\/wa\.me\//)
    expect(new URL(popup.url()).searchParams.get('text')).toBe(guestUrl)

    await page.goto(guestUrl)
    await expect(page.getByRole('heading', { name: `הוסף ציטוט לאוסף של ${user}` })).toBeVisible()
  })
})
