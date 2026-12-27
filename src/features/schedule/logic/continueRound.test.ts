import { describe, it, expect, vi } from 'vitest'
import {
  uniteSchedules,
  datetimeToSortKey,
  buildContinueRoundQueue,
  buildContinueRoundStations,
  linkedRounds,
  roundEndRange,
  stationEnd,
} from './continueRound'
import type { Schedule, ScheduleStation } from '../../../shared/types'

function makeParticipant(name: string, startTime: string, endTime: string, date: string) {
  return { name, startTime, endTime, date, durationMinutes: 60 }
}

function makeSchedule(overrides: Partial<Schedule> = {}): Schedule {
  return {
    id: 's1',
    name: 'Round',
    groupId: 'g1',
    createdAt: '2024-01-01T00:00:00Z',
    date: '2024-01-01',
    stations: [],
    unevenDistributionMode: 'equal-duration',
    ...overrides,
  }
}

describe('datetimeToSortKey', () => {
  it('returns a larger value for a later date', () => {
    const day1 = datetimeToSortKey('2024-01-01', '23:00')
    const day2 = datetimeToSortKey('2024-01-02', '00:20')
    expect(day2).toBeGreaterThan(day1)
  })

  it('returns a larger value for a later time on the same date', () => {
    const earlier = datetimeToSortKey('2024-01-01', '20:00')
    const later = datetimeToSortKey('2024-01-01', '21:00')
    expect(later).toBeGreaterThan(earlier)
  })

  it('midnight-crossing: 23:00 on day 1 sorts before 00:20 on day 2', () => {
    const end = datetimeToSortKey('2024-01-01', '23:00')
    const wrap = datetimeToSortKey('2024-01-02', '00:20')
    expect(wrap).toBeGreaterThan(end)
  })
})

/** A station whose last shift starts at `startTime` on `date` and lasts `durationMinutes`. */
function makeEndingStation(
  startTime: string,
  endTime: string,
  date: string,
  durationMinutes: number,
): ScheduleStation {
  return {
    stationConfigId: `st-${startTime}`,
    stationName: 'Alpha',
    stationType: 'time-based',
    participants: [
      makeParticipant('First', '10:00', '11:00', date),
      { name: 'Last', startTime, endTime, date, durationMinutes },
    ],
  }
}

describe('stationEnd', () => {
  it.each([
    ['before midnight', '21:00', '22:00', '2026-03-16', 60, '2026-03-16'],
    ['exactly at 00:00', '23:00', '00:00', '2026-03-16', 60, '2026-03-17'],
    ['after midnight', '23:00', '01:00', '2026-03-16', 120, '2026-03-17'],
    ['after a start past midnight', '00:00', '01:00', '2026-03-17', 60, '2026-03-17'],
    ['in the next month', '23:00', '00:30', '2026-01-31', 90, '2026-02-01'],
    ['in the next year', '23:00', '00:30', '2026-12-31', 90, '2027-01-01'],
    ['a full day later', '20:00', '20:00', '2026-03-16', 1440, '2026-03-17'],
    ['more than a day later', '20:00', '22:00', '2026-03-16', 1560, '2026-03-17'],
    ['two midnights later', '20:00', '01:00', '2026-03-16', 1740, '2026-03-18'],
  ])('dates a last shift ending %s', (_case, start, end, date, minutes, endDate) => {
    expect(stationEnd(makeEndingStation(start, end, date, minutes))).toEqual({
      time: end,
      date: endDate,
    })
  })

  it('is null for a station without shifts', () => {
    const empty = { ...makeEndingStation('20:00', '21:00', '2026-03-16', 60), participants: [] }
    expect(stationEnd(empty)).toBeNull()
  })
})

describe('roundEndRange', () => {
  it('orders posts that end on both sides of midnight', () => {
    const range = roundEndRange([
      makeEndingStation('23:00', '00:30', '2026-03-16', 90),
      makeEndingStation('22:30', '23:30', '2026-03-16', 60),
    ])
    expect(range).toEqual({
      earliest: { time: '23:30', date: '2026-03-16' },
      latest: { time: '00:30', date: '2026-03-17' },
    })
  })

  it('orders posts that end on both sides of a month and a year change', () => {
    for (const [before, after] of [
      ['2026-01-31', '2026-02-01'],
      ['2026-12-31', '2027-01-01'],
    ]) {
      const range = roundEndRange([
        makeEndingStation('23:00', '00:30', before, 90),
        makeEndingStation('22:30', '23:30', before, 60),
      ])
      expect(range?.earliest).toEqual({ time: '23:30', date: before })
      expect(range?.latest).toEqual({ time: '00:30', date: after })
    }
  })

  it('gives one end when a post crosses midnight into the hour another post ends', () => {
    const range = roundEndRange([
      makeEndingStation('23:00', '01:00', '2026-03-16', 120),
      makeEndingStation('00:00', '01:00', '2026-03-17', 60),
    ])
    expect(range?.earliest).toEqual(range?.latest)
  })

  it('skips stations without shifts and is null when none has one', () => {
    const station = makeEndingStation('21:00', '22:00', '2026-03-16', 60)
    const empty = { ...station, participants: [] }
    const end = { time: '22:00', date: '2026-03-16' }
    expect(roundEndRange([empty, station])).toEqual({ earliest: end, latest: end })
    expect(roundEndRange([empty])).toBeNull()
    expect(roundEndRange([])).toBeNull()
  })
})

describe('uniteSchedules — midnight-crossing sort', () => {
  it('sorts participants correctly when parent ends at 23:00 and child starts at 00:20 next day', () => {
    const parent = makeSchedule({
      id: 'parent1',
      name: 'Seder 1',
      stations: [
        {
          stationConfigId: 's1',
          stationName: 'Alpha',
          stationType: 'time-based',
          participants: [
            makeParticipant('Alice', '22:00', '23:00', '2024-01-01'),
            makeParticipant('Bob', '23:00', '00:00', '2024-01-01'),
          ],
        },
      ],
    })

    const child = makeSchedule({
      id: 'child1',
      name: 'Seder 2',
      parentScheduleId: 'parent1',
      stations: [
        {
          stationConfigId: 's1',
          stationName: 'Alpha',
          stationType: 'time-based',
          participants: [
            makeParticipant('Charlie', '00:20', '01:20', '2024-01-02'),
            makeParticipant('Dave', '01:20', '02:20', '2024-01-02'),
          ],
        },
      ],
    })

    const unified = uniteSchedules(parent, child)
    const names = unified.stations[0].participants.map((p) => p.name)

    // Alice (22:00 day1) → Bob (23:00 day1) → Charlie (00:20 day2) → Dave (01:20 day2)
    expect(names).toEqual(['Alice', 'Bob', 'Charlie', 'Dave'])
  })

  it('sorts correctly without midnight crossing (normal case)', () => {
    const parent = makeSchedule({
      id: 'parent1',
      name: 'Seder 1',
      stations: [
        {
          stationConfigId: 's1',
          stationName: 'Alpha',
          stationType: 'time-based',
          participants: [
            makeParticipant('Alice', '20:00', '21:00', '2024-01-01'),
            makeParticipant('Bob', '21:00', '22:00', '2024-01-01'),
          ],
        },
      ],
    })

    const child = makeSchedule({
      id: 'child1',
      name: 'Seder 2',
      parentScheduleId: 'parent1',
      stations: [
        {
          stationConfigId: 's1',
          stationName: 'Alpha',
          stationType: 'time-based',
          participants: [makeParticipant('Charlie', '22:00', '23:00', '2024-01-01')],
        },
      ],
    })

    const unified = uniteSchedules(parent, child)
    const names = unified.stations[0].participants.map((p) => p.name)

    expect(names).toEqual(['Alice', 'Bob', 'Charlie'])
  })

  it('uses parent name, not child name', () => {
    const parent = makeSchedule({ id: 'p1', name: 'Parent Round' })
    const child = makeSchedule({ id: 'c1', name: 'Child Round', parentScheduleId: 'p1' })
    const unified = uniteSchedules(parent, child)
    expect(unified.name).toBe('Parent Round')
  })

  it('uses parent quote and author, not child', () => {
    const parent = makeSchedule({
      id: 'p1',
      name: 'P',
      quote: 'Parent quote',
      quoteAuthor: 'Parent author',
    })
    const child = makeSchedule({
      id: 'c1',
      name: 'C',
      parentScheduleId: 'p1',
      quote: 'Child quote',
      quoteAuthor: 'Child author',
    })
    const unified = uniteSchedules(parent, child)
    expect(unified.quote).toBe('Parent quote')
    expect(unified.quoteAuthor).toBe('Parent author')
  })

  it('includes station only in parent', () => {
    const parent = makeSchedule({
      id: 'p1',
      name: 'P',
      stations: [
        {
          stationConfigId: 's1',
          stationName: 'Alpha',
          stationType: 'time-based',
          participants: [makeParticipant('Alice', '20:00', '21:00', '2024-01-01')],
        },
        {
          stationConfigId: 's2',
          stationName: 'Beta',
          stationType: 'time-based',
          participants: [makeParticipant('Eve', '20:00', '21:00', '2024-01-01')],
        },
      ],
    })
    const child = makeSchedule({
      id: 'c1',
      name: 'C',
      parentScheduleId: 'p1',
      stations: [
        {
          stationConfigId: 's1',
          stationName: 'Alpha',
          stationType: 'time-based',
          participants: [makeParticipant('Bob', '21:00', '22:00', '2024-01-01')],
        },
      ],
    })
    const unified = uniteSchedules(parent, child)
    const stationNames = unified.stations.map((s) => s.stationName)
    expect(stationNames).toContain('Alpha')
    expect(stationNames).toContain('Beta')
    const beta = unified.stations.find((s) => s.stationName === 'Beta')
    expect(beta?.participants.map((p) => p.name)).toEqual(['Eve'])
  })

  it('participant date is included in unified schedule', () => {
    const parent = makeSchedule({
      id: 'p1',
      name: 'P',
      stations: [
        {
          stationConfigId: 's1',
          stationName: 'Alpha',
          stationType: 'time-based',
          participants: [makeParticipant('Alice', '23:00', '00:00', '2024-01-01')],
        },
      ],
    })
    const child = makeSchedule({
      id: 'c1',
      name: 'C',
      parentScheduleId: 'p1',
      stations: [
        {
          stationConfigId: 's1',
          stationName: 'Alpha',
          stationType: 'time-based',
          participants: [makeParticipant('Bob', '00:20', '01:20', '2024-01-02')],
        },
      ],
    })
    const unified = uniteSchedules(parent, child)
    const alice = unified.stations[0].participants.find((p) => p.name === 'Alice')
    const bob = unified.stations[0].participants.find((p) => p.name === 'Bob')
    expect(alice?.date).toBe('2024-01-01')
    expect(bob?.date).toBe('2024-01-02')
  })
})

describe('buildContinueRoundQueue — midnight-crossing sort', () => {
  it('first participant (23:00 day1) sorts before midnight-crossing participants, not last', () => {
    // Regression test: timeToMinutes(23:00) = 1380 > timeToMinutes(00:20) = 20,
    // so without date-aware comparison the 23:00 participant would incorrectly sort last.
    const previousSchedule = makeSchedule({
      id: 'p1',
      stations: [
        {
          stationConfigId: 's1',
          stationName: 'Alpha',
          stationType: 'time-based',
          participants: [
            makeParticipant('Henry', '23:00', '00:20', '2024-01-01'),
            makeParticipant('Sahar', '00:20', '01:40', '2024-01-02'),
            makeParticipant('Shalom', '01:40', '03:00', '2024-01-02'),
            makeParticipant('Dave', '03:00', '04:20', '2024-01-02'),
          ],
        },
      ],
    })

    const groupMembers = [
      { name: 'Henry', availability: 'base' as const },
      { name: 'Sahar', availability: 'base' as const },
      { name: 'Shalom', availability: 'base' as const },
      { name: 'Dave', availability: 'base' as const },
    ]

    const queue = buildContinueRoundQueue([previousSchedule], groupMembers)

    // Henry started earliest (23:00 day1) → must be first in queue
    expect(queue[0]).toBe('Henry')
    // Remaining order: Sahar (00:20), Shalom (01:40), Dave (03:00)
    expect(queue[1]).toBe('Sahar')
    expect(queue[2]).toBe('Shalom')
    expect(queue[3]).toBe('Dave')
  })
})

describe('buildContinueRoundQueue — ties', () => {
  it('orders warriors tied on their previous start by previous station order, not at random', () => {
    // A falling Math.random would reverse a random tie-break.
    let r = 1
    const random = vi.spyOn(Math, 'random').mockImplementation(() => (r -= 0.1))
    const previousSchedule = makeSchedule({
      stations: ['A', 'B', 'C'].map((name, i) => ({
        stationConfigId: `s${i}`,
        stationName: `Station ${i}`,
        stationType: 'time-based' as const,
        participants: [makeParticipant(name, '20:00', '21:00', '2024-01-01')],
      })),
    })
    const members = ['C', 'B', 'A'].map((name) => ({ name, availability: 'base' as const }))

    expect(buildContinueRoundQueue([previousSchedule], members)).toEqual(['A', 'B', 'C'])
    random.mockRestore()
  })
})

/** A one-station round in which `names` guard an hour each from 20:00 on `date`. */
function hourlyRound(id: string, date: string, names: string[], parentScheduleId?: string) {
  return makeSchedule({
    id,
    parentScheduleId,
    stations: [
      {
        stationConfigId: `st-${id}`,
        stationName: 'Alpha',
        stationType: 'time-based',
        participants: names.map((name, i) =>
          makeParticipant(name, `${20 + i}:00`, `${21 + i}:00`, date),
        ),
      },
    ],
  })
}

describe('linkedRounds', () => {
  const first = hourlyRound('r1', '2026-01-15', ['A'])
  const second = hourlyRound('r2', '2026-01-16', ['B'], 'r1')
  const third = hourlyRound('r3', '2026-01-17', ['C'], 'r2')

  it('follows the parents, newest first', () => {
    expect(linkedRounds([first, third, second], 'r3')).toEqual([third, second, first])
    expect(linkedRounds([first], undefined)).toEqual([])
  })

  it('stops at a deleted round', () => {
    expect(linkedRounds([first, third], 'r3')).toEqual([third])
    expect(linkedRounds([first], 'r2')).toEqual([])
  })

  it('stops at a loop', () => {
    const looped = { ...first, parentScheduleId: 'r3' }
    expect(linkedRounds([looped, second, third], 'r2')).toEqual([second, looped, third])
    const own = { ...first, parentScheduleId: 'r1' }
    expect(linkedRounds([own], 'r1')).toEqual([own])
  })
})

describe('continuing partial rounds', () => {
  const members = ['D', 'C', 'B', 'A', 'E'].map((name) => ({ name, availability: 'base' as const }))
  const rounds = [
    hourlyRound('r2', '2026-01-16', ['C', 'A'], 'r1'),
    hourlyRound('r1', '2026-01-15', ['A', 'B']),
  ]

  it('puts whoever never guarded first, then whoever guarded longest ago in any linked round', () => {
    const queue = buildContinueRoundQueue(rounds, members)
    expect(queue.slice(0, 2).sort()).toEqual(['D', 'E'])
    expect(queue.slice(2)).toEqual(['B', 'C', 'A'])
  })

  it('fills each station to its own count and leaves the end of the queue out', () => {
    const wizard = ['x', 'y'].map((id) => ({
      config: { id, name: id, type: 'time-based' as const },
      participants: [],
      startTime: '20:00',
      startDate: '2026-01-17',
    }))
    const filled = buildContinueRoundStations(['D', 'E', 'B', 'C', 'A'], wizard, [], [1, 3])
    expect(filled.map((s) => s.participants.map((p) => p.name))).toEqual([['D'], ['E', 'B', 'C']])
  })

  it('moves a warrior off the station of the last round they guarded in, however far back', () => {
    const wizard = ['st-r1', 'st-r2'].map((id) => ({
      config: { id, name: id, type: 'time-based' as const },
      participants: [],
      startTime: '20:00',
      startDate: '2026-01-17',
    }))
    const filled = buildContinueRoundStations(['B', 'C'], wizard, rounds)
    expect(filled.map((s) => s.participants[0].name)).toEqual(['C', 'B'])
  })
})
