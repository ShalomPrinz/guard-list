import type { Page } from '@playwright/test'
import { group as guardGroup, seed, uniqueName } from './fixtures'
import { toStep4, whatsAppText } from './helpers/wizard'
import {
  test,
  expect,
  citation,
  createSharingGroup,
  localCitations,
  openTab,
  seedSharing,
  startCollection,
} from './helpers/sharing'

const NO_SERVER = 'אין כרגע חיבור לשרת. מוצגים הציטוטים השמורים במכשיר.'

async function addCitation(page: Page, text: string): Promise<void> {
  await page.getByRole('button', { name: 'הוסף ציטוט', exact: true }).click()
  await page.getByPlaceholder('הכנס טקסט ציטוט...').fill(text)
  await page.getByPlaceholder('שם המחבר...').fill('רונית לוי')
  await page.getByRole('button', { name: 'שמור' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
}

async function leave(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'שיתוף' }).click()
  await page.getByRole('button', { name: 'עזוב את האוסף' }).click()
  await page.getByRole('button', { name: 'עזיבה' }).click()
}

test.describe('shared collection', () => {
  test('one link shares both users’ citations, and later changes reach the other', async ({
    page,
    user,
    kv,
    partner,
  }) => {
    const mine = citation('a1', 'הכי חשוך לפני השחר', 'י. ישראלי', user)
    const theirs = citation('b1', 'מי שמתמיד מצליח', 'ד. כהן', partner.username)
    await seedSharing(page, kv, user, { citations: [mine] })
    await seedSharing(partner.page, kv, partner.username, { citations: [theirs] })

    const link = await startCollection(page)
    const p = partner.page
    await p.goto(link)
    await expect(p.getByText('הצטרפת לאוסף המשותף')).toBeVisible()
    await expect(p).toHaveURL(/\/citations$/)
    await expect(p.getByRole('heading', { name: user, exact: true })).toBeVisible()

    // Read-only for anyone but its author.
    await p.getByText(mine.text).click()
    await expect(p.getByText('לא ניתן לערוך ציטוט שנוצר על ידי משתמש אחר')).toBeVisible()
    await expect(p.getByRole('dialog')).toHaveCount(0)

    await page.goto('/citations')
    await expect(page.getByText(theirs.text)).toBeHidden()
    await openTab(page, 'משותף')
    await expect(page.getByText(theirs.text)).toBeVisible()
    await expect(page.getByText('2 חברים באוסף')).toBeVisible()

    // The partner edits one, adds one and later deletes one.
    await p.getByText(theirs.text).click()
    await p.getByPlaceholder('הכנס טקסט ציטוט...').fill('מי שמתמיד מנצח')
    await p.getByRole('button', { name: 'שמור' }).click()
    await addCitation(p, 'ציטוט חדש מהשותף')
    await p.waitForLoadState('networkidle')
    await page.reload()
    await openTab(page, 'משותף')
    await expect(page.getByText('מי שמתמיד מנצח')).toBeVisible()
    await expect(page.getByText('ציטוט חדש מהשותף')).toBeVisible()
    await expect(page.getByText(theirs.text)).toBeHidden()

    await p.getByText('מי שמתמיד מנצח').click()
    await p.getByRole('dialog').getByRole('button', { name: 'מחיקה' }).click()
    await p
      .getByRole('dialog')
      .filter({ hasText: 'למחוק את הציטוט?' })
      .getByRole('button', { name: 'מחיקה' })
      .click()
    await p.waitForLoadState('networkidle')
    await page.reload()
    await openTab(page, 'משותף')
    await expect(page.getByText('ציטוט חדש מהשותף')).toBeVisible()
    await expect(page.getByText('מי שמתמיד מנצח')).toBeHidden()
  })

  test('someone new picks a username and then joins', async ({ page, user, kv, visitor }) => {
    await seedSharing(page, kv, user, {
      citations: [citation('a1', 'הכי חשוך לפני השחר', 'י. ישראלי', user)],
    })
    const link = await startCollection(page)

    await visitor.goto(link)
    await expect(visitor.getByText('הוזמנת לאוסף ציטוטים משותף.', { exact: false })).toBeVisible()
    const name = uniqueName()
    await visitor.getByLabel('שם משתמש').fill(name)
    await visitor.getByRole('button', { name: 'כניסה' }).click()
    await expect(visitor.getByText('הצטרפת לאוסף המשותף')).toBeVisible()
    await expect(visitor.getByText('הכי חשוך לפני השחר')).toBeVisible()

    await visitor.getByRole('button', { name: 'שיתוף' }).click()
    await expect(
      visitor.getByRole('listitem').filter({ hasText: name }).filter({ hasText: '(אתה)' }),
    ).toBeVisible()
    await expect(visitor.getByRole('listitem').filter({ hasText: user })).toBeVisible()
  })

  test('leaving keeps the leaver’s citations in the collection and with them', async ({
    page,
    user,
    kv,
    partner,
  }) => {
    const mine = citation('a1', 'הכי חשוך לפני השחר', 'י. ישראלי', user)
    const theirs = citation('b1', 'מי שמתמיד מצליח', 'ד. כהן', partner.username)
    await seedSharing(page, kv, user, { citations: [mine] })
    await seedSharing(partner.page, kv, partner.username, { citations: [theirs] })
    await partner.page.goto(await startCollection(page))
    await expect(partner.page.getByText(mine.text)).toBeVisible()
    await page.goto('/citations')
    await openTab(page, 'משותף')
    await expect(page.getByText(theirs.text)).toBeVisible()

    await leave(page)
    await expect(page.getByText('עזבת את האוסף המשותף')).toBeVisible()
    await expect(page.getByText(mine.text)).toBeVisible()
    await openTab(page, 'משותף')
    await expect(page.getByText(theirs.text)).toBeHidden()

    await partner.page.reload()
    await openTab(partner.page, 'משותף')
    await expect(partner.page.getByText('רק אתה באוסף כרגע', { exact: false })).toBeVisible()
    await expect(partner.page.getByText(mine.text)).toBeVisible()
  })

  test('a link to another collection asks, then moves with nothing of the user lost', async ({
    page,
    user,
    kv,
    partner,
  }) => {
    const mine = citation('a1', 'הכי חשוך לפני השחר', 'י. ישראלי', user)
    const theirs = citation('b1', 'מי שמתמיד מצליח', 'ד. כהן', partner.username)
    await seedSharing(page, kv, user, { citations: [mine] })
    await seedSharing(partner.page, kv, partner.username, { citations: [theirs] })
    await startCollection(page)
    const link = await startCollection(partner.page)

    await page.goto(link)
    await page.getByRole('button', { name: 'עבור לאוסף החדש' }).click()
    await expect(page.getByText('הצטרפת לאוסף המשותף')).toBeVisible()
    await expect(page.getByText(theirs.text)).toBeVisible()
    await expect(page.getByText(mine.text)).toBeVisible()
    await page.waitForLoadState('networkidle')
    await partner.page.goto('/citations')
    await openTab(partner.page, 'משותף')
    await expect(partner.page.getByText(mine.text)).toBeVisible()
  })

  test('works from what is saved while the server is away, and catches up after', async ({
    page,
    user,
    kv,
    partner,
  }) => {
    const theirs = citation('b1', 'מי שמתמיד מצליח', 'ד. כהן', partner.username)
    await seedSharing(partner.page, kv, partner.username, { citations: [theirs] })
    await seedSharing(page, kv, user, {})
    await page.goto(await startCollection(partner.page))
    await expect(page.getByText(theirs.text)).toBeVisible()
    await page.waitForLoadState('networkidle')

    await page.route('**/api/kv', (route) => route.abort())
    await page.goto('/citations')
    await openTab(page, 'משותף')
    await expect(page.getByText(NO_SERVER)).toBeVisible()
    await expect(page.getByText(theirs.text)).toBeVisible()
    await addCitation(page, 'נכתב בלי שרת')
    await expect(page.getByText('נכתב בלי שרת')).toBeVisible()

    await page.unroute('**/api/kv')
    await page.getByRole('button', { name: 'נסה שוב' }).click()
    await expect(page.getByText(NO_SERVER)).toBeHidden()
    await page.waitForLoadState('networkidle')
    await partner.page.goto('/citations')
    await openTab(partner.page, 'משותף')
    await expect(partner.page.getByText('נכתב בלי שרת')).toBeVisible()
  })

  test('the link’s token goes to the collection calls and nowhere else', async ({
    page,
    user,
    kv,
    partner,
  }) => {
    await seedSharing(page, kv, user, {})
    const link = await startCollection(partner.page)
    const token = link.split('#')[1]
    expect(token).toMatch(/^[\w-]{43}$/)

    const leaks: string[] = []
    page.on('request', (request) => {
      const sent = `${request.url()} ${request.headers().referer ?? ''} ${request.postData() ?? ''}`
      if (sent.includes(token) && !/"action":"collection\w+"/.test(sent)) leaks.push(sent)
    })
    page.on('console', (message) => {
      if (message.text().includes(token)) leaks.push(message.text())
    })
    // A first try with no server, whose failure is reported and logged.
    await page.route('**/api/kv', (route) => route.abort())
    await page.goto(link)
    await expect(page.getByText('עוד לא הצטרפת', { exact: false })).toBeVisible()
    await page.unroute('**/api/kv')
    await page.getByRole('button', { name: 'נסה שוב' }).click()
    await expect(page).toHaveURL(/\/citations$/)
    await addCitation(page, 'ציטוט שלי')

    // Everything to the cloud backup.
    await page.getByRole('button', { name: 'גיבוי ענן' }).click()
    await page.getByRole('button', { name: 'שמור לענן' }).click()
    await expect(page.getByText('הנתונים נשמרו')).toBeVisible()
    expect(leaks).toEqual([])
  })
})

test.describe('an old sharing group', () => {
  test('moves by itself, each member with their own citations', async ({
    page,
    user,
    kv,
    partner,
  }) => {
    const mine = citation('a1', 'הכי חשוך לפני השחר', 'י. ישראלי', user)
    const legacy = citation('a2', 'ציטוט ישן בלי יוצר', 'סבא')
    const theirs = citation('b1', 'מי שמתמיד מצליח', 'ד. כהן', partner.username)
    const group = await createSharingGroup(kv, [user, partner.username])
    const p = partner.page

    // The first to open the app after the change: the partner's old copy stays until they move too.
    await seedSharing(page, kv, user, { citations: [mine, legacy, theirs], group })
    await page.goto('/citations')
    await openTab(page, 'משותף')
    for (const c of [mine, legacy, theirs]) await expect(page.getByText(c.text)).toBeVisible()
    await expect.poll(() => page.evaluate(() => localStorage.getItem('share:group'))).toBeNull()

    await seedSharing(p, kv, partner.username, { citations: [theirs], group })
    await p.goto('/citations')
    await openTab(p, 'משותף')
    await expect(p.getByText(mine.text)).toBeVisible()
    await expect(p.getByText(legacy.text)).toBeVisible()
    await expect(p.getByText('2 חברים באוסף')).toBeVisible()
    await p.waitForLoadState('networkidle')

    await page.reload()
    await openTab(page, 'משותף')
    await expect(page.getByText('2 חברים באוסף')).toBeVisible()
    for (const c of [mine, legacy, theirs]) await expect(page.getByText(c.text)).toHaveCount(1)
    expect((await localCitations(page)).map((c) => c.id)).toEqual(['a1', 'a2'])
  })

  test('is found again by a phone that lost its data', async ({ page, user, kv, partner }) => {
    const mine = citation('a1', 'הכי חשוך לפני השחר', 'י. ישראלי', user)
    const theirs = citation('b1', 'מי שמתמיד מצליח', 'ד. כהן', partner.username)
    const group = await createSharingGroup(kv, [user, partner.username])
    await seedSharing(partner.page, kv, partner.username, { citations: [theirs], group })
    await partner.page.waitForLoadState('networkidle')
    await kv.put(`${user}:share:groupId`, group.groupId)
    // An old backup, with a copy of the partner's citation in it.
    for (const c of [mine, theirs]) await kv.put(`${user}:citations:${c.id}`, c)

    await page.goto('/citations')
    await expect(page.getByText(mine.text)).toBeVisible()
    await openTab(page, 'משותף')
    await expect(page.getByText(theirs.text)).toHaveCount(1)
    await expect(page.getByText('2 חברים באוסף')).toBeVisible()
    expect((await localCitations(page)).map((c) => c.id)).toEqual(['a1'])
  })
})

test('the old sharing center’s address opens the shared tab', async ({ page, user: _user }) => {
  await page.goto('/sharing-center')
  await expect(page).toHaveURL(/\/citations$/)
  const tab = page.getByRole('button', { name: 'משותף', exact: true })
  await expect(tab).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'התחל אוסף משותף' })).toBeVisible()
})

test('a shared citation can be the quote of a round', async ({ page, user, kv, partner }) => {
  const theirs = citation('b1', 'מי שמתמיד מצליח', 'ד. כהן', partner.username)
  await seedSharing(partner.page, kv, partner.username, { citations: [theirs] })
  await seedSharing(page, kv, user, {})
  await page.goto(await startCollection(partner.page))
  await expect(page.getByText(theirs.text)).toBeVisible()

  await seed(page, { groups: [guardGroup('מחלקה א', ['אבי', 'בני'])] })
  await page.goto('/')
  await toStep4(page, { end: '23:00' })
  await page.getByRole('button', { name: 'בחר מהאוסף', exact: true }).click()
  await page.getByRole('button', { name: 'פתח את האוסף', exact: true }).click()
  await openTab(page, 'משותף')
  await page.getByText(theirs.text).click()
  await expect(page.getByText(`״${theirs.text}״`, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'צור לוח שמירה', exact: true }).click()
  expect(await whatsAppText(page)).toContain(theirs.text)

  await page.goto('/citations')
  await openTab(page, 'משותף')
  await expect(page.getByRole('listitem').getByText('נוצל')).toBeVisible()
})

test('the guest link can be copied and sent on WhatsApp', async ({ page, user }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page
    .context()
    .route(/^https:\/\/wa\.me\//, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<p>wa</p>' }),
    )
  await page.goto('/citations')
  const guestUrl = new URL(`/guest/${user}`, page.url()).href
  await page.getByRole('button', { name: 'שיתוף' }).click()
  const guests = page.getByRole('region', { name: 'טופס לאורחים' })

  await guests.getByRole('button', { name: 'העתק קישור' }).click()
  await expect(guests.getByRole('button', { name: 'הועתק!' })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(guestUrl)

  const popupPromise = page.waitForEvent('popup')
  await guests.getByRole('button', { name: 'שלח בוואצאפ' }).click()
  const popup = await popupPromise
  await popup.waitForURL(/^https:\/\/wa\.me\//)
  expect(new URL(popup.url()).searchParams.get('text')).toBe(guestUrl)

  await page.goto(guestUrl)
  await expect(page.getByRole('heading', { name: `הוסף ציטוט לאוסף של ${user}` })).toBeVisible()
})
