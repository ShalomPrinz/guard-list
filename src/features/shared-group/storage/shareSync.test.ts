// Several phones against the real api/kv.ts handler on the e2e suite's in-memory Redis. Each phone has its
// own storage and its own copy of the modules, as each is an app of its own.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.unmock('../../../services/cloudStorage')
vi.mock('@upstash/redis', () => import('../../../../e2e/server/fake-redis'))
vi.mock('@upstash/ratelimit', () => import('../../../../e2e/server/fake-ratelimit'))

import { Redis, resetFakeRedis } from '../../../../e2e/server/fake-redis'
import { createLocalStorageMock } from '../../../shared/testing/localStorageMock'
import type { Group, Member, Schedule } from '../../../shared/types'
import { itemValue, toItems, type ItemValue } from '../logic/items'

const redis = new Redis()

let handler: (req: Request) => Promise<Response>

// By string, so tsc doesn't pull in api/, which this tsconfig doesn't cover.
beforeAll(async () => {
  handler = (await vi.importActual<{ default: typeof handler }>('../../../../api/kv')).default
})

type Body = Record<string, unknown> & {
  action: string
  changes?: { key: string }[]
  set?: Record<string, unknown> // of a backup's batch
}
let calls: Body[]
let offline: boolean
/** Answers instead of the server. */
let answerInstead: ((body: Body) => Response | null) | null
/** Runs after the server handled a call and before the phone reads the answer; may throw to lose it. */
let beforeAnswer: ((body: Body) => void | Promise<void>) | null

beforeEach(() => {
  resetFakeRedis()
  calls = []
  offline = false
  answerInstead = null
  beforeAnswer = null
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
    await beforeAnswer?.(body)
    return res
  })
})

afterEach(() => vi.useRealTimers())

async function loadModules() {
  vi.resetModules()
  return {
    ...(await import('../../groups/storage/groups')),
    ...(await import('../../schedule/storage/schedules')),
    ...(await import('../../statistics/storage/statistics')),
    ...(await import('../../../services/syncFromCloud')),
    ...(await import('../../../services/backupSync')),
    ...(await import('./shares')),
    ...(await import('./shareSync')),
  }
}
type Modules = Awaited<ReturnType<typeof loadModules>>
type Phone = { storage: Storage; app: Modules }

async function phone(username: string): Promise<Phone> {
  const storage = createLocalStorageMock()
  storage.setItem('username', username)
  return { storage, app: await loadModules() }
}

/** Runs something on one phone; its storage is the browser's meanwhile. */
function on<T>({ storage, app }: Phone, run: (app: Modules) => T): T {
  vi.stubGlobal('localStorage', storage)
  return run(app)
}

/** The same phone after closing the app and opening it again. */
const reopened = async ({ storage }: Phone): Promise<Phone> => ({
  storage,
  app: await loadModules(),
})

const member = (id: string, more: Partial<Member> = {}): Member => ({
  id,
  name: `חייל ${id}`,
  availability: 'base',
  role: 'warrior',
  ...more,
})

const group = (members: Member[], more: Partial<Group> = {}): Group => ({
  id: 'g1',
  name: 'מחלקה 1',
  members,
  createdAt: '2026-01-01T00:00:00.000Z',
  ...more,
})

function list(id: string, names: string[], more: Partial<Schedule> = {}): Schedule {
  return {
    id,
    name: `רשימה ${id}`,
    groupId: 'g1',
    createdAt: new Date().toISOString(),
    date: '2026-01-02',
    stations: [
      {
        stationConfigId: 's1',
        stationName: 'שער',
        stationType: 'time-based',
        participants: names.map((name) => ({
          name,
          startTime: '08:00',
          endTime: '09:00',
          date: '2026-01-02',
          durationMinutes: 60,
        })),
      },
    ],
    unevenDistributionMode: 'equal-duration',
    ...more,
  }
}

function saveList(app: Modules, saved: Schedule) {
  app.upsertSchedule(saved)
  app.recordScheduleShifts(saved)
}

const backUp = (p: Phone) => on(p, (app) => app.sendQueuedBackups())
const sync = (p: Phone, id = 'g1') => on(p, (app) => app.syncShare(id))
const edit = (p: Phone, id: string, change: Partial<Member>) =>
  on(p, (app) => app.updateMember('g1', id, (m) => ({ ...m, ...change })))
const remove = (p: Phone, id: string) =>
  on(p, (app) =>
    app.updateGroup('g1', (g) => ({ ...g, members: g.members.filter((m) => m.id !== id) })),
  )
const add = (p: Phone, m: Member) =>
  on(p, (app) => app.updateGroup('g1', (g) => ({ ...g, members: [...g.members, m] })))
const find = (p: Phone, id: string) =>
  on(p, (app) => app.getGroupById('g1')?.members.find((m) => m.id === id))
const memberIds = (p: Phone) => on(p, (app) => app.getGroupById('g1')?.members.map((m) => m.id))
const listIds = (p: Phone, groupId = 'g1') =>
  on(p, (app) =>
    app
      .getSchedules()
      .filter((l) => l.groupId === groupId)
      .map((l) => l.id),
  )
const hours = (p: Phone) =>
  on(p, (app) =>
    Object.fromEntries(
      Object.entries(app.getStatistics().participants).map(([name, s]) => [name, s.totalMinutes]),
    ),
  )
/** Deletes the group from one phone; resolves false when the server couldn't be told yet. */
const leave = (p: Phone) =>
  on(p, (app) => {
    app.leaveSharedGroup('g1')
    return app.finishLeaving('g1')
  })
const share = (p: Phone) => on(p, (app) => app.getShare('g1')!)
const waitingKeys = (p: Phone) => Object.keys(share(p).pending)
const backedUpKeys = async (username: string) => (await redis.keys(`${username}:*`)).sort()

async function invite(p: Phone): Promise<string> {
  const result = await on(p, (app) => app.inviteToGroup('g1'))
  expect(result).toHaveProperty('invite')
  return (result as { invite: string }).invite
}

/** Dana's group with members a, b and c and one list, shared with Avi. */
async function twoPhones() {
  const dana = await phone('dana')
  on(dana, (app) => {
    app.upsertGroup(group([member('a'), member('b'), member('c')]))
    saveList(app, list('l1', ['חייל a']))
  })
  const link = await invite(dana)
  const avi = await phone('avi')
  expect(await on(avi, (app) => app.joinGroup(link))).toEqual({ status: 'joined', groupId: 'g1' })
  return { dana, avi, link }
}

const copyOf = (p: Phone) =>
  on(p, (app) => {
    const { places, uncounted } = app.getShare('g1')!
    const lists = app.getSchedules().filter((l) => l.groupId === 'g1')
    return { group: app.getGroupById('g1')!, lists, places, uncounted }
  })

/** All that must end up the same on every phone. */
function everything(p: Phone) {
  return on(p, (app) => {
    const { places, uncounted, pending } = app.getShare('g1')!
    const g = app.getGroupById('g1')!
    const plain = (value: unknown): unknown =>
      value && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(
            Object.entries(value)
              .sort(([a], [b]) => (a < b ? -1 : 1))
              .map(([k, v]) => [k, plain(v)]),
          )
        : value
    const history = Object.entries(app.getStatistics().participants).map(([name, s]) => [
      name,
      s.history.map((r) => JSON.stringify(plain(r))).sort(),
    ])
    return {
      group: { ...g, members: g.members.map(plain) },
      lists: app.getSchedules().filter((l) => l.groupId === 'g1'),
      places: plain(places),
      uncounted: [...uncounted].sort(),
      history: plain(Object.fromEntries(history)),
      pending,
    }
  })
}

describe('sharing and joining', () => {
  it('gives the friend the members with their details, the lists and the hours, in the same order', async () => {
    const dana = await phone('dana')
    on(dana, (app) => {
      app.upsertGroup(
        group([
          member('z', { availability: 'home', details: { birthday: { day: 29, month: 2 } } }),
          member('a', { role: 'commander', commanderRank: 'platoon-commander' }),
          member('m', { role: 'commander', details: { habits: ['קפה'], note: 'הערה' } }),
        ]),
      )
      // Edited after the other, yet still the earlier one on Home
      saveList(app, list('l2', ['חייל z'], { createdAt: '2026-03-01T00:00:00.000Z' }))
      saveList(app, list('l1', ['חייל a'], { createdAt: '2026-02-01T00:00:00.000Z' }))
    })
    const link = await invite(dana)
    const avi = await phone('avi')
    await on(avi, (app) => app.joinGroup(link))
    expect(everything(avi)).toEqual(everything(dana))
    expect(memberIds(avi)).toEqual(['z', 'a', 'm'])
    expect(listIds(avi)).toEqual(['l2', 'l1'])
    expect(hours(avi)).toEqual({ 'חייל z': 60, 'חייל a': 60 })
    expect(share(avi).people).toEqual(['dana', 'avi'])
  })

  it('leaves the phone that shares exactly as it was', async () => {
    const dana = await phone('dana')
    on(dana, (app) => {
      app.upsertGroup(group([member('a', { details: { note: 'x' }, commanderRank: undefined })]))
      app.upsertGroup(group([member('q')], { id: 'g2' }))
      saveList(app, list('l1', ['חייל a']))
      saveList(app, list('o1', ['חייל q'], { groupId: 'g2' }))
    })
    const keys = ['groups', 'schedules', 'statistics']
    const before = keys.map((k) => dana.storage.getItem(k))
    await invite(dana)
    await sync(dana)
    expect(keys.map((k) => dana.storage.getItem(k))).toEqual(before)
    expect(JSON.stringify(calls.filter((c) => c.action.startsWith('sharedGroup')))).not.toMatch(
      /"g2"|:o1"/,
    )
  })

  it('gives the same link until someone uses it, or a new one when asked', async () => {
    const dana = await phone('dana')
    on(dana, (app) => app.upsertGroup(group([member('a')])))
    const first = await invite(dana)
    expect(await invite(dana)).toBe(first)
    const second = (await on(dana, (app) => app.inviteToGroup('g1', { renew: true }))) as {
      invite: string
    }
    expect(second.invite).not.toBe(first)
    const avi = await phone('avi')
    expect(await on(avi, (app) => app.joinGroup(first))).toEqual({ status: 'cancelled' })
    expect((await on(avi, (app) => app.joinGroup(second.invite))).status).toBe('joined')
    const noa = await phone('noa')
    expect(await on(noa, (app) => app.joinGroup(second.invite))).toEqual({ status: 'used' })
    expect(await on(noa, (app) => app.joinGroup('z'.repeat(43)))).toEqual({ status: 'notFound' })
    expect(on(noa, (app) => app.getGroups())).toEqual([])
    await sync(dana)
    expect(await invite(dana)).not.toBe(second.invite)
  })

  it('goes on from where a sharing was cut off, and gives no link before everything is there', async () => {
    const dana = await phone('dana')
    on(dana, (app) => app.upsertGroup(group([member('a')])))
    offline = true
    expect(await on(dana, (app) => app.inviteToGroup('g1'))).toBe('unreachable')
    offline = false
    // The server creates it and the answer is lost
    beforeAnswer = () => {
      throw new TypeError('lost')
    }
    expect(await on(dana, (app) => app.inviteToGroup('g1'))).toBe('unreachable')
    beforeAnswer = null
    const again = await reopened(dana)
    const link = await invite(again)
    const avi = await phone('avi')
    await on(avi, (app) => app.joinGroup(link))
    expect(memberIds(avi)).toEqual(['a'])
    expect(await on(dana, (app) => app.inviteToGroup('nope'))).toBe('noGroup')
  })

  it('shares a big group in several calls the server accepts', async () => {
    const dana = await phone('dana')
    const names = Array.from({ length: 60 }, (_, i) => `חייל עם שם ארוך ${i}`)
    on(dana, (app) => {
      app.upsertGroup(
        group(
          names.map((name, i) =>
            member(`m${i}`, { name, availability: 'home', details: { habits: ['א'], note: 'ב' } }),
          ),
        ),
      )
      for (let i = 0; i < 12; i++) saveList(app, list(`l${i}`, names))
      // Too big for any call: it must not hold back the rest
      app.updateMember('g1', 'm5', (m) => ({ ...m, details: { note: 'א'.repeat(40_000) } }))
    })
    const link = await invite(dana)
    expect(calls.filter((c) => c.action === 'sharedGroupSync').length).toBeGreaterThan(2)
    const avi = await phone('avi')
    await on(avi, (app) => app.joinGroup(link))
    expect(memberIds(avi)).toHaveLength(60)
    expect(listIds(avi)).toHaveLength(12)
    expect(waitingKeys(dana)).toEqual(['note:m5'])
  })

  it('opens again by the same link, on this phone and on a new one of the same person', async () => {
    const { dana, avi, link } = await twoPhones()
    edit(avi, 'a', { name: 'ממתין' })
    expect((await on(avi, (app) => app.joinGroup(link))).status).toBe('alreadyIn')
    expect(find(avi, 'a')!.name).toBe('ממתין')
    await sync(avi)
    const newPhone = await phone('avi')
    expect((await on(newPhone, (app) => app.joinGroup(link))).status).toBe('joined')
    await sync(dana)
    expect(everything(newPhone)).toEqual(everything(dana))
    expect(share(newPhone).people).toEqual(['dana', 'avi'])
  })
})

describe('two people editing', () => {
  it('keeps both changes when they touch different things of one person, one phone offline', async () => {
    const { dana, avi } = await twoPhones()
    offline = true
    edit(avi, 'a', { name: 'שם חדש' })
    edit(avi, 'a', { availability: 'home' })
    on(avi, (app) => app.updateMember('g1', 'a', (m) => ({ ...m, details: { note: 'מאבי' } })))
    expect(await sync(avi)).toBe('unreachable')
    offline = false
    edit(dana, 'a', { role: 'commander', commanderRank: 'sergeant' })
    on(dana, (app) =>
      app.updateMember('g1', 'a', (m) => ({
        ...m,
        details: { birthday: { day: 1, month: 5, year: 2004 }, habits: ['ריצה'] },
      })),
    )
    on(dana, (app) => app.updateGroup('g1', (g) => ({ ...g, name: 'מחלקה 2' })))
    await sync(dana)
    await sync(avi)
    await sync(dana)
    expect(find(dana, 'a')).toEqual({
      id: 'a',
      name: 'שם חדש',
      availability: 'home',
      role: 'commander',
      commanderRank: 'sergeant',
      details: { birthday: { day: 1, month: 5, year: 2004 }, habits: ['ריצה'], note: 'מאבי' },
    })
    expect(everything(avi)).toEqual(everything(dana))
    expect(on(avi, (app) => app.getGroupById('g1')!.name)).toBe('מחלקה 2')
  })

  it('leaves the later change of the same thing, whoever sends first', async () => {
    const { dana, avi } = await twoPhones()
    vi.useFakeTimers({ toFake: ['Date'] })
    edit(avi, 'a', { name: 'ישן' })
    vi.setSystemTime(Date.now() + 60_000)
    edit(dana, 'a', { name: 'חדש' })
    await sync(dana)
    await sync(avi)
    expect(find(avi, 'a')!.name).toBe('חדש')
    await sync(dana)
    expect(find(dana, 'a')!.name).toBe('חדש')
  })

  // In the same millisecond the change still goes out with this sync; a later one waits for the next
  it.each([
    { later: 0, left: [] },
    { later: 1, left: ['member:a', 'member:new'] },
  ])(
    'keeps a change made $later ms into the call that sent the one before it',
    async ({ later, left }) => {
      const { dana, avi } = await twoPhones()
      vi.useFakeTimers({ toFake: ['Date'] })
      edit(avi, 'a', { name: 'אחד' })
      // The second change is marked 1 ms after the first at least, and that is still before this sync
      vi.setSystemTime(Date.now() + 5)
      beforeAnswer = () => {
        beforeAnswer = null
        vi.setSystemTime(Date.now() + later)
        edit(avi, 'a', { name: 'שתיים' })
        add(avi, member('new'))
      }
      await sync(avi)
      expect(find(avi, 'a')!.name).toBe('שתיים')
      expect(waitingKeys(avi).sort()).toEqual(left)
      await sync(avi)
      await sync(dana)
      expect(find(dana, 'a')!.name).toBe('שתיים')
      expect(memberIds(dana)).toContain('new')
      expect(everything(avi)).toEqual(everything(dana))
    },
  )

  it('sends again after a call the server took and the phone never heard about', async () => {
    const { dana, avi } = await twoPhones()
    edit(avi, 'a', { name: 'שונה' })
    remove(avi, 'b')
    beforeAnswer = () => {
      throw new TypeError('lost')
    }
    expect(await sync(avi)).toBe('unreachable')
    beforeAnswer = null
    expect(waitingKeys(avi)).toContain('member:a')
    await sync(dana)
    edit(dana, 'c', { name: 'גם דנה' })
    await sync(dana)
    expect(await sync(avi)).toBe('synced')
    expect(everything(avi)).toEqual(everything(dana))
    expect(memberIds(avi)).toEqual(['a', 'c'])
  })

  it('never brings back someone who was removed, also by a later edit of an offline phone', async () => {
    const { dana, avi } = await twoPhones()
    remove(dana, 'b')
    await sync(dana)
    edit(avi, 'b', { name: 'עדיין כאן' })
    on(avi, (app) => app.updateMember('g1', 'b', (m) => ({ ...m, details: { note: 'x' } })))
    await sync(avi)
    await sync(dana)
    expect(memberIds(avi)).toEqual(['a', 'c'])
    expect(everything(avi)).toEqual(everything(dana))
  })

  it('takes both removing the same person and the same list', async () => {
    const { dana, avi } = await twoPhones()
    for (const p of [dana, avi]) {
      remove(p, 'a')
      on(p, (app) => app.deleteSchedule('l1'))
    }
    await sync(dana)
    await sync(avi)
    await sync(dana)
    expect(everything(avi)).toEqual(everything(dana))
    expect(memberIds(dana)).toEqual(['b', 'c'])
    expect(listIds(dana)).toEqual([])
    expect(hours(avi)).toEqual({})
  })

  it('gives people both added at once the same order on every phone', async () => {
    const { dana, avi } = await twoPhones()
    add(dana, member('y'))
    add(avi, member('x'))
    add(avi, member('w'))
    await sync(dana)
    await sync(avi)
    await sync(dana)
    expect(memberIds(dana)).toEqual(memberIds(avi))
    expect(memberIds(dana)!.slice(0, 3)).toEqual(['a', 'b', 'c'])
  })

  it('takes nothing from a failed, empty or broken answer', async () => {
    const { avi } = await twoPhones()
    const before = everything(avi)
    const answers = [
      () => new Response('{}', { status: 500 }),
      () => new Response('{"error":"Too many requests"}', { status: 429 }),
      () => new Response('<html>', { status: 200 }),
      () => new Response('{"error":"Forbidden"}', { status: 403 }),
    ]
    for (const answer of answers) {
      answerInstead = answer
      expect(await sync(avi)).toBe('unreachable')
      expect({ ...everything(avi) }).toEqual(before)
    }
    // Everything asked for, nothing given
    const again = await reopened(avi)
    answerInstead = () => new Response('{"rev":0,"full":true,"items":[],"people":[]}')
    await sync(again)
    answerInstead = null
    expect(everything(again).group).toEqual(before.group)
    expect(everything(again).lists).toEqual(before.lists)
    const item = (key: string, value: unknown) => ({ key, value })
    answerInstead = () =>
      Response.json({
        rev: 99,
        full: false,
        items: [
          item('member:a', { name: 5, place: 0 }),
          item('birthday:a', { day: 31, month: 2 }),
          item('list:l1', { list: { id: 'l1' }, place: 1 }),
          item('list:l9', { list: { ...list('l8', []) }, place: 1 }),
          item('future:a', { x: 1 }),
          item('group', {}),
          { key: 'habits:a', value: null },
        ],
      })
    await sync(again)
    expect(everything(again).group).toEqual(before.group)
    expect(everything(again).lists).toEqual(before.lists)
  })
})

describe('lists and hours', () => {
  it('shows a list made, renamed, swapped or deleted by the other, with its hours', async () => {
    const { dana, avi } = await twoPhones()
    on(avi, (app) => saveList(app, list('l2', ['חייל b', 'חייל a'])))
    await sync(avi)
    await sync(dana)
    expect(listIds(dana)).toEqual(['l1', 'l2'])
    expect(hours(dana)).toEqual({ 'חייל a': 120, 'חייל b': 60 })
    on(dana, (app) => {
      app.updateScheduleName('l2', 'לילה')
      app.updateScheduleStations('l2', { stations: list('l2', ['חייל c']).stations })
      app.updateScheduleCustomText('l2', 'טקסט')
    })
    await sync(dana)
    await sync(avi)
    expect(hours(avi)).toEqual({ 'חייל a': 60, 'חייל c': 60 })
    expect(on(avi, (app) => app.getScheduleById('l2'))).toMatchObject({
      name: 'לילה',
      customWhatsAppText: 'טקסט',
    })
    expect(everything(avi)).toEqual(everything(dana))
    on(avi, (app) => app.deleteSchedule('l2'))
    await sync(avi)
    await sync(dana)
    expect(listIds(dana)).toEqual(['l1'])
    expect(hours(dana)).toEqual({ 'חייל a': 60 })
  })

  it('clears the hours of the group for both on a reset, and only of that group', async () => {
    const { dana, avi } = await twoPhones()
    on(avi, (app) => {
      app.upsertGroup(group([member('q')], { id: 'own' }))
      saveList(app, list('o1', ['חייל q'], { groupId: 'own' }))
    })
    on(dana, (app) => app.resetStatistics())
    await sync(dana)
    await sync(avi)
    expect(hours(avi)).toEqual({ 'חייל q': 60 })
    // One saved again counts again, also where the reset hasn't arrived
    on(avi, (app) => saveList(app, app.getScheduleById('l1')!))
    await sync(avi)
    await sync(dana)
    expect(hours(dana)).toEqual({ 'חייל a': 60 })
    expect(everything(dana).uncounted).toEqual([])
  })

  it('keeps hours cleared before the sharing cleared, for both', async () => {
    const dana = await phone('dana')
    on(dana, (app) => {
      app.upsertGroup(group([member('a')]))
      saveList(app, list('l1', ['חייל a']))
      app.resetStatistics()
      saveList(app, list('l2', ['חייל a']))
    })
    const link = await invite(dana)
    const avi = await phone('avi')
    await on(avi, (app) => app.joinGroup(link))
    expect(hours(avi)).toEqual({ 'חייל a': 60 })
    const again = await reopened(dana)
    await sync(again)
    expect(hours(again)).toEqual({ 'חייל a': 60 })
  })
})

describe('an older version of the app in another tab', () => {
  it('can not overwrite the group, and a restart repairs what it wrote here', async () => {
    const { dana, avi } = await twoPhones()
    const stale = avi.storage.getItem('groups')!
    edit(dana, 'a', { name: 'חדש' })
    add(dana, member('d'))
    remove(dana, 'b')
    await sync(dana)
    await sync(avi)
    // It saves the whole group it holds, and marks nothing
    avi.storage.setItem('groups', stale)
    await sync(avi)
    await sync(dana)
    expect(memberIds(dana)).toEqual(['a', 'c', 'd'])
    expect(find(dana, 'a')!.name).toBe('חדש')
    const again = await reopened(avi)
    await sync(again)
    expect(everything(again)).toEqual(everything(dana))
  })

  it('still sends a person or a list that was added there, once the group is read whole', async () => {
    const { dana, avi } = await twoPhones()
    const groups = on(avi, (app) => app.getGroups())
    groups[0].members.push(member('old-tab'))
    avi.storage.setItem('groups', JSON.stringify(groups))
    on(avi, (app) => app.saveSchedules([...app.getSchedules(), list('l7', ['חייל c'])]))
    on(avi, (app) => app.requestFullReads())
    await sync(avi)
    await sync(avi)
    await sync(dana)
    expect(memberIds(dana)).toEqual(['a', 'b', 'c', 'old-tab'])
    expect(listIds(dana)).toEqual(['l1', 'l7'])
    expect(everything(avi)).toEqual(everything(dana))
  })

  it('brings back a group or lists that were wiped here', async () => {
    const { dana, avi } = await twoPhones()
    avi.storage.removeItem('groups')
    await sync(avi)
    expect(memberIds(avi)).toEqual(['a', 'b', 'c'])
    avi.storage.removeItem('schedules')
    const again = await reopened(avi)
    await sync(again)
    expect(everything(again)).toEqual(everything(dana))
  })

  it('takes a newer answer of another tab over its own', async () => {
    const { dana, avi } = await twoPhones()
    const otherTab = await reopened(avi)
    edit(dana, 'a', { name: 'אחד' })
    await sync(dana)
    beforeAnswer = async () => {
      beforeAnswer = null
      edit(dana, 'a', { name: 'שתיים' })
      await sync(dana)
      await sync(otherTab)
      on(avi, () => {})
    }
    expect(await sync(avi)).toBe('synced')
    expect(find(avi, 'a')!.name).toBe('שתיים')
    expect(everything(avi)).toEqual(everything(dana))
  })
})

describe('the backup', () => {
  it('holds nothing of the group for a phone that joined, whatever it does', async () => {
    const { dana, avi } = await twoPhones()
    on(avi, (app) => {
      app.upsertGroup(group([member('q')], { id: 'own', name: 'שלי' }))
      saveList(app, list('o1', ['חייל a'], { groupId: 'own' }))
      saveList(app, list('l2', ['חייל a', 'חייל b']))
    })
    edit(avi, 'a', { name: 'שונה' })
    await sync(avi)
    edit(dana, 'b', { name: 'גם' })
    await sync(dana)
    await sync(avi)
    await backUp(avi)
    await on(avi, (app) => app.pushLocalToCloud())
    await on(avi, (app) => app.restoreAtLogin())
    await backUp(avi)
    const own = ['avi:groups:own', 'avi:schedules:own:o1', 'avi:statistics:חייל a']
    const keys = (await backedUpKeys('avi')).filter((k) => !/:(prefs|device)/.test(k))
    expect(keys).toEqual(own)
    const stats = await redis.get<{ history: { scheduleId: string }[]; totalMinutes: number }>(
      own[2],
    )
    expect(stats!.history.map((r) => r.scheduleId)).toEqual(['o1'])
    expect(stats!.totalMinutes).toBe(60)
    // Nor after a reset, or after deleting the group here, though its lists stay
    on(avi, (app) => {
      app.resetStatistics()
      saveList(app, list('l3', ['חייל b']))
    })
    await leave(avi)
    await backUp(avi)
    await on(avi, (app) => app.pushLocalToCloud())
    const sets = calls.flatMap((c) => (c.username === 'avi' ? Object.entries(c.set ?? {}) : []))
    expect(sets.length).toBeGreaterThan(5)
    expect(JSON.stringify(sets)).not.toMatch(/"g1"|"l[123]"/)
  })

  it('goes on for the phone that shared, with what the friend does, and says it is shared', async () => {
    const { dana, avi } = await twoPhones()
    edit(avi, 'a', { name: 'מאבי' })
    on(avi, (app) => {
      saveList(app, list('l2', ['חייל b']))
      app.deleteSchedule('l1')
    })
    await sync(avi)
    await sync(dana)
    await backUp(dana)
    const saved = await redis.get<Group>('dana:groups:g1')
    expect(saved!.members[0].name).toBe('מאבי')
    expect(saved!.shared).toBe(true)
    expect(await redis.keys('dana:schedules:*')).toEqual(['dana:schedules:g1:l2'])
    expect(on(dana, (app) => app.getGroupById('g1'))).not.toHaveProperty('shared')
    const { shareId, invite: link } = share(dana)
    const backup = JSON.stringify(calls.flatMap((c) => Object.entries(c.set ?? {})))
    expect(backup).toContain('dana:groups:g1')
    expect(backup).not.toContain(shareId)
    expect(backup).not.toContain(dana.storage.getItem('share:phoneKey'))
    if (link) expect(backup).not.toContain(link)
  })

  it('gives whoever shared a private copy, which a new link of the friend connects again', async () => {
    const { dana, avi } = await twoPhones()
    await backUp(dana)
    expect(await redis.get('dana:groups:g1')).toHaveProperty('shared')
    const newPhone = await phone('dana')
    await on(newPhone, (app) => app.syncFromCloud())
    expect(on(newPhone, (app) => app.getGroupById('g1'))).toHaveProperty('shared', true)
    expect(share(newPhone)).toBeUndefined()
    // Meanwhile each side goes on
    remove(newPhone, 'c')
    add(newPhone, member('mine'))
    on(newPhone, (app) => saveList(app, list('l5', ['חייל b'])))
    remove(avi, 'b')
    edit(avi, 'a', { name: 'מאבי' })
    on(avi, (app) => saveList(app, list('l6', ['חייל c'])))
    await sync(avi)

    const link = await invite(avi)
    expect((await on(newPhone, (app) => app.joinGroup(link))).status).toBe('joined')
    await sync(newPhone)
    await sync(avi)
    expect(everything(newPhone)).toEqual(everything(avi))
    expect(memberIds(avi)).toEqual(expect.arrayContaining(['a', 'c', 'mine']))
    expect(memberIds(avi)).toHaveLength(3)
    expect(listIds(avi)).toEqual(['l1', 'l5', 'l6'])
    expect(on(newPhone, (app) => app.getGroupById('g1'))).not.toHaveProperty('shared')
    // Its username already opened this group, so it is the one that keeps the backup
    expect(share(newPhone).joined).toBe(false)
    expect(share(dana).joined).toBe(false)
    expect(share(avi).joined).toBe(true)
  })
})

describe('leaving', () => {
  it('deletes the group from this phone alone, after sending what waits', async () => {
    const { dana, avi } = await twoPhones()
    edit(avi, 'a', { name: 'אחרון' })
    expect(await leave(avi)).toBe(true)
    expect(on(avi, (app) => app.getGroups())).toEqual([])
    expect(listIds(avi)).toEqual(['l1'])
    expect(await sync(avi)).toBe('notShared')
    await sync(dana)
    expect(memberIds(dana)).toEqual(['a', 'b', 'c'])
    expect(find(dana, 'a')!.name).toBe('אחרון')
    expect(share(dana).people).toEqual(['dana'])
    // The one who shared can go too, and the server keeps nothing
    expect(await leave(dana)).toBe(true)
    expect((await redis.keys('sharedGroup:*')).length).toBe(0)
    expect(on(dana, (app) => app.getShares())).toEqual({})
    await vi.waitFor(async () => expect(await redis.get('dana:groups:g1')).toBeNull())
  })

  it('goes at once with no connection, and the server is told after the app was closed', async () => {
    const { dana, avi } = await twoPhones()
    offline = true
    edit(avi, 'a', { name: 'אחרון', availability: 'home' })
    remove(avi, 'c')
    on(avi, (app) => saveList(app, list('l2', ['חייל b'])))
    on(avi, (app) => app.leaveSharedGroup('g1'))
    expect(on(avi, (app) => app.getGroups())).toEqual([])
    expect(share(avi)).toBeUndefined()
    // What is done to the lists from here on is this phone's alone
    on(avi, (app) => {
      app.deleteSchedule('l1')
      app.updateScheduleName('l2', 'רק אצלי')
      app.resetStatistics()
    })
    const later = await reopened(avi)
    expect(await on(later, (app) => app.finishLeaving('g1'))).toBe(false)
    await sync(dana).catch(() => undefined)

    offline = false
    edit(dana, 'b', { name: 'מדנה' })
    await sync(dana)
    expect(await sync(later)).toBe('notShared')
    expect(await on(later, (app) => app.finishLeaving('g1'))).toBe(true)
    await sync(later)
    expect(on(later, (app) => app.getGroups())).toEqual([])
    expect(listIds(later)).toEqual(['l2'])
    expect(hours(later)).toEqual({})
    await sync(dana)
    expect(memberIds(dana)).toEqual(['a', 'b'])
    expect(find(dana, 'a')).toMatchObject({ name: 'אחרון', availability: 'home' })
    expect(find(dana, 'b')!.name).toBe('מדנה')
    expect(listIds(dana)).toEqual(['l1', 'l2'])
    expect(on(dana, (app) => app.getScheduleById('l2')!.name)).toBe('רשימה l2')
    expect(hours(dana)).toEqual({ 'חייל a': 60, 'חייל b': 60 })
    expect(share(dana).people).toEqual(['dana'])
    // Still marked as one that came by a link, and nothing of the group is kept
    expect(on(later, (app) => app.getShares().g1)).toEqual({
      shareId: share(dana).shareId,
      joined: true,
      rev: 0,
      people: [],
      pending: {},
      places: {},
      uncounted: [],
      left: true,
    })
  })

  it('takes nothing from a sync that was on its way when the group was deleted', async () => {
    const { dana, avi } = await twoPhones()
    edit(dana, 'a', { name: 'חדש' })
    await sync(dana)
    edit(avi, 'b', { name: 'אחרון' })
    beforeAnswer = ({ action }) => {
      if (action !== 'sharedGroupSync') return
      beforeAnswer = null
      on(avi, (app) => app.leaveSharedGroup('g1'))
    }
    expect(await sync(avi)).toBe('notShared')
    expect(await on(avi, (app) => app.finishLeaving('g1'))).toBe(true)
    expect(on(avi, (app) => app.getGroups())).toEqual([])
    await sync(dana)
    expect(find(dana, 'b')!.name).toBe('אחרון')
    expect(share(dana).people).toEqual(['dana'])
  })

  it('tries again when only the last answer is lost', async () => {
    const { dana, avi } = await twoPhones()
    beforeAnswer = ({ action }) => {
      if (action === 'sharedGroupLeave') throw new TypeError('Failed to fetch')
    }
    expect(await leave(avi)).toBe(false)
    beforeAnswer = null
    expect(await on(avi, (app) => app.finishLeaving('g1'))).toBe(true)
    await sync(dana)
    expect(share(dana).people).toEqual(['dana'])
  })

  it('stops waiting once the server says that this phone is already out', async () => {
    const { avi } = await twoPhones()
    edit(avi, 'a', { name: 'אחרון' })
    offline = true
    expect(await leave(avi)).toBe(false)
    offline = false
    await redis.del(...(await redis.keys('sharedGroup:*')))
    calls = []
    expect(await on(avi, (app) => app.finishLeaving('g1'))).toBe(true)
    expect(calls.map((c) => c.action)).toEqual(['sharedGroupSync'])
    expect(on(avi, (app) => app.getShares().g1)).not.toHaveProperty('leaving')
  })

  it.each(['the friend', 'whoever shared'])('is called off by a new link, for %s', async (who) => {
    const phones = await twoPhones()
    const [p, other] = who === 'the friend' ? [phones.avi, phones.dana] : [phones.dana, phones.avi]
    const wasJoined = share(p).joined
    offline = true
    edit(p, 'a', { name: 'אחרון' })
    expect(await leave(p)).toBe(false)
    offline = false
    edit(other, 'b', { name: 'מהשני' })
    await sync(other)
    const link = await invite(other)
    expect((await on(p, (app) => app.joinGroup(link))).status).toBe('joined')
    expect(find(p, 'a')!.name).toBe('אחרון')
    expect(find(p, 'b')!.name).toBe('מהשני')
    expect(share(p).joined).toBe(wasJoined)
    calls = []
    expect(await on(p, (app) => app.finishLeaving('g1'))).toBe(true)
    expect(calls).toEqual([])
    await sync(other)
    expect(everything(other)).toEqual(everything(p))
    expect(share(other).people).toHaveLength(2)
  })

  it('leaves nothing on the server of a group that was never fully created', async () => {
    const dana = await phone('dana')
    on(dana, (app) => app.upsertGroup(group([member('a')])))
    beforeAnswer = () => {
      throw new TypeError('Failed to fetch')
    }
    expect(await on(dana, (app) => app.inviteToGroup('g1'))).toBe('unreachable')
    beforeAnswer = null
    expect(await redis.keys('sharedGroup:*')).toHaveLength(1)
    expect(await leave(dana)).toBe(true)
    expect(await redis.keys('sharedGroup:*')).toEqual([])
    expect(calls.map((c) => c.action)).not.toContain('sharedGroupSync')
  })

  it('comes back in by the same link, still with no backup', async () => {
    const { dana, avi, link } = await twoPhones()
    await leave(avi)
    expect((await on(avi, (app) => app.joinGroup(link))).status).toBe('joined')
    await sync(dana)
    expect(everything(avi)).toEqual(everything(dana))
    expect(share(avi).joined).toBe(true)
  })

  it('keeps everything as a private copy when the server no longer knows this phone', async () => {
    const { avi } = await twoPhones()
    const before = everything(avi)
    await redis.del(...(await redis.keys('sharedGroup:*')))
    expect(await sync(avi)).toBe('out')
    expect(share(avi).out).toBe(true)
    expect(everything(avi)).toEqual(before)
    expect(on(avi, (app) => app.getShareState('g1').status)).toBe('out')
    expect(await on(avi, (app) => app.inviteToGroup('g1'))).toBe('out')
    expect(await leave(avi)).toBe(true)
  })
})

it('tells since when a change made here gets no answer', async () => {
  const { avi } = await twoPhones()
  const state = () => on(avi, (app) => app.getShareState('g1'))
  expect(state()).toEqual({ status: 'synced', unansweredSince: null })
  offline = true
  await sync(avi)
  expect(state()).toEqual({ status: 'unreachable', unansweredSince: null })
  add(avi, member('new'))
  await sync(avi)
  const { unansweredSince } = state()
  expect(unansweredSince).toBeGreaterThan(0)
  await sync(avi)
  expect(state().unansweredSince).toBe(unansweredSince)
  offline = false
  await sync(avi)
  expect(state().unansweredSince).toBeNull()
})

// ── Random edits ──────────────────────────────────────────────────────────────

/** A repeatable random source, so a failing seed can be run again. */
function randomOf(seed: number) {
  let state = seed
  return (below: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return Math.floor((state / 2 ** 32) * below)
  }
}

async function randomRun(seed: number) {
  const random = randomOf(seed)
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-05-01T00:00:00Z') })
  const { dana, avi } = await twoPhones()
  const phones = [dana, avi]
  const link = await invite(avi)
  const noa = await phone('noa')
  await on(noa, (app) => app.joinGroup(link))
  phones.push(noa)
  // Every phone also has a group and lists of its own between the shared ones
  phones.forEach((p, i) =>
    on(p, (app) => app.upsertGroup(group([member(`own${i}`)], { id: `own${i}` }))),
  )
  let made = 0
  const pick = <T>(items: T[]): T | undefined => items[random(items.length)]

  /** What must be there at the end: per item the latest change of anyone, and no deleted one. */
  const expected = new Map<string, { at: number; value: ItemValue | null }>()
  function change(p: Phone, own: string) {
    const before = share(p).pending
    act(p, own)
    for (const [key, { at, deleted }] of Object.entries(share(p).pending)) {
      if (before[key]?.at === at) continue
      const old = expected.get(key)
      if (old && (old.value === null || (!deleted && old.at > at))) continue
      expected.set(key, { at, value: deleted ? null : itemValue(key, copyOf(p)) })
    }
  }

  function act(p: Phone, own: string) {
    const target = pick(memberIds(p) ?? [])
    const l = pick(listIds(p))
    const names = on(p, (app) => app.getGroupById('g1')!.members.map((m) => m.name))
    const id = `n${seed}-${made++}`
    const actions: (() => void)[] = [
      () => add(p, member(id)),
      () => target && remove(p, target),
      () => target && edit(p, target, { name: `שם ${id}` }),
      () => target && edit(p, target, { availability: random(2) ? 'home' : 'base' }),
      () => target && edit(p, target, { role: 'commander', commanderRank: 'platoon-commander' }),
      () => target && edit(p, target, { role: 'warrior', commanderRank: undefined }),
      () => target && edit(p, target, { details: random(2) ? { note: id } : undefined }),
      () =>
        target && edit(p, target, { details: { habits: [id], birthday: { day: 3, month: 4 } } }),
      () => on(p, (app) => app.updateGroup('g1', (g) => ({ ...g, name: id }))),
      () => on(p, (app) => saveList(app, list(id, names.slice(0, 1 + random(3))))),
      () => on(p, (app) => saveList(app, list(`${id}o`, ['x'], { groupId: own }))),
      () => l && on(p, (app) => saveList(app, { ...list(l, names.slice(0, 2)), name: id })),
      () => l && on(p, (app) => app.updateScheduleName(l, id)),
      () => l && on(p, (app) => app.deleteSchedule(l)),
      () => random(4) === 0 && on(p, (app) => app.resetStatistics()),
    ]
    pick(actions)!()
  }

  for (let step = 0; step < 60; step++) {
    vi.setSystemTime(Date.now() + 10 + random(3000))
    const i = random(3)
    if (random(12) === 0) phones[i] = await reopened(phones[i])
    if (random(3) > 0) {
      change(phones[i], `own${i}`)
      continue
    }
    offline = random(5) === 0
    const isLost = random(5) === 0
    const isBusy = random(3) === 0
    beforeAnswer = (body) => {
      if (body.action !== 'sharedGroupSync') return
      beforeAnswer = null
      if (isBusy) change(phones[i], `own${i}`)
      if (isLost) throw new TypeError('lost')
    }
    await sync(phones[i])
    beforeAnswer = null
    offline = false
  }
  // Twice around: the first pass sends everything, the second brings it to all
  for (let round = 0; round < 2; round++) {
    for (const p of phones) expect(await sync(p)).toBe('synced')
  }
  const [first, ...others] = phones.map((p) => {
    // Own lists differ, and so may the hours of a name that is also on them
    const { group: g, lists, places, uncounted, pending } = everything(p)
    const shared = new Set(lists.map((l) => l.id))
    const counted = on(p, (app) =>
      Object.entries(app.getStatistics().participants)
        .flatMap(([name, stats]) => stats.history.map((record) => ({ name, ...record })))
        .filter((r) => shared.has(r.scheduleId))
        .map((r) => ({ ...r, key: `${r.scheduleId} ${r.name}` }))
        .sort((x, y) => (x.key < y.key ? -1 : 1)),
    )
    return { g, lists, places, uncounted, pending, counted }
  })
  expect(first.pending).toEqual({})
  const items = toItems(copyOf(phones[0]))
  const plainOf = (value: ItemValue | null | undefined) =>
    !value || value.counted === true ? {} : JSON.parse(JSON.stringify(value))
  expect(expected.size).toBeGreaterThan(10)
  for (const [key, { value }] of expected) {
    expect({ key, value: plainOf(items.get(key)) }).toEqual({ key, value: plainOf(value) })
  }
  for (const other of others) expect(other).toEqual(first)

  // And someone who joins now gets the same
  const late = await phone('late')
  const lastLink = await invite(phones[0])
  await on(late, (app) => app.joinGroup(lastLink))
  const { group: g, lists, places, uncounted } = everything(late)
  expect({ g, lists, places, uncounted }).toEqual({
    g: first.g,
    lists: first.lists,
    places: first.places,
    uncounted: first.uncounted,
  })
  const withHours = new Set(first.counted.map((r) => r.scheduleId))
  for (const id of first.uncounted) expect(withHours.has(id)).toBe(false)
}

describe('random edits on three phones, offline and cut off at times', () => {
  for (let seed = 1; seed <= 12; seed++) {
    it(
      `ends with all phones equal and no change lost (seed ${seed})`,
      () => randomRun(seed),
      20_000,
    )
  }
})
