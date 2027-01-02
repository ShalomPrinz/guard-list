// Several phones against the real api/kv.ts handler on the e2e suite's in-memory Redis.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.unmock('../../../services/cloudStorage')
vi.mock('@upstash/redis', () => import('../../../../e2e/server/fake-redis'))
vi.mock('@upstash/ratelimit', () => import('../../../../e2e/server/fake-ratelimit'))

import { Redis, resetFakeRedis } from '../../../../e2e/server/fake-redis'
import { createLocalStorageMock } from '../../../shared/testing/localStorageMock'
import type { Citation } from '../../../shared/types'
import { getCitations, deleteCitation, markCitationUsed, saveCitations } from './citations'
import { getLocalGroup, setLocalGroup } from './citationShare'
import { getAllCitations, getCollection, getCollectionCitations } from './collection'
import {
  createCollection,
  getCollectionSyncStatus,
  joinCollection,
  leaveCollection,
  syncCollection,
} from './collectionSync'

const redis = new Redis()
const UNKNOWN_TOKEN = 'z'.repeat(43)

let handler: (req: Request) => Promise<Response>

// By string, so tsc doesn't pull in api/, which this tsconfig doesn't cover.
beforeAll(async () => {
  handler = (await vi.importActual<{ default: typeof handler }>('../../../../api/kv')).default
})

type Body = Record<string, unknown> & { action: string }
let calls: Body[]
let offline: boolean
/** Runs after the server handled a call and before the phone reads the answer. */
let beforeAnswer: ((body: Body) => void) | null

function phone(username: string): Storage {
  const storage = createLocalStorageMock()
  storage.setItem('username', username)
  switchTo(storage)
  return storage
}
const switchTo = (storage: Storage) => vi.stubGlobal('localStorage', storage)

function cite(id: string, createdByUsername?: string, text = id): Citation {
  return { id, text, author: 'א. כהן', usedInListIds: [], createdByUsername }
}
const addOwn = (...items: Citation[]) => saveCitations([...getCitations(), ...items])
const ids = (list: Citation[]) => list.map((c) => c.id).sort()
const collectionCalls = () => calls.filter((c) => c.action.startsWith('collection'))
const token = () => getCollection()!.token

async function oldGroup(...members: string[]) {
  await redis.set('group:g1:members', members)
  for (const m of members) await redis.set(`${m}:share:groupId`, 'g1')
}

beforeEach(() => {
  resetFakeRedis()
  calls = []
  offline = false
  beforeAnswer = null
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    if (offline) throw new TypeError('Failed to fetch')
    const raw = init.body as string
    const body = JSON.parse(raw) as Body
    calls.push(body)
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

/** Dana's phone with a collection holding d1, and Avi's phone joined to it with a1. */
async function twoPhones() {
  const dana = phone('dana')
  addOwn(cite('d1', 'dana'))
  await createCollection()
  await syncCollection()
  const link = token()
  const avi = phone('avi')
  addOwn(cite('a1', 'avi'))
  expect(await joinCollection(link)).toBe('joined')
  await syncCollection()
  return { dana, avi, link }
}

describe('sharing through a link', () => {
  it('shows each member the citations of the other, one copy each', async () => {
    const { dana, avi } = await twoPhones()
    expect(ids(getAllCitations())).toEqual(['a1', 'd1'])
    expect(ids(getCitations())).toEqual(['a1'])
    switchTo(dana)
    expect(await syncCollection()).toBe('synced')
    expect(ids(getAllCitations())).toEqual(['a1', 'd1'])
    expect(getCollection()!.members).toEqual(['dana', 'avi'])
    expect(getCollection()!.syncedAt).not.toBeNull()

    saveCitations([cite('d1', 'dana', 'edited')])
    await syncCollection()
    switchTo(avi)
    await syncCollection()
    expect(getAllCitations().find((c) => c.id === 'd1')!.text).toBe('edited')

    switchTo(dana)
    deleteCitation('d1')
    await syncCollection()
    switchTo(avi)
    await syncCollection()
    expect(ids(getAllCitations())).toEqual(['a1'])
  })

  it('keeps the token and the shared copies out of the cloud backup', async () => {
    const { link } = await twoPhones()
    markCitationUsed('d1', 's1')
    const backups = calls.filter((c) => c.action === 'batch')
    expect(JSON.stringify(backups)).not.toContain(link)
    expect(JSON.stringify(backups)).not.toContain('d1')
  })

  it('keeps where a shared citation was used, on this phone only', async () => {
    const { dana } = await twoPhones()
    markCitationUsed('d1', 's1')
    markCitationUsed('d1', 's1')
    await syncCollection()
    expect(getCollectionCitations().find((c) => c.id === 'd1')!.usedInListIds).toEqual(['s1'])
    switchTo(dana)
    await syncCollection()
    expect(getCitations()[0].usedInListIds).toEqual([])
  })

  it('says a link that opens nothing apart from a server that gives no answer', async () => {
    phone('dana')
    expect(await joinCollection(UNKNOWN_TOKEN)).toBe('notFound')
    offline = true
    expect(await joinCollection(UNKNOWN_TOKEN)).toBe('unreachable')
    expect(await createCollection()).toBe('unreachable')
    expect(getCollection()).toBeNull()
  })
})

describe('sync', () => {
  it('does nothing outside a collection', async () => {
    phone('dana')
    expect(await syncCollection()).toBe('idle')
    expect(calls).toEqual([])
  })

  it('keeps everything through a failed sync and sends the offline changes at the next one', async () => {
    const { dana, avi } = await twoPhones()
    offline = true
    addOwn(cite('a2', 'avi'))
    deleteCitation('a1')
    expect(await syncCollection()).toBe('unreachable')
    expect(getCollectionSyncStatus()).toBe('unreachable')
    expect(ids(getAllCitations())).toEqual(['a2', 'd1'])

    offline = false
    expect(await syncCollection()).toBe('synced')
    expect(ids(getCitations(avi))).toEqual(['a2'])
    switchTo(dana)
    await syncCollection()
    expect(ids(getAllCitations())).toEqual(['a2', 'd1'])
  })

  it('treats a rate limit as no answer', async () => {
    await twoPhones()
    const before = getAllCitations()
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 429 }))
    expect(await syncCollection()).toBe('unreachable')
    expect(getAllCitations()).toEqual(before)
  })

  it('sends a large list in calls the server takes, and only once', async () => {
    phone('dana')
    addOwn(
      ...Array.from({ length: 700 }, (_, i) => cite(`c${i}`, 'dana', 'ש'.repeat(i < 60 ? 900 : 5))),
    )
    await createCollection()
    calls = []
    expect(await syncCollection()).toBe('synced')
    expect(collectionCalls().length).toBeGreaterThan(2)
    expect(getCollectionCitations()).toHaveLength(700)
    calls = []
    await syncCollection()
    expect(calls).toEqual([
      { action: 'collectionSync', username: 'dana', token: token(), upserts: [], deletes: [] },
    ])
  })

  it('goes on after a list was cut off in the middle', async () => {
    phone('dana')
    addOwn(...Array.from({ length: 700 }, (_, i) => cite(`c${i}`, 'dana')))
    await createCollection()
    beforeAnswer = () => (offline = true)
    expect(await syncCollection()).toBe('unreachable')
    expect(getCitations()).toHaveLength(700)
    beforeAnswer = null
    offline = false
    calls = []
    expect(await syncCollection()).toBe('synced')
    expect((calls[0].upserts as unknown[]).length).toBeLessThan(700)
    expect(getCollectionCitations()).toHaveLength(700)
  })

  it('also sends an edit and a delete made while a sync was running', async () => {
    const { dana } = await twoPhones()
    switchTo(dana)
    addOwn(cite('d2', 'dana'))
    beforeAnswer = ({ action }) => {
      if (action !== 'collectionSync') return
      beforeAnswer = null
      deleteCitation('d2')
      saveCitations([cite('d1', 'dana', 'later')])
    }
    expect(await syncCollection()).toBe('synced')
    expect(getCitations().map((c) => c.text)).toEqual(['later'])
    const shared = getCollectionCitations().filter((c) => c.createdByUsername === 'dana')
    expect(shared.map((c) => c.text)).toEqual(['later'])
  })

  it('runs one sync for calls that overlap', async () => {
    await twoPhones()
    calls = []
    await Promise.all([syncCollection(), syncCollection()])
    expect(collectionCalls()).toHaveLength(1)
  })

  it('reports a departed member, removes nothing, and lets the same link bring them back', async () => {
    const { link } = await twoPhones()
    const before = getAllCitations()
    await handler(
      new Request('http://localhost/api/kv', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'collectionLeave', username: 'avi', token: link }),
      }),
    )
    expect(await syncCollection()).toBe('notMember')
    expect(getAllCitations()).toEqual(before)
    expect(await joinCollection(link)).toBe('alreadyHere')
    expect(await syncCollection()).toBe('synced')
  })

  it('reports a failure when the phone cannot save', async () => {
    const { avi } = await twoPhones()
    vi.spyOn(avi, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    expect(await syncCollection()).toBe('unreachable')
  })
})

describe('leaving', () => {
  it("removes the others' citations here and leaves one's own in both places", async () => {
    const { dana, link } = await twoPhones()
    addOwn(cite('a2', 'avi'))
    expect(await leaveCollection()).toBe('left')
    expect(getCollection()).toBeNull()
    expect(getCollectionSyncStatus()).toBe('idle')
    expect(ids(getAllCitations())).toEqual(['a1', 'a2'])
    switchTo(dana)
    await syncCollection()
    expect(ids(getAllCitations())).toEqual(['a1', 'a2', 'd1'])
    expect(getCollection()).toMatchObject({ token: link, members: ['dana'] })
    expect(await leaveCollection()).toBe('left')
    expect(await leaveCollection()).toBe('left')
  })

  it('changes nothing when the server gives no answer', async () => {
    const { link } = await twoPhones()
    offline = true
    expect(await leaveCollection()).toBe('unreachable')
    addOwn(cite('a2', 'avi'))
    expect(await leaveCollection()).toBe('unreachable')
    expect(token()).toBe(link)
    expect(ids(getAllCitations())).toEqual(['a1', 'a2', 'd1'])
  })
})

describe('already in another collection', () => {
  async function aviWithAnotherLink() {
    const { avi, link } = await twoPhones()
    phone('noa')
    addOwn(cite('n1', 'noa'))
    await createCollection()
    await syncCollection()
    const other = token()
    switchTo(avi)
    return { link, other }
  }

  it('asks first, then switches with nothing of the user lost', async () => {
    const { link, other } = await aviWithAnotherLink()
    expect(await joinCollection(other)).toBe('otherCollection')
    expect(token()).toBe(link)

    expect(await joinCollection(other, { switchOver: true })).toBe('joined')
    await syncCollection()
    expect(token()).toBe(other)
    expect(ids(getAllCitations())).toEqual(['a1', 'n1'])
  })

  it('stays where it is when the new link opens nothing or the leave gets no answer', async () => {
    const { link, other } = await aviWithAnotherLink()
    expect(await joinCollection(UNKNOWN_TOKEN, { switchOver: true })).toBe('notFound')
    beforeAnswer = () => (offline = true)
    expect(await joinCollection(other, { switchOver: true })).toBe('unreachable')
    expect(token()).toBe(link)
    expect(ids(getAllCitations())).toEqual(['a1', 'd1'])
  })
})

describe('moving an old sharing group', () => {
  function memberPhone(username: string, ...citations: Citation[]) {
    const storage = phone(username)
    setLocalGroup({ groupId: 'g1', members: ['dana', 'avi'], joinedAt: 1 })
    addOwn(...citations)
    return storage
  }

  it('lands every member in one collection and trades old copies for shared ones', async () => {
    await oldGroup('dana', 'avi')
    const copy = { ...cite('a1', 'avi'), usedInListIds: ['s1'] }
    const dana = memberPhone('dana', cite('d1', 'dana'), copy)
    expect(await syncCollection()).toBe('synced')
    expect(getLocalGroup()).toBeNull()
    // Avi hasn't moved yet, so Dana still has the old copy.
    expect(ids(getAllCitations())).toEqual(['a1', 'd1'])
    const link = token()

    memberPhone('avi', cite('a1', 'avi'))
    expect(await joinCollection(link)).toBe('alreadyHere')
    await syncCollection()

    switchTo(dana)
    await syncCollection()
    expect(ids(getCitations())).toEqual(['d1'])
    expect(getAllCitations().find((c) => c.id === 'a1')!.usedInListIds).toEqual(['s1'])
    expect(await redis.get('dana:share:groupId')).toBe('g1')
  })

  it('keeps the old group when the server gives no answer', async () => {
    await oldGroup('dana', 'avi')
    memberPhone('dana', cite('d1', 'dana'))
    offline = true
    expect(await syncCollection()).toBe('unreachable')
    expect(await createCollection()).toBe('unreachable')
    expect(await joinCollection(UNKNOWN_TOKEN)).toBe('unreachable')
    expect(getLocalGroup()).not.toBeNull()
    offline = false
    expect(await createCollection()).toBe('created')
    expect(getCollection()!.groupId).toBe('g1')
  })

  it('drops a group the server no longer has the user in, and keeps the citations', async () => {
    memberPhone('dana', cite('d1', 'dana'), cite('a1', 'avi'))
    expect(await syncCollection()).toBe('idle')
    expect(getLocalGroup()).toBeNull()
    expect(ids(getCitations())).toEqual(['a1', 'd1'])
  })

  it('leaves the old group too, so a restore cannot bring it back', async () => {
    await oldGroup('dana', 'avi')
    memberPhone('dana', cite('d1', 'dana'), cite('a1', 'avi'))
    await syncCollection()
    expect(await leaveCollection()).toBe('left')
    expect(await redis.get('dana:share:groupId')).toBeNull()
    expect(ids(getCitations())).toEqual(['d1'])
  })

  it('leaves the old group too when the phone lost its data and came back by the link', async () => {
    await oldGroup('dana', 'avi')
    memberPhone('avi', cite('a1', 'avi'))
    await syncCollection()
    const link = token()
    phone('dana')
    expect(await joinCollection(link)).toBe('joined')
    expect(await leaveCollection()).toBe('left')
    expect(await redis.get('dana:share:groupId')).toBeNull()
  })

  it('loses no citation when the answers to the move and to its first sync get lost', async () => {
    await oldGroup('dana', 'avi')
    memberPhone('dana', cite('d1', 'dana'), cite('d2'), cite('a1', 'avi'))
    // The server does what it was asked, but the phone never hears of it.
    const loseAnswerTo = (action: string) => {
      beforeAnswer = (body) => {
        if (body.action === action) throw new TypeError('Failed to fetch')
      }
    }
    loseAnswerTo('collectionMigrate')
    expect(await syncCollection()).toBe('unreachable')
    expect(getLocalGroup()).not.toBeNull()

    loseAnswerTo('collectionSync')
    expect(await syncCollection()).toBe('unreachable')
    expect(getCollection()!.syncedAt).toBeNull()
    expect(ids(getAllCitations())).toEqual(['a1', 'd1', 'd2'])

    beforeAnswer = null
    expect(await syncCollection()).toBe('synced')
    expect(ids(getCollectionCitations())).toEqual(['d1', 'd2'])
    expect(ids(getAllCitations())).toEqual(['a1', 'd1', 'd2'])
  })

  it('keeps a copy with no creator that another member claimed, without sending it again', async () => {
    await oldGroup('dana', 'avi')
    memberPhone('avi', cite('x'))
    await syncCollection()
    memberPhone('dana', cite('x'))
    await syncCollection()
    calls = []
    await syncCollection()
    expect(calls[0].upserts).toEqual([])
    expect(ids(getAllCitations())).toEqual(['x'])
  })
})
