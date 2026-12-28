import { describe, expect, it } from 'vitest'
import { removeWarrior, swapCandidates, swapWarrior } from './swap'
import type { Member, ScheduleStation } from '../../../shared/types'

const member = (name: string, extra: Partial<Member> = {}): Member => ({
  id: name,
  name,
  availability: 'base',
  ...extra,
})

const slot = (name: string, startTime: string, endTime: string) => ({
  name,
  startTime,
  endTime,
  date: '2026-01-01',
  durationMinutes: 60,
})

const stations: ScheduleStation[] = [
  {
    stationConfigId: 'a',
    stationName: 'Gate',
    stationType: 'time-based',
    participants: [
      slot('A', '20:00', '21:00'),
      slot('B', '21:00', '22:00'),
      slot('C', '22:00', '23:00'),
    ],
  },
  {
    stationConfigId: 'b',
    stationName: 'Roof',
    stationType: 'time-based',
    participants: [slot('D', '20:00', '21:00')],
  },
]

describe('swapCandidates', () => {
  it('is who is at base, in no station, not excluded and not a commander the round left out', () => {
    const members = [
      member('A'),
      member('E'),
      member('F'),
      member('Home', { availability: 'home' }),
      member('Boss', { role: 'commander', commanderRank: 'platoon-commander' }),
    ]
    expect(swapCandidates(stations, members, {})).toEqual(['E', 'F'])
    expect(swapCandidates(stations, members, {}, new Set(['E']))).toEqual(['F'])
    expect(swapCandidates(stations, members, { commandersOut: [] })).toEqual(['E', 'F', 'Boss'])
  })
})

describe('swapWarrior', () => {
  it('puts the new name in the same place and hours, leaving the rest as it was', () => {
    const next = swapWarrior(stations, 0, 1, 'E')
    expect(next[0].participants[1]).toEqual(slot('E', '21:00', '22:00'))
    expect(next[0].participants[0]).toBe(stations[0].participants[0])
    expect(next[1]).toBe(stations[1])
  })
})

describe('removeWarrior', () => {
  it('moves everyone after him one slot earlier and drops the last slot', () => {
    const next = removeWarrior(stations, 0, 0)
    expect(next[0].participants).toEqual([slot('B', '20:00', '21:00'), slot('C', '21:00', '22:00')])
    expect(next[1]).toBe(stations[1])
  })

  it('drops only the last slot when he is last', () => {
    expect(removeWarrior(stations, 0, 2)[0].participants).toEqual(
      stations[0].participants.slice(0, 2),
    )
  })
})
