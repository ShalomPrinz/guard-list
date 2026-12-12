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

/** Puts `members` in one sharing group in KV, as groupCreate + groupJoin would, and returns it. */
export async function createSharingGroup(kv: KvStore, members: string[]): Promise<SharingGroup> {
  const groupId = `grp_${uniqueName('e2e')}`
  await kv.put(`group:${groupId}:members`, members)
  for (const m of members) await kv.put(`${m}:share:groupId`, groupId)
  return { groupId, members, joinedAt: NOW.getTime() }
}

/**
 * Seeds `username`'s citations (localStorage and their KV backup, which partners read) and,
 * optionally, their local sharing group. Waits out the startup cloud sync first so it can't race.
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
    await page.evaluate((g) => localStorage.setItem('share:group', JSON.stringify(g)), group)
  }
  await seed(page, { citations })
}

/** The citations currently in localStorage, to learn ids the app generated. */
export async function localCitations(page: Page): Promise<Citation[]> {
  return page.evaluate((): Citation[] => JSON.parse(localStorage.getItem('citations') ?? '[]'))
}
