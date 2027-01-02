// One phone, closed and opened again, against the real api/kv.ts handler on the e2e suite's in-memory Redis.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.unmock('./cloudStorage')
vi.mock('@upstash/redis', () => import('../../e2e/server/fake-redis'))
vi.mock('@upstash/ratelimit', () => import('../../e2e/server/fake-ratelimit'))

import { Redis, resetFakeRedis } from '../../e2e/server/fake-redis'
import type { Citation, Group, Schedule } from '../shared/types'

const redis = new Redis()
let handler: (req: Request) => Promise<Response>

// By string, so tsc doesn't pull in api/, which this tsconfig doesn't cover.
beforeAll(async () => {
  handler = (await vi.importActual<{ default: typeof handler }>('../../api/kv')).default
})

type Body = Record<string, unknown> & { action: string; key?: string }
let calls: Body[]
let offline: boolean
/** Answers instead of the server. */
let answerInstead: ((body: Body) => Response | null) | null
/** Runs after the server handled a call and before the phone reads the answer. */
let beforeAnswer: ((body: Body) => void) | null

beforeEach(() => {
  resetFakeRedis()
  calls = []
  offline = false
  answerInstead = null
  beforeAnswer = null
  localStorage.setItem('username', 'dana')
  localStorage.setItem('deviceKeyHealed', '1')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    if (offline) throw new TypeError('Failed to fetch')
    const raw = init.body as string
    const body = JSON.parse(raw) as Body
    calls.push(body)
    const instead = answerInstead?.(body)
    if (instead) return instead
    const headers = {
      'content-type': 'application/json',
      'x-forwarded-for': crypto.randomUUID(), // never the same, as the server limits each address
      'content-length': String(new TextEncoder().encode(raw).length),
    }
    const res = await handler(
      new Request('http://localhost/api/kv', { method: 'POST', headers, body: raw }),
    )
    beforeAnswer?.(body)
    return res
  })
})

let stop: (() => void) | undefined
afterEach(() => {
  stop?.()
  stop = undefined
  vi.useRealTimers()
})

/** The app opened: new modules over the same storage. */
async function openApp() {
  stop?.()
  vi.resetModules()
  const app = {
    ...(await import('../features/groups/storage/groups')),
    ...(await import('../features/schedule/storage/schedules')),
    ...(await import('../features/statistics/storage/statistics')),
    ...(await import('../features/citations/storage/citations')),
    ...(await import('./backup')),
    ...(await import('./backupQueue')),
    ...(await import('./backupSync')),
    ...(await import('./syncFromCloud')),
  }
  stop = app.watchBackup()
  return app
}
type App = Awaited<ReturnType<typeof openApp>>

function connect() {
  offline = false
  window.dispatchEvent(new Event('online'))
}

/** The attempt that an edit starts has failed by then. */
const hasFailed = () => new Promise((resolve) => setTimeout(resolve, 5))

const allSent = (app: App) =>
  vi.waitFor(() => {
    expect(app.queuedKeys()).toEqual([])
    expect(app.isStatisticsResetPending()).toBe(false)
  })
const cloudKeys = async () =>
  (await redis.keys('dana:*')).map((key) => key.slice('dana:'.length)).sort()
const cloudGroup = (id: string) => redis.get<Group>(`dana:groups:${id}`)
const writes = () => calls.filter((c) => c.action === 'set' || c.action === 'del')
const tooMany = () =>
  new Response('{"error":"Too many requests"}', {
    status: 429,
    headers: { 'content-type': 'application/json' },
  })

const group = (id: string, name = id): Group => ({
  id,
  name,
  members: [],
  createdAt: '2026-01-01T00:00:00.000Z',
})

const list = (id: string, guard: string): Schedule => ({
  id,
  name: id,
  groupId: 'g1',
  createdAt: '2026-01-01T00:00:00.000Z',
  date: '2026-01-02',
  stations: [
    {
      stationConfigId: 's1',
      stationName: 'שער',
      stationType: 'time-based',
      participants: [
        {
          name: guard,
          startTime: '08:00',
          endTime: '09:00',
          date: '2026-01-02',
          durationMinutes: 60,
        },
      ],
    },
  ],
  unevenDistributionMode: 'equal-duration',
})

const cite = (id: string): Citation => ({ id, text: id, author: 'א. כהן', usedInListIds: [] })

describe('changes made with no connection', () => {
  it('reach the backup after closing the app, as they are by then, deletions included', async () => {
    let app = await openApp()
    app.upsertGroup(group('g1'))
    app.upsertGroup(group('old'))
    app.addSchedule(list('l1', 'אבי'))
    app.recordScheduleShifts(list('l1', 'אבי'))
    app.upsertCitation(cite('c1'))
    await allSent(app)
    expect(await cloudKeys()).toEqual(
      ['citations:c1', 'groups:g1', 'groups:old', 'schedules:g1:l1', 'statistics:אבי'].sort(),
    )

    offline = true
    app.upsertGroup(group('g1', 'first'))
    app.upsertGroup(group('g1', 'second'))
    app.upsertGroup(group('brief'))
    app.deleteGroup('brief')
    app.deleteGroup('old')
    app.deleteSchedule('l1')
    app.deleteCitation('c1')
    app.addSchedule(list('l2', 'בני'))
    app.recordScheduleShifts(list('l2', 'בני'))
    app = await openApp()
    expect(await cloudKeys()).toContain('groups:old')

    calls = []
    connect()
    await allSent(app)
    expect(await cloudKeys()).toEqual(['groups:g1', 'schedules:g1:l2', 'statistics:בני'].sort())
    expect((await cloudGroup('g1'))!.name).toBe('second')
    expect(writes().filter((c) => c.key === 'dana:groups:g1')).toHaveLength(1)
  })

  it('go up when the app is opened with a connection', async () => {
    let app = await openApp()
    offline = true
    app.upsertGroup(group('g1'))
    offline = false
    app = await openApp()
    await allSent(app)
    expect(await cloudKeys()).toEqual(['groups:g1'])
  })

  it('never come back from the backup once deleted, whether the deletion went up yet or not', async () => {
    await redis.set('dana:groups:g1', group('g1'))
    await redis.set('dana:groups:g2', group('g2'))
    localStorage.setItem('groups', JSON.stringify([group('g1')]))
    const app = await openApp()
    offline = true
    app.deleteGroup('g1')
    await hasFailed()
    offline = false

    // The restore reads the list of keys, and only then does the deletion get there
    const restore = app.syncFromCloud()
    await app.sendQueuedBackups()
    expect(await restore).toBe(true)
    expect(app.getGroups().map((g) => g.id)).toEqual(['g2'])
    expect(await cloudKeys()).toEqual(['groups:g2'])

    offline = true
    app.deleteGroup('g2')
    await hasFailed()
    offline = false
    localStorage.removeItem('synced')
    answerInstead = (body) => (body.action === 'del' ? tooMany() : null)
    await app.syncFromCloud()
    expect(app.getGroups()).toEqual([])
  })

  it('of one username never go to another', async () => {
    const app = await openApp()
    offline = true
    app.upsertGroup(group('g1'))
    localStorage.setItem('username', 'avi')
    expect(app.queuedKeys()).toEqual([])
    await hasFailed()
    connect()
    await app.sendQueuedBackups()
    expect(calls).toEqual([])
    localStorage.setItem('username', 'dana')
    await app.sendQueuedBackups()
    expect(await cloudKeys()).toEqual(['groups:g1'])
  })

  it('leave a backup that another device removed meanwhile empty', async () => {
    const app = await openApp()
    offline = true
    app.upsertGroup(group('g1'))
    await redis.set('dana:prefs:noBackup', true)
    connect()
    await allSent(app)
    expect(await cloudKeys()).toEqual(['prefs:noBackup'])
    expect(localStorage.getItem('noBackup')).toBe('1')
  })

  it('clear the statistics by a reset, then hold what was counted since', async () => {
    const app = await openApp()
    app.recordScheduleShifts(list('l1', 'אבי'))
    await allSent(app)
    await redis.set('dana:statistics:רק בענן', {})
    offline = true
    app.resetStatistics()
    app.recordScheduleShifts(list('l2', 'בני'))
    connect()
    await allSent(app)
    expect(await cloudKeys()).toEqual(['statistics:בני'])
  })
})

describe('order', () => {
  it('sends again what changed while it was on its way', async () => {
    const app = await openApp()
    beforeAnswer = ({ key }) => {
      if (key !== 'dana:groups:g1') return
      beforeAnswer = null
      app.upsertGroup(group('g1', 'later'))
      app.upsertGroup(group('g2'))
    }
    app.upsertGroup(group('g1', 'first'))
    await allSent(app)
    expect((await cloudGroup('g1'))!.name).toBe('later')
    expect(await cloudKeys()).toEqual(['groups:g1', 'groups:g2'])
  })

  it("does not bring back with the menu's upload what is deleted during it", async () => {
    const app = await openApp()
    offline = true
    for (const id of ['g1', 'g2', 'g3']) app.upsertGroup(group(id))
    offline = false
    beforeAnswer = ({ action }) => {
      if (action === 'set') app.deleteGroup('g3')
    }
    expect(await app.pushLocalToCloud()).toEqual([])
    await allSent(app)
    expect(await cloudKeys()).toEqual(['groups:g1', 'groups:g2'])
  })

  it('lets nothing queued in after the backup was removed', async () => {
    const app = await openApp()
    app.upsertGroup(group('g1'))
    app.upsertGroup(group('g2'))
    expect(await app.removeAllBackup()).toBe(true)
    app.upsertGroup(group('g3'))
    await allSent(app)
    expect(await cloudKeys()).toEqual(['backupSuspendedUntil', 'prefs:noBackup'])
  })
})

describe('a server that says no', () => {
  it('gives up on an item it will never take, and sends the rest', async () => {
    const app = await openApp()
    offline = true
    app.upsertGroup(group('big', 'x'.repeat(70_000)))
    app.upsertGroup(group('g1'))
    connect()
    await allSent(app)
    expect(await cloudKeys()).toEqual(['groups:g1'])
    expect(writes().filter((c) => c.key === 'dana:groups:big')).toHaveLength(1)
  })

  it('sends the rest before trying an item again that it failed on', async () => {
    const app = await openApp()
    offline = true
    app.upsertGroup(group('bad'))
    app.upsertGroup(group('g1'))
    await hasFailed()
    offline = false
    answerInstead = ({ key }) =>
      key === 'dana:groups:bad' ? new Response('{}', { status: 500 }) : null
    expect(await app.sendQueuedBackups()).toBe(false)
    expect(await app.sendQueuedBackups()).toBe(false)
    expect(await cloudKeys()).toEqual(['groups:g1'])
    expect(app.queuedKeys()).toEqual(['groups:bad'])
  })

  it('stops at the rate limit and goes on a minute later by itself', async () => {
    const app = await openApp()
    vi.useFakeTimers()
    answerInstead = ({ action }) => (action === 'set' ? tooMany() : null)
    app.upsertGroup(group('g1'))
    app.upsertGroup(group('g2'))
    await vi.advanceTimersByTimeAsync(1000)
    expect(writes()).toHaveLength(1)
    answerInstead = null
    await vi.advanceTimersByTimeAsync(60_000)
    expect(await cloudKeys()).toEqual(['groups:g1', 'groups:g2'])
  })

  it('sends a long queue without passing 60 calls in any minute', async () => {
    const app = await openApp()
    offline = true
    for (let i = 0; i < 100; i++) app.upsertGroup(group(`g${i}`))
    vi.useFakeTimers()
    const times: number[] = []
    answerInstead = () => {
      times.push(Date.now())
      return null
    }
    connect()
    await vi.advanceTimersByTimeAsync(3 * 60_000)
    expect(app.queuedKeys()).toEqual([])
    expect(await cloudKeys()).toHaveLength(100)
    const busiest = Math.max(
      ...times.map((t) => times.filter((u) => u >= t && u < t + 60_000).length),
    )
    expect(busiest).toBeLessThanOrEqual(45)
  })
})

describe('when it sends', () => {
  it('leaves a hidden app alone until it is back', async () => {
    const app = await openApp()
    offline = true
    app.upsertGroup(group('g1'))
    await hasFailed()
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    connect()
    expect(calls).toEqual([])
    visibility.mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    await allSent(app)
    visibility.mockRestore()
  })

  it('asks the server nothing while there is nothing to send', async () => {
    const app = await openApp()
    connect()
    expect(await app.sendQueuedBackups()).toBe(true)
    expect(calls).toEqual([])
  })

  it('keeps the change when the phone has no room to queue it', async () => {
    const app = await openApp()
    const { setItem } = localStorage
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === app.BACKUP_QUEUE_KEY) throw new DOMException('full', 'QuotaExceededError')
      setItem.call(localStorage, key, value)
    })
    app.upsertGroup(group('g1'))
    expect(app.getGroups()).toHaveLength(1)
  })
})
