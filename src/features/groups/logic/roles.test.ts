import { describe, it, expect } from 'vitest'
import type { Member } from '../../../shared/types'
import { commanderRank, isCommander, isWarrior, rankLabel } from './roles'

function member(id: string, overrides: Partial<Member> = {}): Member {
  return { id, name: `name-${id}`, availability: 'base', ...overrides }
}

describe('isCommander / isWarrior', () => {
  it('treats a missing role as warrior', () => {
    const m = member('1')
    expect(isWarrior(m)).toBe(true)
    expect(isCommander(m)).toBe(false)
  })

  it('recognises explicit roles', () => {
    expect(isCommander(member('1', { role: 'commander' }))).toBe(true)
    expect(isWarrior(member('1', { role: 'commander' }))).toBe(false)
    expect(isWarrior(member('1', { role: 'warrior' }))).toBe(true)
  })
})

describe('commanderRank', () => {
  it('counts a commander saved without a rank as a sergeant, and a warrior as neither', () => {
    const platoon = member('1', { role: 'commander', commanderRank: 'platoon-commander' })
    expect([commanderRank(platoon), rankLabel(platoon)]).toEqual([
      'platoon-commander',
      'מפקד מחלקה',
    ])
    const unranked = member('1', { role: 'commander' })
    expect([commanderRank(unranked), rankLabel(unranked)]).toEqual(['sergeant', 'סמל'])
    expect([commanderRank(member('1')), rankLabel(member('1'))]).toEqual([null, undefined])
  })
})
