import { describe, expect, it } from 'vitest'
import type { Birthday, Group, Member } from '../../../shared/types'
import { birthdaysToSend } from './pushList'

const person = (id: string, birthday?: Birthday, name = id): Member => ({
  id,
  name,
  availability: 'base',
  ...(birthday && { details: { birthday, habits: ['קפה'], note: 'סוד' } }),
})
const group = (id: string, members: Member[]): Group => ({ id, name: id, members, createdAt: '' })

describe('birthdaysToSend', () => {
  it('takes every group, and only the name and the day', () => {
    const groups = [
      group('g1', [person('m1', { day: 3, month: 5, year: 2001 }), person('m2')]),
      group('g2', [person('m3', { day: 29, month: 2 })]),
    ]
    expect(birthdaysToSend(groups, '2026-12-31')).toEqual([
      { groupId: 'g1', memberId: 'm1', name: 'm1', day: 3, month: 5 },
      { groupId: 'g2', memberId: 'm3', name: 'm3', day: 29, month: 2 },
    ])
  })

  it('leaves out a person with no name, whom the server refuses', () => {
    const groups = [group('g1', [person('m1', { day: 3, month: 5 }, '')])]
    expect(birthdaysToSend(groups, '2026-12-31')).toEqual([])
  })

  it('sends the 300 nearest of more', () => {
    const far = Array.from({ length: 300 }, (_, i) => person(`far${i}`, { day: 1, month: 6 }))
    const near = person('near', { day: 1, month: 1 })
    const sent = birthdaysToSend([group('g1', [...far, near])], '2026-12-31')
    expect(sent).toHaveLength(300)
    expect(sent[0].memberId).toBe('near')
  })
})
