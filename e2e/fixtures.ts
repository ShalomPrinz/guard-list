import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test'
import type { Citation, Group, Member, Schedule } from '../src/shared/types'

export { expect }

const KV = 'http://localhost:3001'

/** Direct access to the fake Redis behind /api/kv, for seeding and asserting the backup. */
export class KvStore {
  constructor(private request: APIRequestContext) {}

  async get<T = unknown>(key: string): Promise<T | null> {
    const res = await this.request.get(`${KV}/__store`, { params: { key } })
    return ((await res.json()) as { value: T | null }).value
  }

  async put(key: string, value: unknown): Promise<void> {
    await this.request.put(`${KV}/__store`, {
      params: { key },
      headers: { 'content-type': 'application/json' },
      data: JSON.stringify(value),
    })
  }
}

/** A username no other spec uses, so specs share one fake Redis without reset. */
export function uniqueName(prefix = 'u'): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
}

/** Signs `page` in as `username` on a device the fake KV already knows, skipping the gate. */
export async function signIn(page: Page, kv: KvStore, username: string): Promise<void> {
  const deviceId = `dev-${username}`
  await kv.put(`device:${username}`, deviceId)
  // Runs before every load, but seeds only once so a spec can clear or change it afterwards.
  await page.addInitScript(
    ({ username, deviceId }) => {
      if (localStorage.getItem('__e2e_signed_in')) return
      localStorage.setItem('__e2e_signed_in', '1')
      localStorage.setItem('username', username)
      localStorage.setItem('device_id', deviceId)
    },
    { username, deviceId },
  )
}

export interface SeedData {
  groups?: Group[]
  schedules?: Schedule[]
  citations?: Citation[]
}

/** Writes app data straight into localStorage, then reloads so the screens read it. */
export async function seed(page: Page, data: SeedData): Promise<void> {
  if (page.url() === 'about:blank') await page.goto('/')
  await page.evaluate((data) => {
    for (const [key, value] of Object.entries(data))
      localStorage.setItem(key, JSON.stringify(value))
  }, data)
  await page.reload()
}

export function member(name: string, extra: Partial<Member> = {}): Member {
  return { id: `m-${name}`, name, availability: 'base', role: 'warrior', ...extra }
}

export function group(name: string, members: (string | Member)[], id = `g-${name}`): Group {
  return {
    id,
    name,
    members: members.map((m) => (typeof m === 'string' ? member(m) : m)),
    createdAt: '2026-01-01T10:00:00.000Z',
  }
}

/** Fixed "now" every spec runs at, so start times and dates are deterministic. */
export const NOW = new Date('2026-01-15T20:00:00+02:00')

export const test = base.extend<{ kv: KvStore; user: string }>({
  kv: async ({ request }, use) => {
    await use(new KvStore(request))
  },
  // Depending on `user` signs the page in as a fresh user with the clock fixed at NOW.
  user: async ({ page, kv }, use) => {
    const username = uniqueName()
    await page.clock.setFixedTime(NOW)
    await signIn(page, kv, username)
    await use(username)
  },
})
