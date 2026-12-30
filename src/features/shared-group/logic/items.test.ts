import { describe, expect, it } from 'vitest'
import type { Group, Member, Schedule } from '../../../shared/types'
import { nextBatch } from './batch'
import { groupChanges, mergeLists, takeItems, withPlaces, type GroupCopy } from './items'

const member = (id: string, more: Partial<Member> = {}): Member => ({
  id,
  name: id,
  availability: 'base',
  role: 'warrior',
  ...more,
})
const group = (...members: Member[]): Group => ({ id: 'g', name: 'א', members, createdAt: 'x' })
const list = (id: string, day: number, groupId = 'g'): Schedule => ({
  id,
  name: id,
  groupId,
  createdAt: new Date(Date.UTC(2026, 0, day)).toISOString(),
  date: '2026-01-01',
  stations: [],
  unevenDistributionMode: 'equal-duration',
})
const day = (d: number) => Date.UTC(2026, 0, d)
const copy = (more: Partial<GroupCopy> = {}): GroupCopy =>
  withPlaces({ group: group(member('a')), lists: [], places: {}, uncounted: [], ...more })

describe('groupChanges', () => {
  it('names only what differs, each kind apart', () => {
    const before = group(member('a'), member('b'), member('c', { details: { note: 'x' } }))
    const after = {
      ...group(
        member('a', { name: 'חדש', details: { habits: ['h'] } }),
        member('b', { role: 'commander', availability: 'home' }),
        member('c'),
        member('d', { availability: 'home' }),
      ),
      name: 'ב',
    }
    expect(groupChanges(before, after).map((c) => c.key)).toEqual([
      'group',
      'member:a',
      'habits:a',
      'role:b',
      'away:b',
      'note:c',
      'member:d',
      'away:d',
    ])
    expect(groupChanges(after, after)).toEqual([])
  })

  it('takes everything about a removed person out, seen here or not', () => {
    const changes = groupChanges(group(member('a')), group())
    expect(changes).toHaveLength(6)
    expect(changes).toContainEqual({ key: 'birthday:a', deleted: true })
  })

  it('does not count a changed order, nor a role that was never saved', () => {
    const { role: _role, ...old } = member('a')
    expect(groupChanges(group(old, member('b')), group(member('b'), member('a')))).toEqual([])
  })
})

describe('takeItems', () => {
  it('returns the very same copy when nothing really changed', () => {
    const mine = copy()
    const same = [
      { key: 'member:a', value: { name: 'a', place: 0 } },
      { key: 'note:a', value: {} },
      { key: 'away:zz', deleted: true },
    ]
    expect(takeItems(mine, 'g', same).copy).toBe(mine)
  })

  it('leaves what a newer version of the app may have saved on a member', () => {
    const extra = { ...member('a'), blood: 'A' } as Member
    const { copy: next } = takeItems(copy({ group: group(extra) }), 'g', [
      { key: 'away:a', value: { availability: 'home' } },
    ])
    expect(next.group!.members[0]).toEqual({ ...extra, availability: 'home' })
  })

  it('builds no group out of an answer that does not say its name', () => {
    const received = [{ key: 'member:a', value: { name: 'a', place: 0 } }]
    expect(takeItems(copy({ group: null }), 'g', received).copy.group).toBeNull()
  })
})

describe('mergeLists', () => {
  const ids = (lists: Schedule[]) => lists.map((l) => l.id)

  it('puts a new list among the others by its time, and keeps the order that is here', () => {
    // `edited` was made first and saved again later, so its time says nothing about its place
    const all = [list('edited', 20), list('o1', 3, 'other'), list('b', 5), list('o2', 9, 'other')]
    const places = { 'list:edited': day(1), 'list:b': day(5), 'list:new': day(7) }
    const lists = [all[0], all[2], list('new', 7)]
    expect(ids(mergeLists(all, 'g', lists, places))).toEqual(['edited', 'o1', 'b', 'new', 'o2'])
    const early = { ...places, 'list:new': day(2) }
    const reordered = [all[0], lists[2], all[2]]
    expect(ids(mergeLists(all, 'g', reordered, early))).toEqual(['edited', 'new', 'o1', 'b', 'o2'])
  })

  it('drops the deleted ones of this group alone', () => {
    const all = [list('a', 1), list('o', 2, 'other'), list('b', 3)]
    expect(ids(mergeLists(all, 'g', [all[2]], { 'list:b': day(3) }))).toEqual(['o', 'b'])
  })
})

describe('nextBatch', () => {
  it('sends deletions, the values as they are now and how long ago they changed', () => {
    const pending = {
      'away:a': { at: 70 },
      'member:gone': { at: 80, deleted: true as const },
      'note:gone': { at: 90 },
      'note:a': { at: 101 },
      'bad key': { at: 10 },
    }
    const batch = nextBatch(pending, copy(), 100, 100)
    expect(batch.changes).toEqual([
      { key: 'away:a', value: {}, age: 30 },
      { key: 'member:gone', deleted: true, age: 20 },
    ])
    expect(batch.settles.map((s) => s.key)).toEqual(['away:a', 'member:gone', 'note:gone'])
  })

  it('stops at 200 changes', () => {
    const pending = Object.fromEntries(
      Array.from({ length: 250 }, (_, i) => [`member:m${i}`, { at: 1, deleted: true as const }]),
    )
    expect(nextBatch(pending, copy(), 2, 2).changes).toHaveLength(200)
  })
})
