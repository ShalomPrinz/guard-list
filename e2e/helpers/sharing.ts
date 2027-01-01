import type { Browser, BrowserContext, BrowserContextOptions, Page } from '@playwright/test'
import { test as base, expect, seed, signIn, uniqueName, NOW, type KvStore } from '../fixtures'
import type { Citation, GuestCitationSubmission, SharingGroup } from '../../src/shared/types'

export { expect }

export interface Peer {
  page: Page
  username: string
}

/** A context with the project's device, locale, timezone and baseURL, which browser.newContext() does not inherit. */
export async function newAppContext(
  browser: Browser,
  extra: BrowserContextOptions = {},
): Promise<BrowserContext> {
  const {
    baseURL,
    locale,
    timezoneId,
    viewport,
    userAgent,
    deviceScaleFactor,
    isMobile,
    hasTouch,
  } = base.info().project.use
  return browser.newContext({
    baseURL,
    locale,
    timezoneId,
    viewport,
    userAgent,
    deviceScaleFactor,
    isMobile,
    hasTouch,
    ...extra,
  })
}

// `partner` is a second signed-in user in its own context; `visitor` is a signed-out one.
export const test = base.extend<{ partner: Peer; visitor: Page }>({
  partner: async ({ browser, kv }, use) => {
    const context = await newAppContext(browser)
    const page = await context.newPage()
    const username = uniqueName()
    await page.clock.setFixedTime(NOW)
    await signIn(page, kv, username)
    await use({ page, username })
    await context.close()
  },
  visitor: async ({ browser }, use) => {
    const context = await newAppContext(browser)
    await use(await context.newPage())
    await context.close()
  },
})

export function citation(
  id: string,
  text: string,
  author: string,
  createdByUsername?: string,
): Citation {
  return { id, text, author, usedInListIds: [], createdByUsername }
}

export function submission(
  id: string,
  text: string,
  author: string,
  ageMs = 0,
): GuestCitationSubmission {
  return { id, text, author, submittedAt: NOW.getTime() - ageMs }
}

/** An old sharing group's member list in KV; `seedSharing` puts each phone in it. */
export async function createSharingGroup(kv: KvStore, members: string[]): Promise<SharingGroup> {
  const groupId = `grp_${uniqueName('e2e')}`
  await kv.put(`group:${groupId}:members`, members)
  return { groupId, members, joinedAt: NOW.getTime() }
}

/**
 * Seeds `username`'s citations (localStorage and their KV backup) and, optionally, their old
 * sharing group, which then moves to its collection. Waits out the startup cloud sync first so it can't race.
 */
export async function seedSharing(
  page: Page,
  kv: KvStore,
  username: string,
  { citations = [], group }: { citations?: Citation[]; group?: SharingGroup },
): Promise<void> {
  await page.goto('/')
  await expect.poll(() => page.evaluate(() => localStorage.getItem('synced'))).toBe('1')
  for (const c of citations) await kv.put(`${username}:citations:${c.id}`, c)
  if (group) {
    // Not before the first sync is over, which would find the group and move it at once.
    await kv.put(`${username}:share:groupId`, group.groupId)
    await page.evaluate((g) => localStorage.setItem('share:group', JSON.stringify(g)), group)
  }
  await seed(page, { citations })
}

/** The citations currently in localStorage, to learn ids the app generated. */
export async function localCitations(page: Page): Promise<Citation[]> {
  return page.evaluate((): Citation[] => JSON.parse(localStorage.getItem('citations') ?? '[]'))
}

/** Switches the citations page to one of its tabs. */
export async function openTab(page: Page, name: 'שלי' | 'משותף'): Promise<void> {
  await page.getByRole('button', { name, exact: true }).click()
}

/** Starts a shared collection as the user would; returns the join link its WhatsApp message carries. */
export async function startCollection(page: Page): Promise<string> {
  await page
    .context()
    .route(/^https:\/\/wa\.me\//, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<p>wa</p>' }),
    )
  await page.goto('/citations')
  await openTab(page, 'משותף')
  await page.getByRole('button', { name: 'התחל אוסף משותף' }).click()
  const invitation = page.getByRole('region', { name: 'הזמנה לאוסף המשותף' })
  const popupPromise = page.waitForEvent('popup')
  await invitation.getByRole('button', { name: 'שלח בוואצאפ' }).click()
  const popup = await popupPromise
  await popup.waitForURL(/^https:\/\/wa\.me\//)
  const text = new URL(popup.url()).searchParams.get('text') ?? ''
  await popup.close()
  await page.getByRole('button', { name: 'סגור' }).click()
  // Its citations are on the server once nothing is left to answer.
  await page.waitForLoadState('networkidle')
  return text.split('\n')[1]
}

export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

/** Shares the open group as a user would; returns the link that the copy button gives. */
export async function makeLink(page: Page): Promise<string> {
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
