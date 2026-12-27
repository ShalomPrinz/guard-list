import type { CommanderChoice, Member } from '../../../shared/types'
import { chooseCommander, chooseRank, commandersAtBase, guardPool, isRankOn } from './guardPool'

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
    expect(names(guardPool(members, { commandersOut: [] }))).toEqual([
      'Platoon',
      'Sergeant',
      'Unranked',
      'W1',
      'W2',
    ])
    expect(names(guardPool(members, { commandersOut: ['sergeant'] }))).toEqual([
      'Platoon',
      'W1',
      'W2',
    ])
    expect(names(guardPool(members, { commandersOut: ['sergeant', 'platoon-commander'] }))).toEqual(
      ['W1', 'W2'],
    )
  })
})

describe('commandersAtBase', () => {
  it('lists a rank at base', () => {
    expect(names(commandersAtBase(members, 'platoon-commander'))).toEqual(['Platoon'])
    expect(names(commandersAtBase(members, 'sergeant'))).toEqual(['Sergeant', 'Unranked'])
  })
})

describe('choosing commanders', () => {
  const pool = (choice: CommanderChoice, from = members) => names(guardPool(from, choice))

  it('turns one commander off and on without touching the rest of the rank', () => {
    const off = chooseCommander('m-Sergeant', false, {})
    expect(pool(off)).toEqual(['Unranked', 'W1', 'W2'])
    expect(pool(chooseCommander('m-Sergeant', true, off))).toEqual(pool({}))
  })

  it('keeps a rank on when its commanders go off one by one', () => {
    let choice = chooseCommander('m-Sergeant', false, {})
    choice = chooseCommander('m-Unranked', false, choice)
    expect(pool(choice)).toEqual(['W1', 'W2'])
    expect(isRankOn(members, 'sergeant', choice)).toBe(true)
  })

  it('starts with every commander on when a rank is turned on again', () => {
    let choice = chooseCommander('m-Sergeant', false, {})
    choice = chooseCommander('m-Platoon', true, choice)
    choice = chooseRank(members, 'sergeant', false, choice)
    expect(isRankOn(members, 'sergeant', choice)).toBe(false)
    expect(pool(choice)).toEqual(['Platoon', 'W1', 'W2'])
    choice = chooseRank(members, 'sergeant', true, choice)
    expect(pool(choice)).toEqual(['Platoon', 'Sergeant', 'Unranked', 'W1', 'W2'])
  })

  it('gives a commander back from home the choice of the rank, not of whoever was alone', () => {
    const platoon2 = member('Platoon2', { role: 'commander', commanderRank: 'platoon-commander' })
    const back = [...members, platoon2]
    const on = chooseCommander('m-Platoon', true, {})
    expect(pool(on, back)).toEqual(pool(on))
    expect(isRankOn(back, 'platoon-commander', on)).toBe(true)
  })

  it('holds through a new name and a new rank, and never leaves out a warrior', () => {
    const off = chooseCommander('m-Sergeant', false, {})
    const change = (extra: Partial<Member>) =>
      members.map((m) => (m.id === 'm-Sergeant' ? { ...m, ...extra } : m))
    expect(pool(off, change({ name: 'New' }))).not.toContain('New')
    const promoted = change({ commanderRank: 'platoon-commander' })
    expect(pool({ ...off, commandersOut: [] }, promoted)).not.toContain('Sergeant')
    expect(pool(off, change({ role: 'warrior' }))).toContain('Sergeant')
  })
})
