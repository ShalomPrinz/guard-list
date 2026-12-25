import { describe, expect, it } from 'vitest'
import type { Citation, SharedCitation } from '../../../shared/types'
import {
  applyCollectionReply,
  firstBatch,
  isCollectionToken,
  isMine,
  isShareable,
  joinLinkUrl,
  pendingChanges,
  tokenFromJoinHash,
  withOthersCitations,
} from './collection'

const TOKEN = 'a'.repeat(43)
const NONE = { upserts: [], deletes: [] }

function own(id: string, text = id, extra: Partial<Citation> = {}): Citation {
  return { id, text, author: 'א', usedInListIds: [], createdByUsername: 'dana', ...extra }
}
function remote(id: string, by = 'dana', text = id): SharedCitation {
  return { id, text, author: 'א', createdByUsername: by }
}
const cached = (id: string, by = 'dana', text = id): Citation => ({
  ...remote(id, by, text),
  usedInListIds: [],
})
const answer = (citations: SharedCitation[], members = ['dana', 'avi']) => ({ citations, members })

describe('join link', () => {
  it('round-trips the token through the part of the link the server never sees', () => {
    const url = new URL(joinLinkUrl('https://app.example', TOKEN))
    expect(url.pathname).toBe('/join')
    expect(tokenFromJoinHash(url.hash)).toBe(TOKEN)
  })

  it('refuses anything that is not a token', () => {
    expect(tokenFromJoinHash('')).toBeNull()
    expect(tokenFromJoinHash('#short')).toBeNull()
    expect(isCollectionToken(undefined)).toBe(false)
  })
})

describe('isMine', () => {
  it('ignores case and counts a citation without a creator as mine', () => {
    expect(isMine({ createdByUsername: 'dana' }, ' Dana ')).toBe(true)
    expect(isMine({}, 'dana')).toBe(true)
    expect(isMine({ createdByUsername: 'avi' }, 'dana')).toBe(false)
  })
})

describe('pendingChanges', () => {
  it('sends own citations that are new or changed, with only the shared fields', () => {
    const citations = [
      own('new'),
      own('same'),
      own('edited', 'v2'),
      own('theirs', 'x', { createdByUsername: 'avi' }),
    ]
    const shared = [cached('same'), cached('edited', 'dana', 'v1')]
    expect(pendingChanges(citations, shared, [], 'dana')).toEqual({
      upserts: [
        { id: 'new', text: 'new', author: 'א' },
        { id: 'edited', text: 'v2', author: 'א' },
      ],
      deletes: [],
    })
  })

  it('leaves out one the server holds under another name, and one it would refuse', () => {
    const citations = [
      own('claimed', 'x', { createdByUsername: undefined }),
      own('long', 'x'.repeat(2001)),
      own('longAuthor', 'x', { author: 'x'.repeat(121) }),
    ]
    expect(pendingChanges(citations, [cached('claimed', 'avi')], [], 'dana').upserts).toEqual([])
    expect(citations.map(isShareable)).toEqual([true, false, false])
  })

  it('does not delete a citation that is back in the list', () => {
    expect(pendingChanges([own('a')], [cached('a')], ['a', 'b'], 'dana').deletes).toEqual(['b'])
  })
})

describe('firstBatch', () => {
  it('holds at most 500 changes, deletes included', () => {
    const upserts = Array.from({ length: 600 }, (_, i) => ({ id: `${i}`, text: 'x', author: '' }))
    const batch = firstBatch({ upserts, deletes: ['d1', 'd2'] })
    expect(batch.deletes).toHaveLength(2)
    expect(batch.upserts).toHaveLength(498)
  })

  it('stays under the server body limit with long Hebrew texts', () => {
    const upserts = Array.from({ length: 50 }, (_, i) => ({
      id: `${i}`,
      text: 'ש'.repeat(2000),
      author: 'א',
    }))
    const batch = firstBatch({ upserts, deletes: [] })
    const bytes = new TextEncoder().encode(JSON.stringify(batch)).length
    expect(bytes).toBeLessThan(62_000)
    expect(batch.upserts.length).toBeGreaterThan(10)
  })
})

describe('applyCollectionReply', () => {
  it('replaces the shared copies but keeps where this phone used them', () => {
    const shared = [{ ...cached('t1', 'avi', 'old'), usedInListIds: ['s1'] }, cached('gone', 'avi')]
    const next = applyCollectionReply(
      { citations: [], shared, deletedIds: [] },
      NONE,
      answer([remote('t1', 'avi', 'new'), remote('t2', 'avi')]),
      'dana',
    )
    expect(next.shared).toEqual([
      { ...remote('t1', 'avi', 'new'), usedInListIds: ['s1'] },
      { ...remote('t2', 'avi'), usedInListIds: [] },
    ])
    expect(next.citations).toEqual([])
  })

  it('never removes an own citation the server does not have, even one it had before', () => {
    const next = applyCollectionReply(
      { citations: [own('a')], shared: [cached('a')], deletedIds: [] },
      NONE,
      answer([]),
      'dana',
    )
    expect(next.citations).toEqual([own('a')])
    expect(pendingChanges(next.citations, next.shared, [], 'dana').upserts).toHaveLength(1)
  })

  it('brings back own citations this phone lost, but not one deleted here meanwhile', () => {
    const next = applyCollectionReply(
      { citations: [], shared: [], deletedIds: ['deleted'] },
      NONE,
      answer([remote('lost'), remote('deleted')]),
      'Dana',
    )
    expect(next.citations).toEqual([own('lost', 'lost', { createdByUsername: 'Dana' })])
    expect(next.deletedIds).toEqual(['deleted'])
  })

  it('takes an own edit made on another phone, unless it was edited here too', () => {
    const data = {
      citations: [own('a', 'v1', { usedInListIds: ['s1'] }), own('b', 'mine')],
      shared: [cached('a', 'dana', 'v1'), cached('b', 'dana', 'v1')],
      deletedIds: [],
    }
    const reply = answer([remote('a', 'dana', 'v2'), remote('b', 'dana', 'other')])
    const next = applyCollectionReply(data, NONE, reply, 'dana')
    expect(next.citations.map((c) => c.text)).toEqual(['v2', 'mine'])
    expect(next.citations[0].usedInListIds).toEqual(['s1'])
  })

  it('keeps an edit made while the call was on its way', () => {
    const sent = { upserts: [{ id: 'a', text: 'v2', author: 'א' }], deletes: [] }
    const next = applyCollectionReply(
      { citations: [own('a', 'v3')], shared: [cached('a', 'dana', 'v1')], deletedIds: [] },
      sent,
      answer([remote('a', 'dana', 'v2')]),
      'dana',
    )
    expect(next.citations[0].text).toBe('v3')
  })

  it("drops an old group's copy of a citation once its creator has moved here, keeping where it was used", () => {
    const copy = (id: string, by: string) =>
      own(id, id, { createdByUsername: by, usedInListIds: ['s1'] })
    const next = applyCollectionReply(
      {
        citations: [copy('t1', 'avi'), copy('t2', 'avi'), copy('n1', 'noa')],
        shared: [],
        deletedIds: [],
      },
      NONE,
      answer([remote('t1', 'avi')]),
      'dana',
    )
    expect(next.citations.map((c) => c.id)).toEqual(['n1'])
    expect(next.shared[0].usedInListIds).toEqual(['s1'])
  })

  it("keeps an old group's copies whose creator's phone has not moved, though the server has some of theirs", () => {
    const copy = (id: string) => own(id, id, { createdByUsername: 'Avi' })
    const next = applyCollectionReply(
      { citations: [copy('backedUp'), copy('newer')], shared: [], deletedIds: [] },
      NONE,
      answer([remote('backedUp', 'avi')], ['dana']),
      'dana',
    )
    expect(next.citations.map((c) => c.id)).toEqual(['newer'])
  })
})

describe('withOthersCitations', () => {
  it("adds the others' citations once each and skips the server's copy of one's own", () => {
    const list = withOthersCitations(
      [own('a'), own('b', 'b', { createdByUsername: undefined })],
      [cached('a'), cached('b', 'avi'), cached('c', 'avi')],
      'dana',
    )
    expect(list.map((c) => c.id)).toEqual(['a', 'b', 'c'])
  })
})
