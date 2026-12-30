import type { Browser, Page } from '@playwright/test'
import type { GroupShare } from '../src/shared/types'
import { group, member, seed, signIn, uniqueName, NOW } from './fixtures'
import { schedule, waitForStartupSync } from './helpers/home'
import { expect, newAppContext, test, type Peer } from './helpers/sharing'
import { next, toStep4, whatsAppText } from './helpers/wizard'

const NOT_CONNECTED = 'אין כרגע חיבור לשרת. השינויים שלך ממתינים כאן ויעברו כשהוא יחזור.'

/** Real ids have no Hebrew, which the server refuses in an item's key. */
const team = (...names: string[]) =>
  group(
    'מחלקה 1',
    names.map((name, i) => member(name, { id: `m${i}` })),
    'g1',
  )

/** Asks for news now, as the app does when the network is back, instead of within 5 seconds. */
const askForNews = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('online')))

const waitingChanges = (page: Page) =>
  page.evaluate(() =>
    Object.values(
      JSON.parse(localStorage.getItem('share:groups') ?? '{}') as Record<string, GroupShare>,
    ).flatMap((share) => Object.keys(share.pending)),
  )

/** Brings what was changed on one phone to another. */
async function pass(from: Page, to: Page): Promise<void> {
  await askForNews(from)
  await expect.poll(() => waitingChanges(from)).toEqual([])
  await askForNews(to)
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const row = (page: Page, name: string) =>
  page.getByRole('listitem').filter({ has: button(page, name) })

async function openGroup(page: Page): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: /^מחלקה 1/ }).click()
  await expect(page.getByRole('heading', { name: 'עריכת קבוצה' })).toBeVisible()
}

/** Shares the open group as a user would; returns the link that the copy button gives. */
async function makeLink(page: Page): Promise<string> {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByRole('button', { name: /שיתוף הקבוצה|^משותפת/ }).click()
  await page.getByRole('button', { name: /יצירת קישור|הזמנת עוד מישהו/ }).click()
  const sheet = page.getByRole('dialog')
  await button(page, 'העתק').click()
  await expect(button(page, 'הועתק!')).toBeVisible()
  const link = await page.evaluate(() => navigator.clipboard.readText())
  await sheet.getByRole('button', { name: 'סגור' }).click()
  return link
}

async function join(page: Page, link: string): Promise<void> {
  await page.goto(link)
  await button(page, 'הצטרפות לקבוצה').click()
}

/** Two phones in the same group, both on its edit screen. */
async function shareWith(page: Page, partner: Peer, names = ['אבי', 'בני', 'גדי']) {
  await seed(page, { groups: [team(...names)] })
  await openGroup(page)
  const link = await makeLink(page)
  await join(partner.page, link)
  await expect(partner.page.getByText('הצטרפת לקבוצה')).toBeVisible()
  await askForNews(page)
  await expect(page.getByText(`משותפת עם ${partner.username}`)).toBeVisible()
  return link
}

async function iPhone(browser: Browser, standalone: boolean) {
  const context = await newAppContext(browser)
  await context.addInitScript(
    (value) => Object.defineProperty(navigator, 'standalone', { value }),
    standalone,
  )
  return context
}

async function pickName(page: Page, name = uniqueName()): Promise<string> {
  await page.getByLabel('שם משתמש').fill(name)
  await button(page, 'כניסה').click()
  return name
}

test('someone new joins by the link, and each sees what the other does', async ({
  page,
  user,
  visitor: friend,
}) => {
  await page.context().route(/^https:\/\/wa\.me\//, (route) => route.fulfill({ body: 'wa' }))
  await seed(page, { groups: [team('אבי', 'בני', 'גדי'), group('סודית', ['דן'], 'g2')] })
  await openGroup(page)
  await button(page, 'שיתוף הקבוצה').click()
  await expect(page.getByText('הקבוצות האחרות שלך יישארו רק אצלך', { exact: false })).toBeVisible()
  await button(page, 'יצירת קישור').click()
  await expect(page.getByText('הקישור מתאים לאדם אחד בלבד.')).toBeVisible()
  const popupPromise = page.waitForEvent('popup')
  await button(page, 'שלח בוואצאפ').click()
  const popup = await popupPromise
  await popup.waitForURL(/^https:\/\/wa\.me\//)
  const [invitation, link] = new URL(popup.url()).searchParams.get('text')!.split('\n')
  expect(invitation).toContain('"מחלקה 1"')
  await button(page, 'סגור').click()
  await expect(page.getByText('עוד אף אחד לא הצטרף')).toBeVisible()

  await friend.goto(link)
  await expect(friend.getByText('הזמינו אותך לקבוצה משותפת.', { exact: false })).toBeVisible()
  const friendName = await pickName(friend)
  await button(friend, 'הצטרפות לקבוצה').click()
  await expect(friend.getByText('הצטרפת לקבוצה')).toBeVisible()
  await expect(friend).toHaveURL(/\/group\/g1\/edit$/)
  await expect(friend.getByText(`משותפת עם ${user}`)).toBeVisible()
  await expect(button(friend, 'גדי')).toBeVisible()

  // Without being asked, within seconds
  await expect(page.getByText(`משותפת עם ${friendName}`)).toBeVisible({ timeout: 12_000 })

  // Different people, and different things about one person
  await row(friend, 'אבי').getByRole('button', { name: /בסיס/ }).click()
  await button(page, 'בני').click()
  await button(page, 'עריכה').click()
  await button(page, 'הוספת הערה').click()
  await page.getByLabel('הערה').fill('רגיש לאבק')
  await button(page, 'סיום').click()
  await button(friend, 'בני').click()
  await button(friend, 'עריכה').click()
  await button(friend, 'שינוי שם').click()
  await friend.getByLabel('שם החבר').fill('בנימין')
  await button(friend, 'סיום').click()
  await friend.getByLabel('שם חבר חדש').fill('דני')
  await button(friend, 'הוסף').click()
  await pass(friend, page)
  await pass(page, friend)
  for (const phone of [page, friend]) {
    await expect(button(phone, 'דני')).toBeVisible()
    await expect(row(phone, 'אבי').getByRole('button', { name: /בית/ })).toBeVisible()
    await expect(row(phone, 'בנימין').getByText('רגיש לאבק')).toBeVisible()
  }

  // Nothing else of either phone
  await friend.goto('/')
  await expect(friend.getByText('4 חברים · 3 בסיס · משותפת')).toBeVisible()
  await expect(friend.getByText('סודית')).toBeHidden()
})

test('the link is for one person, who can open it again', async ({
  page,
  user: _,
  partner,
  visitor,
}) => {
  const link = await shareWith(page, partner)
  await visitor.goto(link)
  await pickName(visitor)
  await button(visitor, 'הצטרפות לקבוצה').click()
  await expect(
    visitor.getByText('מישהו אחר כבר הצטרף עם הקישור הזה', { exact: false }),
  ).toBeVisible()
  await button(visitor, 'לדף הבית').click()
  await expect(visitor.getByText('ברוך הבא!', { exact: false })).toBeVisible()

  await join(partner.page, link)
  await expect(partner.page.getByText('אתה כבר בקבוצה הזו')).toBeVisible()

  await visitor.goto('/join-group#short')
  await expect(visitor.getByText('הקישור לא שלם', { exact: false })).toBeVisible()
  await join(visitor, `/join-group#${'x'.repeat(43)}`)
  await expect(visitor.getByText('לא פותח אף קבוצה', { exact: false })).toBeVisible()

  // A third one, by a link that replaces another
  const cancelled = await makeLink(page)
  await page.getByRole('button', { name: /^משותפת/ }).click()
  await button(page, 'קישור חדש במקום הזה').click()
  await button(page, 'קישור חדש').click()
  await expect(page.getByText('הקישור החדש מוכן, והקודם בוטל')).toBeVisible()
  await button(page, 'העתק').click()
  await expect(button(page, 'הועתק!')).toBeVisible()
  const renewed = await page.evaluate(() => navigator.clipboard.readText())
  await join(visitor, cancelled)
  await expect(visitor.getByText('הקישור הזה בוטל', { exact: false })).toBeVisible()
  await join(visitor, renewed)
  await expect(visitor.getByText('הצטרפת לקבוצה')).toBeVisible()
  await askForNews(page)
  await expect(page.getByRole('region', { name: 'מי בקבוצה' }).getByRole('listitem')).toHaveCount(3)
})

test('lists are shared, and one that is deleted leaves the other’s screen', async ({
  page,
  user: _,
  partner,
}) => {
  await shareWith(page, partner)
  const p = partner.page
  await page.goto('/')
  await toStep4(page, { end: '23:00' })
  await page.getByLabel('שם לוח השמירה').fill('סבב ראשון')
  await button(page, 'צור לוח שמירה').click()
  const text = await whatsAppText(page)
  await pass(page, p)

  await p.goto('/')
  await p.getByRole('button', { name: /^סבב ראשון/ }).click()
  expect(await whatsAppText(p)).toBe(text)
  // A new name and a swap reach a list that is open
  await p.getByTitle('לחץ לשינוי שם').click()
  await p.getByLabel('שם הסבב').fill('סבב אחרון')
  await p.keyboard.press('Enter')
  await pass(p, page)
  await expect(page.locator('pre')).toContainText('סבב אחרון')
  await page.getByRole('button', { name: /^להחליף מישהו/ }).click()

  await p.goto('/')
  await toStep4(p, { end: '23:30' })
  await p.getByLabel('שם לוח השמירה').fill('סבב של החבר')
  await button(p, 'צור לוח שמירה').click()
  await p.goto('/')
  await p
    .getByRole('listitem')
    .filter({ hasText: 'סבב אחרון' })
    .getByRole('button', { name: 'מחיקה' })
    .click()
  await p.getByRole('dialog').getByRole('button', { name: 'מחיקה' }).click()

  await pass(p, page)
  await expect(page.getByText('לוח השמירה הזה נמחק בטלפון אחר')).toBeVisible()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByText('סבב של החבר')).toBeVisible()
  await expect(page.getByText('סבב אחרון')).toBeHidden()
})

test('someone the friend removes leaves the open sheet and the list being made', async ({
  page,
  user: _,
  partner,
}) => {
  await shareWith(page, partner)
  const p = partner.page
  async function remove(name: string) {
    await button(p, name).click()
    await button(p, 'הסר חבר').click()
    await button(p, 'הסרה').click()
    await expect(button(p, name)).toBeHidden()
    await pass(p, page)
  }
  await button(page, 'אבי').click()
  await button(page, 'עריכה').click()
  await remove('אבי')
  await expect(page.getByText('"אבי" כבר לא בקבוצה')).toBeVisible()
  await expect(page.getByRole('dialog')).toBeHidden()

  await page.goto('/')
  await button(page, 'צור לוח שמירה').click()
  await next(page)
  await page.locator('input[type="time"]').nth(1).fill('23:00')
  await next(page)
  await expect(page.getByText('בני', { exact: true })).toBeVisible()
  await remove('בני')
  await expect(page.getByText('"בני" כבר לא בקבוצה')).toBeVisible()
  await expect(page.getByText('בני', { exact: true })).toBeHidden()
  await next(page)
  await button(page, 'צור לוח שמירה').click()
  const text = await whatsAppText(page)
  expect(text).toContain('גדי')
  expect(text).not.toContain('בני')
})

test('changes made with no connection wait, say so, and pass once it is back', async ({
  page,
  user: _,
  partner,
}) => {
  await shareWith(page, partner)
  await page.context().setOffline(true)
  await page.getByLabel('שם חבר חדש').fill('יוסי')
  await button(page, 'הוסף').click()
  await row(partner.page, 'גדי').getByRole('button', { name: /בסיס/ }).click()
  await expect(page.getByText('אין חיבור. השינויים ממתינים בטלפון')).toBeVisible({
    timeout: 25_000,
  })
  // The clock stands still in the specs
  await page.clock.setFixedTime(new Date(NOW.getTime() + 60_000))
  await page.getByRole('button', { name: /^משותפת/ }).click()
  await expect(page.getByText(NOT_CONNECTED)).toBeVisible()
  await button(page, 'נסה שוב').click()
  await expect(page.getByText(NOT_CONNECTED)).toBeVisible()
  await button(page, 'סגור').click()

  // Nor can the group be deleted, as the others would never know
  await button(page, 'חזרה').click()
  await expect(page.getByText('ממתינה לחיבור', { exact: false })).toBeVisible()
  await button(page, 'מחיקה').click()
  await page.getByRole('dialog').getByRole('button', { name: 'מחיקה' }).click()
  await expect(page.getByText('ולכן הקבוצה לא נמחקה', { exact: false })).toBeVisible()
  await button(page, 'ביטול').click()

  await page.context().setOffline(false)
  await expect(page.getByText('4 חברים · 3 בסיס · משותפת')).toBeVisible()
  await pass(page, partner.page)
  await expect(button(partner.page, 'יוסי')).toBeVisible()
})

test('a link that can’t be made or opened says so, and a second try works', async ({
  page,
  user: _,
  partner,
}) => {
  await seed(page, { groups: [team('אבי')] })
  await openGroup(page)
  await button(page, 'שיתוף הקבוצה').click()
  await page.route('**/api/kv', (route) => route.abort())
  await button(page, 'יצירת קישור').click()
  await expect(page.getByText('אין כרגע חיבור לשרת, ולכן לא נוצר קישור.')).toBeVisible()
  await expect(button(page, 'העתק')).toBeHidden()
  await page.unroute('**/api/kv')
  await button(page, 'נסה שוב').click()
  await expect(button(page, 'העתק')).toBeVisible()
  await button(page, 'סגור').click()
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByRole('button', { name: /^שיתוף הקבוצה/ }).click()
  await button(page, 'העתק').click()
  await expect(button(page, 'הועתק!')).toBeVisible()
  const link = await page.evaluate(() => navigator.clipboard.readText())

  const p = partner.page
  await p.goto('/')
  await p.route('**/api/kv', (route) => route.abort())
  await join(p, link)
  await expect(p.getByText('עוד לא הצטרפת', { exact: false })).toBeVisible()
  await p.unroute('**/api/kv')
  await button(p, 'נסה שוב').click()
  await expect(button(p, 'אבי')).toBeVisible()
})

test('deleting the group leaves it with the other, and the link brings it back', async ({
  page,
  user,
  partner,
}) => {
  const link = await shareWith(page, partner)
  const p = partner.page
  await p.goto('/')
  await button(p, 'מחיקה').click()
  await expect(
    p.getByText(`היא תימחק רק מהטלפון הזה, ותישאר אצל ${user}.`, { exact: false }),
  ).toBeVisible()
  await p.getByRole('dialog').getByRole('button', { name: 'מחיקה' }).click()
  await expect(p.getByText('ברוך הבא!', { exact: false })).toBeVisible()
  await p.reload()
  await expect(p.getByText('ברוך הבא!', { exact: false })).toBeVisible()

  await askForNews(page)
  await expect(page.getByText('עוד אף אחד לא הצטרף')).toBeVisible()
  await expect(button(page, 'גדי')).toBeVisible()

  await join(p, link)
  await expect(button(p, 'גדי')).toBeVisible()
})

test('resetting the statistics says that a shared group’s hours go for everyone', async ({
  page,
  user: _,
  partner,
}) => {
  await shareWith(page, partner)
  await page.goto('/')
  await toStep4(page, { end: '23:00' })
  await button(page, 'צור לוח שמירה').click()
  await whatsAppText(page)
  await pass(page, partner.page)
  await partner.page.goto('/statistics')
  await expect(partner.page.getByText('אבי', { exact: true })).toBeVisible()

  await page.goto('/statistics')
  await button(page, 'איפוס כל הסטטיסטיקות').click()
  await expect(
    page.getByText('השעות של "מחלקה 1" יימחקו גם אצל כל מי שאיתך', { exact: false }),
  ).toBeVisible()
  await button(page, 'איפוס').click()
  await pass(page, partner.page)
  await expect(partner.page.getByText('אין נתונים עדיין', { exact: false })).toBeVisible()
})

test.describe('on an iPhone', () => {
  test('the link says to open it in the installed app, which takes it pasted', async ({
    page,
    user: _,
    browser,
    kv,
  }) => {
    await seed(page, { groups: [team('אבי', 'בני')] })
    await openGroup(page)
    const link = await makeLink(page)

    const safari = await (await iPhone(browser, false)).newPage()
    await safari.goto(link)
    await expect(safari.getByText('האפליקציה כבר במסך הבית שלך?', { exact: false })).toBeVisible()
    await safari.context().close()

    const app = await (await iPhone(browser, true)).newPage()
    await signIn(app, kv, uniqueName())
    await app.goto('/')
    await button(app, 'צור קבוצה').click()
    await button(app, 'הצטרפות עם קישור').click()
    await app.getByLabel('הקישור לקבוצה').fill('שלום')
    await button(app, 'המשך').click()
    await expect(app.getByText('זה לא קישור לקבוצה', { exact: false })).toBeVisible()
    await app.getByLabel('הקישור לקבוצה').fill(`הצטרף לקבוצה "מחלקה 1": ${link}`)
    await button(app, 'המשך').click()
    await button(app, 'הצטרפות לקבוצה').click()
    await expect(button(app, 'בני')).toBeVisible()
    await app.context().close()
  })

  test('an app added after joining in Safari is in the group by itself', async ({
    page,
    user: _,
    browser,
  }) => {
    await seed(page, { groups: [team('אבי', 'בני')], schedules: [schedule('s1', 'סבב', 'g1', 10)] })
    await openGroup(page)
    const link = await makeLink(page)
    const safari = await iPhone(browser, false)
    const tab = await safari.newPage()
    await tab.goto(link)
    const name = await pickName(tab)
    await button(tab, 'הצטרפות לקבוצה').click()
    await expect(button(tab, 'בני')).toBeVisible()

    const installed = await iPhone(browser, true)
    await installed.addCookies(await safari.cookies())
    const app = await installed.newPage()
    await app.goto('/')
    await expect(app.getByText('2 חברים · 2 בסיס · משותפת')).toBeVisible()
    await expect(app.getByText('סבב')).toBeVisible()
    await askForNews(page)
    await expect(page.getByText(`משותפת עם ${name}`)).toBeVisible()
    await safari.close()
    await installed.close()
  })
})

test('a phone that lost its data gets a copy that a new link connects', async ({
  page,
  user,
  partner,
  browser,
  kv,
}) => {
  await shareWith(page, partner)
  const backedUp = () => kv.get<{ shared?: boolean }>(`${user}:groups:g1`)
  await expect.poll(async () => (await backedUp())?.shared).toBe(true)

  const context = await newAppContext(browser)
  const phone = await context.newPage()
  await signIn(phone, kv, user)
  await phone.goto('/')
  await waitForStartupSync(phone)
  await openGroup(phone)
  await expect(phone.getByText('הטלפון הזה עוד לא מחובר אליה')).toBeVisible()
  await partner.page.goto('/')
  await openGroup(partner.page)
  await join(phone, await makeLink(partner.page))
  await expect(phone.getByText(`משותפת עם ${partner.username}`)).toBeVisible()
  await context.close()
})

test('a user who never shares asks the server for nothing about it', async ({ page, user: _ }) => {
  const asked: string[] = []
  page.on('request', (request) => {
    if (request.postData()?.includes('sharedGroup')) asked.push(request.postData()!)
  })
  await seed(page, { groups: [team('אבי')] })
  await expect(page.getByText('1 חברים · 1 בסיס', { exact: true })).toBeVisible()
  await button(page, 'מחיקה').click()
  await expect(
    page.getByRole('dialog').getByText('למחוק את "מחלקה 1"?', { exact: true }),
  ).toBeVisible()
  await button(page, 'ביטול').click()
  await button(page, 'קבוצה חדשה').click()
  await expect(page.getByText('הצטרפות עם קישור')).toBeHidden()
  expect(asked).toEqual([])
})
