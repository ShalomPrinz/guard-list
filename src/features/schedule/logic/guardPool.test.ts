import type { Member } from '../../../shared/types'
import { countAtBase, guardPool } from './guardPool'

const member = (name: string, extra: Partial<Member> = {}): Member => ({
  id: `m-${name}`,
  name,
  availability: 'base',
  ...extra,
})
const names = (members: Member[]) => members.map((m) => m.name)

const members = [
  member('Platoon', { role: 'commander', commanderRank: 'platoon-commander' }),
  member('Sergeant', { role: 'commander', commanderRank: 'sergeant' }),
  member('Unranked', { role: 'commander' }),
  member('W1'),
  member('W2', { role: 'warrior' }),
  member('Home', { availability: 'home' }),
  member('HomeSergeant', { role: 'commander', availability: 'home' }),
]

describe('guardPool', () => {
  it('leaves out only the platoon commanders until told otherwise', () => {
    expect(names(guardPool(members))).toEqual(['Sergeant', 'Unranked', 'W1', 'W2'])
  })

  it('leaves out the given ranks, counting a commander without one as a sergeant', () => {
    expect(names(guardPool(members, []))).toEqual(['Platoon', 'Sergeant', 'Unranked', 'W1', 'W2'])
    expect(names(guardPool(members, ['sergeant']))).toEqual(['Platoon', 'W1', 'W2'])
    expect(names(guardPool(members, ['sergeant', 'platoon-commander']))).toEqual(['W1', 'W2'])
  })
})

describe('countAtBase', () => {
  it('counts a rank at base', () => {
    expect(countAtBase(members, 'platoon-commander')).toBe(1)
    expect(countAtBase(members, 'sergeant')).toBe(2)
    expect(countAtBase([], 'sergeant')).toBe(0)
  })
})
