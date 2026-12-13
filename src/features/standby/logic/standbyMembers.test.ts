import { describe, it, expect } from 'vitest'
import type { Member } from '../../../shared/types'
import {
  areAllSelected,
  effectiveAvailability,
  initialSelectedNames,
  isCommander,
  isWarrior,
  orderedSelectedWarriorNames,
} from './standbyMembers'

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

describe('effectiveAvailability', () => {
  it('uses the saved availability with no override', () => {
    expect(effectiveAvailability(member('1', { availability: 'home' }), {})).toBe('home')
  })

  it('prefers the session override', () => {
    expect(effectiveAvailability(member('1'), { '1': 'home' })).toBe('home')
    expect(effectiveAvailability(member('1', { availability: 'home' }), { '1': 'base' })).toBe(
      'base',
    )
  })
})

describe('initialSelectedNames', () => {
  it('picks base warriors by saved availability, skipping commanders and home', () => {
    const members = [
      member('1'),
      member('2', { availability: 'home' }),
      member('3', { role: 'commander' }),
      member('4', { role: 'warrior' }),
    ]
    expect(initialSelectedNames(members)).toEqual(['name-1', 'name-4'])
  })

  it('is empty for no members', () => {
    expect(initialSelectedNames([])).toEqual([])
  })
})

describe('orderedSelectedWarriorNames', () => {
  const members = [
    member('1'),
    member('2'),
    member('3', { role: 'commander' }),
    member('4', { availability: 'home' }),
    member('5'),
  ]

  it('keeps group member order, not selection order', () => {
    const selected = new Set(['name-5', 'name-1'])
    expect(orderedSelectedWarriorNames(members, {}, selected)).toEqual(['name-1', 'name-5'])
  })

  it('drops commanders and members that are home after overrides', () => {
    const selected = new Set(['name-1', 'name-2', 'name-3', 'name-4'])
    expect(orderedSelectedWarriorNames(members, { '2': 'home', '4': 'base' }, selected)).toEqual([
      'name-1',
      'name-4',
    ])
  })
})

describe('areAllSelected', () => {
  it('is false with no base warriors', () => {
    expect(areAllSelected([], new Set(['x']))).toBe(false)
  })

  it('is true only when every base warrior is selected', () => {
    const warriors = [member('1'), member('2')]
    expect(areAllSelected(warriors, new Set(['name-1', 'name-2']))).toBe(true)
    expect(areAllSelected(warriors, new Set(['name-1']))).toBe(false)
  })
})
