import { describe, it, expect } from 'vitest'
import type { Member } from '../../../shared/types'
import { isCommander, isWarrior } from './roles'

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
