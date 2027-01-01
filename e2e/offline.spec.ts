import type { Locator, Page } from '@playwright/test'
import { group, member, type SeedData } from './fixtures'
import { expect, makeLink, test as base } from './helpers/sharing'
import { buildRelease, makeNextRelease, makeOldRelease, Site } from './helpers/release'
import {
  expectStep,
  nightSchedule,
  resultScheduleId,
  setTime,
  toStep4,
  whatsAppText,
} from './helpers/wizard'

// Against the production build, as only it is kept on the phone. In one worker, to build it once.
base.describe.configure({ mode: 'default' })

let first: string
let next: string
let old: string

base.beforeAll(({ browserName: _ }, testInfo) => {
  base.setTimeout(120_000)
  first = testInfo.outputPath('first')
  next = testInfo.outputPath('next')
  old = testInfo.outputPath('old')
  buildRelease(first)
  makeNextRelease(first, next)
  makeOldRelease(first, old)
})

const test = base.extend<{ site: Site }>({
  site: async ({ user: _ }, use) => {
    const site = new Site(first)
    await site.open()
    await use(site)
    site.close()
  },
})

const SQUAD = ['אבי', 'בני', 'גדי', 'דני']
const born = member('דנה', { details: { birthday: { day: 20, month: 1 }, habits: ['קפה'] } })
const DATA = {
  groups: [group('מחלקה א', [...SQUAD, 'הדס', born], 'g1')],
  schedules: [nightSchedule('g1'), nightSchedule('g1', { id: 's-2', name: 'סבב שני' })],
  citations: [{ id: 'c1', text: 'שומרים על ערנות', author: 'א. כהן', usedInListIds: [] }],
}

const title = (page: Page, name: string) => page.getByRole('heading', { name, exact: true })
const button = (page: Page | Locator, name: string | RegExp) =>
  page.getByRole('button', { name, exact: true })

/** The script of the release that the worker keeps whole. */
const keptScript = (page: Page) =>
  page.evaluate(async () => {
    const html = await (await caches.match('/'))?.text()
    return html && /src="(\/assets\/[^"]+)"/.exec(html)![1]
  })

/** One visit with a connection, until all of it is on the phone. */
async function visit(page: Page, site: Site, data: SeedData = DATA) {
  await page.goto(site.url)
  await page.evaluate((data) => {
    for (const [key, value] of Object.entries(data))
      localStorage.setItem(key, JSON.stringify(value))
  }, data)
  await expect.poll(() => keptScript(page)).toBeTruthy()
}

async function disconnect(page: Page, site: Site) {
  site.signal = 'down'
  await page.context().setOffline(true)
}

test('with no connection the app opens, makes a list and keeps it', async ({ page, site }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await visit(page, site)
  await disconnect(page, site)

  await page.reload()
  await toStep4(page, { stations: ['ש.ג'], start: '20:00', end: '00:00' })
  await button(page, 'צור לוח שמירה').click()
  const id = await resultScheduleId(page)
  const text = await whatsAppText(page)
  await button(page, 'העתק').click()
  await expect(button(page, 'הועתק!')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text)

  // The app closed and opened again straight on the list
  const again = await page.context().newPage()
  await page.close()
  await again.goto(`${site.url}/schedule/${id}/result`)
  expect(await whatsAppText(again)).toBe(text)
  // The font too: a phone that lacks it shows another
  expect(
    await again.evaluate(() => document.fonts.load('16px "Heebo Variable"', 'א')),
  ).toHaveLength(1)
})

test('every screen opens with no connection, and its pictures with it', async ({ page, site }) => {
  await visit(page, site)
  await disconnect(page, site)
  const errors: Error[] = []
  page.on('pageerror', (e) => errors.push(e))

  const screens: [path: string, heading: string | RegExp][] = [
    ['/', 'קבוצות שמורות'],
    ['/group/g1/edit', 'עריכת קבוצה'],
    ['/group/g1/commanders', /מפקד/],
    ['/group/g1/birthdays', 'ינואר 2026'],
    [`/group/g1/message/${encodeURIComponent('m-דנה')}`, 'יום הולדת לדנה'],
    ['/schedule/new/step1', 'הגדרת עמדות'],
    ['/schedule/s-night/swap', 'החלפת לוחם'],
    ['/schedule/s-night/continue', 'המשך סבב'],
    ['/schedule/s-night/unite-picker', 'בחר רשימה לאיחוד'],
    ['/schedule/s-night/unite/s-2', /סבב/],
    ['/citations', 'ציטוטים'],
    ['/statistics', 'סטטיסטיקות'],
    ['/short-list/step1/g1', 'הגרלת שמות'],
  ]
  for (const [path, heading] of screens) {
    await page.goto(site.url + path)
    await expect(page.getByRole('heading', { name: heading }).first(), path).toBeVisible()
    const broken = await page.evaluate(() =>
      [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src),
    )
    expect(broken, path).toEqual([])
  }
  expect(errors).toEqual([])
})

test('what was changed with no connection reaches the backup once it returns', async ({
  page,
  site,
  kv,
  user,
}) => {
  const [spare, guest] = [group('מיותרת', ['אבי'], 'g2'), { id: 'q1', author: 'סבתא' }]
  for (const g of [...DATA.groups, spare]) await kv.put(`${user}:groups:${g.id}`, g)
  await kv.put(`${user}:schedules:g1:s-2`, DATA.schedules[1])
  await kv.put(`${user}:guestCitations:q1`, { ...guest, text: 'מי שמתמיד', submittedAt: 1 })
  const before = { ...DATA, groups: [...DATA.groups, spare] }
  await visit(page, site, before)
  await page.goto(`${site.url}/citations`)
  const inbox = page.getByRole('button', { name: 'ציטוט אחד מאורח מחכה לך' })
  await expect(inbox).toBeVisible()
  await disconnect(page, site)

  await inbox.click()
  await page.getByRole('dialog').getByRole('button', { name: 'דחה' }).click()
  await expect(page.getByText('מי שמתמיד')).toBeHidden()
  await page.goto(site.url)
  const remove = async (name: string) => {
    const row = page.getByRole('listitem').filter({ hasText: name })
    await button(row, 'מחיקה').click()
    await button(page.getByRole('dialog'), 'מחיקה').click()
    await expect(row).toHaveCount(0)
  }
  await remove('מיותרת')
  await remove('סבב שני')
  await page.getByText('מחלקה א', { exact: true }).click()
  await page.getByRole('textbox').first().fill('מחלקה ב')
  await button(page, 'חזרה').click()
  await expect(page.getByText('מחלקה ב', { exact: true })).toBeVisible()

  // The app closed and opened again, still with no connection
  const again = await page.context().newPage()
  await page.close()
  await again.goto(site.url)
  await expect(again.getByText('מחלקה ב', { exact: true })).toBeVisible()
  const backup = async () => ({
    renamed: (await kv.get<{ name: string }>(`${user}:groups:g1`))?.name,
    deleted: await Promise.all(
      ['groups:g2', 'schedules:g1:s-2', 'guestCitations:q1'].map((k) => kv.get(`${user}:${k}`)),
    ),
  })
  expect((await backup()).renamed).toBe('מחלקה א')

  site.signal = 'up'
  await again.context().setOffline(false)
  await expect.poll(backup).toEqual({ renamed: 'מחלקה ב', deleted: [null, null, null] })
})

test('a shared group deleted with no connection is gone at once, and the other keeps it', async ({
  page,
  site,
  user,
  partner,
}) => {
  const people = ['אבי', 'בני'].map((name, i) => member(name, { id: `m${i}` }))
  await visit(page, site, { groups: [group('מחלקה ב', people, 'g1')] })
  await page.goto(`${site.url}/group/g1/edit`)
  const friend = partner.page
  await friend.goto(`/join-group${new URL(await makeLink(page)).hash}`)
  await button(friend, 'הצטרפות לקבוצה').click()
  await expect(friend.getByText(`משותפת עם ${user}`)).toBeVisible()
  await page.reload()
  await expect(page.getByText(`משותפת עם ${partner.username}`)).toBeVisible()
  await disconnect(page, site)

  await page.getByLabel('שם חבר חדש').fill('גדי')
  await button(page, 'הוסף').click()
  await button(page, 'חזרה').click()
  await button(page, 'מחיקה').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText(`תישאר אצל ${partner.username}.`)
  await button(dialog, 'מחיקה').click()
  const welcome = (p: Page) => p.getByText('ברוך הבא!', { exact: false })
  await expect(welcome(page)).toBeVisible({ timeout: 2000 })

  // The app closed and opened again, still with no connection
  const again = await page.context().newPage()
  await page.close()
  await again.goto(site.url)
  await expect(welcome(again)).toBeVisible()
  await expect(friend.getByText(`משותפת עם ${user}`)).toBeVisible()

  site.signal = 'up'
  await again.context().setOffline(false)
  const shares = () => again.evaluate(() => localStorage.getItem('share:groups'))
  await expect.poll(shares).toBe('{}')
  await friend.reload()
  await expect(friend.getByText('עוד אף אחד לא הצטרף')).toBeVisible()
  for (const name of ['אבי', 'בני', 'גדי']) await expect(button(friend, name)).toBeVisible()
  await again.reload()
  await expect(welcome(again)).toBeVisible()
})

test('what needs the server says so at once', async ({ page, site }) => {
  await visit(page, site)
  await disconnect(page, site)
  const soon = { timeout: 2000 }

  await page.goto(site.url)
  await button(page, 'גיבוי ענן').click()
  for (const [action, failure] of [
    ['שמור לענן', /השמירה נכשלה/],
    ['סנכרן מהענן', /הסנכרון נכשל/],
  ] as const) {
    await button(page, action).click()
    await expect(page.getByRole('alert')).toContainText(failure, soon)
  }

  await page.goto(`${site.url}/citations`)
  await expect(page.getByText(/ציטוטים שאורחים שלחו לא יופיעו/)).toBeVisible(soon)
  await page.goto(`${site.url}/guest/someone`)
  await page.getByLabel('טקסט הציטוט').fill('שלום')
  await page.getByLabel('מחבר').fill('אבי')
  await button(page, 'שלח ציטוט').click()
  await expect(page.getByRole('alert')).toHaveText('אין כרגע חיבור לשרת — נסה שוב', soon)
})

test('a signal too weak to answer opens what is on the phone', async ({ page, site }) => {
  await visit(page, site)
  site.signal = 'hang'
  await page.goto(`${site.url}/statistics`)
  await expect(title(page, 'סטטיסטיקות')).toBeVisible({ timeout: 2000 })
})

test('a new release opens on the next start, whole or not at all', async ({ page, site }) => {
  await visit(page, site)
  const before = await keptScript(page)

  // Its page arrives and its script doesn't
  site.release = next
  site.signal = 'hangScript'
  await page.goto(site.url)
  await expect(title(page, 'קבוצות שמורות')).toBeVisible()
  expect(await keptScript(page)).toBe(before)

  // A missing file is answered with the page, which must never be kept as the script
  site.signal = 'up'
  site.missing = '/assets/index-next.js'
  await page.goto(site.url)
  await expect(title(page, 'קבוצות שמורות')).toBeVisible()
  expect(await keptScript(page)).toBe(before)

  site.missing = ''
  await page.goto(site.url)
  await expect(title(page, 'קבוצות בגרסה הבאה')).toBeVisible()
  expect(await keptScript(page)).toBe('/assets/index-next.js')

  await disconnect(page, site)
  await page.goto(`${site.url}/group/g1/edit`)
  await expect(title(page, 'עריכת קבוצה')).toBeVisible()
  await page.goto(site.url)
  await expect(title(page, 'קבוצות בגרסה הבאה')).toBeVisible()
})

test('a list being made outlives a new release, with no connection either', async ({
  page,
  site,
}) => {
  await visit(page, site)
  await page.goto(site.url)
  await button(page, 'צור לוח שמירה').click()
  await button(page, 'הבא').click()
  await expect(title(page, 'הגדרת זמנים')).toBeVisible()

  site.release = next
  const other = await page.context().newPage()
  await other.goto(site.url)
  await expect(title(other, 'קבוצות בגרסה הבאה')).toBeVisible()
  await disconnect(page, site)

  await setTime(page, 0, '20:00')
  await setTime(page, 1, '00:00')
  await button(page, 'הבא').click()
  await expectStep(page, 3)
  await button(page, 'הבא').click()
  await button(page, 'צור לוח שמירה').click()
  await resultScheduleId(page)
  expect(await whatsAppText(page)).toContain('אבי')
})

/** What the browser holds for the site: one registration, whose push subscription lives as long as it does. */
const worker = (page: Page) =>
  page.evaluate(async () => {
    const registrations = await navigator.serviceWorker.getRegistrations()
    return registrations.map((r) => r.active && new URL(r.active.scriptURL).pathname)
  })

test('a phone with the old notifications worker moves to this one, and back if need be', async ({
  page,
  site,
}) => {
  site.release = old
  await page.goto(site.url)
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.register('/push-worker.js')
    await navigator.serviceWorker.ready
    await registration.update()
  })

  site.release = first
  await visit(page, site)
  expect(await worker(page)).toEqual(['/push-worker.js'])
  await disconnect(page, site)
  await page.goto(`${site.url}/statistics`)
  await expect(title(page, 'סטטיסטיקות')).toBeVisible()

  // A release with no list, such as the one before this worker, opens as the server gives it
  site.signal = 'up'
  await page.context().setOffline(false)
  site.release = old
  await page.goto(site.url)
  await expect(title(page, 'קבוצות שמורות')).toBeVisible()
  await expect(page.locator('#app-files')).toHaveCount(0)
})

test('nothing but the files of the app is kept', async ({ page, site }) => {
  await visit(page, site)
  site.release = next
  await page.goto(site.url)
  await expect(title(page, 'קבוצות בגרסה הבאה')).toBeVisible()
  const kept = await page.evaluate(async () => {
    const names = await caches.keys()
    const requests = await (await caches.open(names[0])).keys()
    return { names, paths: requests.map((r) => new URL(r.url).pathname) }
  })
  expect(kept.names).toEqual(['app'])
  expect(kept.paths.filter((p) => !/^\/($|assets\/|[\w-]+\.(png|webmanifest)$)/.test(p))).toEqual(
    [],
  )
})
