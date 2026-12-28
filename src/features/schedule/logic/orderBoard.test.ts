import {
  countUnassigned,
  findContainer,
  findTargetContainer,
  initOrderState,
  moveToHoveredContainer,
  reLotteryStations,
  removeFromStation,
  reorderWithinContainer,
  sendStationParticipantHome,
  setUnassignedAvailability,
  shuffleStationParticipants,
  toWizardStations,
  type OrderState,
  type ParticipantItem,
} from './orderBoard'
import type {
  Member,
  RoundLimit,
  Schedule,
  WizardSession,
  WizardStation,
} from '../../../shared/types'

function member(name: string, availability: 'base' | 'home' = 'base'): Member {
  return { id: `m-${name}`, name, availability }
}

function wizardStation(id: string, names: string[] = []): WizardStation {
  return {
    config: { id, name: `Station ${id}`, type: 'time-based' },
    participants: names.map((name) => ({ name })),
    startTime: '20:00',
    startDate: '2024-01-01',
  }
}

function makeSession(overrides: Partial<WizardSession> = {}): WizardSession {
  return {
    mode: 'new',
    groupId: 'g1',
    groupName: 'Group',
    stations: [wizardStation('a'), wizardStation('b')],
    timeConfig: {
      startTime: '20:00',
      endTime: '22:00',
      roundingAlgorithm: 'round-up-10',
      unevenMode: 'equal-duration',
    },
    scheduleName: 'Round',
    date: '2024-01-01',
    ...overrides,
  }
}

function item(id: string, availability: 'base' | 'home' = 'base'): ParticipantItem {
  return { id, name: id.toUpperCase(), availability }
}

function board(): OrderState {
  return {
    stations: [
      {
        stationConfigId: 'a',
        stationName: 'A',
        participants: [item('a1'), item('a2'), item('a3')],
      },
      { stationConfigId: 'b', stationName: 'B', participants: [item('b1')] },
      { stationConfigId: 'c', stationName: 'C', participants: [] },
    ],
    unassigned: [item('u1', 'home'), item('u2')],
  }
}

const names = (items: ParticipantItem[]) => items.map((p) => p.id)

describe('initOrderState', () => {
  it('splits base members across stations and leaves home members unassigned', () => {
    const members = [member('A'), member('B'), member('C'), member('H', 'home')]
    const state = initOrderState(makeSession(), members)

    const counts = state.stations.map((s) => s.participants.length)
    expect(counts.reduce((a, b) => a + b, 0)).toBe(3)
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1)
    const assigned = state.stations.flatMap((s) => s.participants.map((p) => p.name)).sort()
    expect(assigned).toEqual(['A', 'B', 'C'])
    expect(
      state.stations.every((s) => s.participants.every((p) => p.availability === 'base')),
    ).toBe(true)
    expect(state.unassigned).toEqual([expect.objectContaining({ name: 'H', availability: 'home' })])
    expect(state.stations.map((s) => [s.stationConfigId, s.stationName])).toEqual([
      ['a', 'Station a'],
      ['b', 'Station b'],
    ])
  })

  it('gives every item a unique id', () => {
    const state = initOrderState(makeSession(), [member('A'), member('B'), member('H', 'home')])
    const ids = [...state.stations.flatMap((s) => s.participants), ...state.unassigned].map(
      (p) => p.id,
    )
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('restores the session order on Back, as base, and unassigns everyone else', () => {
    const session = makeSession({
      stations: [wizardStation('a', ['B', 'A']), wizardStation('b', ['H'])],
    })
    const members = [member('A'), member('B'), member('C'), member('H', 'home')]
    const state = initOrderState(session, members)

    expect(state.stations.map((s) => s.participants.map((p) => p.name))).toEqual([
      ['B', 'A'],
      ['H'],
    ])
    expect(state.stations[1].participants[0].availability).toBe('base')
    expect(state.unassigned.map((p) => [p.name, p.availability])).toEqual([['C', 'base']])
  })

  it('restores the session even in continue mode', () => {
    const session = makeSession({ mode: 'continue', stations: [wizardStation('a', ['A'])] })
    const prev = { stations: [] } as unknown as Schedule
    const state = initOrderState(session, [member('A'), member('B')], [prev])
    expect(state.stations[0].participants.map((p) => p.name)).toEqual(['A'])
    expect(state.unassigned.map((p) => p.name)).toEqual(['B'])
  })

  it('uses the continue-round ordering when there is a previous schedule', () => {
    const prev: Schedule = {
      id: 's1',
      name: 'Round',
      groupId: 'g1',
      createdAt: '2024-01-01T00:00:00Z',
      date: '2024-01-01',
      unevenDistributionMode: 'equal-duration',
      stations: [
        {
          stationConfigId: 'a',
          stationName: 'Station a',
          stationType: 'time-based',
          participants: [
            {
              name: 'A',
              startTime: '20:00',
              endTime: '21:00',
              date: '2024-01-01',
              durationMinutes: 60,
            },
            {
              name: 'B',
              startTime: '21:00',
              endTime: '22:00',
              date: '2024-01-01',
              durationMinutes: 60,
            },
          ],
        },
      ],
    }
    const session = makeSession({ mode: 'continue', stations: [wizardStation('a')] })
    const members = [member('A'), member('B'), member('H', 'home')]
    const state = initOrderState(session, members, [prev])

    expect(state.stations[0].participants.map((p) => p.name).sort()).toEqual(['A', 'B'])
    expect(state.unassigned.map((p) => p.name)).toEqual(['H'])
  })

  it('falls back to a fresh distribution in continue mode without a previous schedule', () => {
    const session = makeSession({ mode: 'continue', stations: [wizardStation('a')] })
    const state = initOrderState(session, [member('A'), member('B')])
    expect(state.stations[0].participants.map((p) => p.name).sort()).toEqual(['A', 'B'])
    expect(state.unassigned).toEqual([])
  })
})

describe('initOrderState with a round limit', () => {
  const members = [...'ABCDEFGH'].map((n) => member(n)).concat(member('H1', 'home'))
  const limited = (overrides: Partial<WizardSession> = {}) =>
    makeSession({
      timeConfig: {
        startTime: '20:00',
        fixedDurationMinutes: 30,
        roundingAlgorithm: 'round-up-10',
        unevenMode: 'equal-duration',
        limit: { by: 'count', warriorCount: 3 },
      },
      ...overrides,
    })

  it('places only as many as the limit needs; the rest wait at base for a new draw', () => {
    const state = initOrderState(limited(), members)
    expect(state.stations.map((s) => s.participants.length)).toEqual([2, 1])
    expect(state.unassigned.filter((p) => p.waiting && p.availability === 'base')).toHaveLength(5)
    expect(state.unassigned.find((p) => p.name === 'H1')?.waiting).toBeUndefined()

    const drawn = new Set<string>()
    let board = state
    for (let i = 0; i < 60; i++) {
      board = reLotteryStations(board)
      expect(board.stations.map((s) => s.participants.length)).toEqual([2, 1])
      const everyone = [...board.stations.flatMap((s) => s.participants), ...board.unassigned]
      expect(everyone.map((p) => p.name).sort()).toEqual(members.map((m) => m.name).sort())
      board.stations.forEach((s) => s.participants.forEach((p) => drawn.add(p.name)))
    }
    expect([...drawn].sort()).toEqual([...'ABCDEFGH'])
  })

  it('never draws back a warrior taken out by hand or sent home', () => {
    let board = initOrderState(limited({ stations: [wizardStation('a')] }), members)
    const [first, second] = board.stations[0].participants
    board = removeFromStation(board, 0, first.id, members)
    board = sendStationParticipantHome(board, 0, second.id)
    const waiting = board.unassigned.find((p) => p.waiting)!
    board = setUnassignedAvailability(board, waiting.id, 'home')
    for (let i = 0; i < 40; i++) {
      board = reLotteryStations(board)
      const placed = board.stations[0].participants.map((p) => p.name)
      for (const out of [first, second, waiting]) expect(placed).not.toContain(out.name)
    }
  })

  it('takes a continued round from the front of the queue, and a new draw keeps the same people', () => {
    const prev = {
      id: 's1',
      stations: [
        {
          stationConfigId: 'a',
          participants: [...'ABCDEF'].map((name, i) => ({
            name,
            startTime: `1${i}:00`,
            date: '2024-01-01',
          })),
        },
      ],
    } as unknown as Schedule
    const state = initOrderState(limited({ mode: 'continue' }), members, [prev])
    const placed = (s: OrderState) => s.stations.flatMap((st) => st.participants.map((p) => p.name))
    // G and H haven't guarded yet, and A guarded longest ago
    expect(placed(state).sort()).toEqual(['A', 'G', 'H'])
    expect(placed(reLotteryStations(state)).sort()).toEqual(['A', 'G', 'H'])
  })
})

describe('initOrderState with the commanders left out', () => {
  const commanders = ['Cmd1', 'Cmd2'].map((n): Member => ({ ...member(n), role: 'commander' }))
  const warriors = [...'ABCDEF'].map((n) => member(n))
  const members = [commanders[0], ...warriors, commanders[1]]
  const sessionWith = (limit?: RoundLimit, overrides: Partial<WizardSession> = {}) =>
    makeSession({
      timeConfig: {
        startTime: '20:00',
        fixedDurationMinutes: 30,
        roundingAlgorithm: 'round-up-10',
        unevenMode: 'equal-duration',
        limit,
        commandersOut: ['platoon-commander', 'sergeant'],
      },
      ...overrides,
    })
  const placed = (s: OrderState) => s.stations.flatMap((st) => st.participants.map((p) => p.name))
  const unassignedCommanders = (s: OrderState) =>
    s.unassigned
      .filter((p) => p.name.startsWith('Cmd'))
      .map(({ name, availability }) => [name, availability])

  it.each<[string, RoundLimit | undefined, number]>([
    ['no limit', undefined, 6],
    ['a number of warriors', { by: 'count', warriorCount: 3 }, 3],
    ['an hour', { by: 'hour', stopTime: '21:00' }, 4],
    ['more than there are', { by: 'count', warriorCount: 20 }, 6],
  ])('places only warriors, and no new draw takes a commander, with %s', (_, limit, count) => {
    let board = initOrderState(sessionWith(limit), members)
    for (let i = 0; i < 40; i++) {
      expect(placed(board)).toHaveLength(count)
      expect(placed(board).filter((n) => n.startsWith('Cmd'))).toEqual([])
      expect(unassignedCommanders(board)).toEqual([
        ['Cmd1', 'base'],
        ['Cmd2', 'base'],
      ])
      board = reLotteryStations(board)
    }
  })

  it('leaves out only the platoon commander by default', () => {
    const ranked = members.map((m): Member =>
      m.name === 'Cmd1' ? { ...m, commanderRank: 'platoon-commander' } : m,
    )
    const session = sessionWith()
    session.timeConfig.commandersOut = undefined
    const board = initOrderState(session, ranked)
    expect(placed(board).sort()).toEqual([...'ABCDEF', 'Cmd2'].sort())
  })

  it('keeps a commander who was dragged in when the board is restored', () => {
    const stations = [wizardStation('a', ['A', 'Cmd1']), wizardStation('b', ['B'])]
    const board = initOrderState(sessionWith(undefined, { stations }), members)
    expect(placed(board)).toEqual(['A', 'Cmd1', 'B'])
  })

  it('leaves them out of a continued round, and takes them first once they are let in', () => {
    const prev = {
      id: 's1',
      stations: [
        {
          stationConfigId: 'a',
          participants: [...'ABCDEF'].map((name, i) => ({
            name,
            startTime: `1${i}:00`,
            date: '2024-01-01',
          })),
        },
      ],
    } as unknown as Schedule
    const next = sessionWith({ by: 'count', warriorCount: 3 }, { mode: 'continue' })
    expect(placed(initOrderState(next, members, [prev])).sort()).toEqual(['A', 'B', 'C'])
    next.timeConfig.commandersOut = []
    expect(placed(initOrderState(next, members, [prev])).sort()).toEqual(['A', 'Cmd1', 'Cmd2'])
  })
})

describe('findContainer', () => {
  it('finds an item in unassigned or a station', () => {
    const s = board()
    expect(findContainer(s, 'u2')).toEqual({ inUnassigned: true })
    expect(findContainer(s, 'b1')).toEqual({ stationIdx: 1 })
    expect(findContainer(s, 'nope')).toBeNull()
  })
})

describe('findTargetContainer', () => {
  it('resolves items, station zones and the unassigned zone', () => {
    const s = board()
    expect(findTargetContainer(s, 'droppable-unassigned')).toEqual({ inUnassigned: true })
    expect(findTargetContainer(s, 'u1')).toEqual({ inUnassigned: true })
    expect(findTargetContainer(s, 'a2')).toEqual({ stationIdx: 0 })
    expect(findTargetContainer(s, 'droppable-c')).toEqual({ stationIdx: 2 })
    expect(findTargetContainer(s, 'droppable-z')).toBeNull()
  })
})

describe('moveToHoveredContainer', () => {
  it('returns prev for an unknown source or target', () => {
    const s = board()
    expect(moveToHoveredContainer(s, 'nope', 'a1', [])).toBe(s)
    expect(moveToHoveredContainer(s, 'a1', 'nope', [])).toBe(s)
  })

  it('returns prev within the same station or within unassigned', () => {
    const s = board()
    expect(moveToHoveredContainer(s, 'a1', 'a3', [])).toBe(s)
    expect(moveToHoveredContainer(s, 'u1', 'droppable-unassigned', [])).toBe(s)
  })

  it('moves a station item into another station before the hovered item, as base', () => {
    const next = moveToHoveredContainer(board(), 'a2', 'b1', [])
    expect(names(next.stations[0].participants)).toEqual(['a1', 'a3'])
    expect(names(next.stations[1].participants)).toEqual(['a2', 'b1'])
  })

  it('appends when hovering a station zone', () => {
    const next = moveToHoveredContainer(board(), 'a1', 'droppable-c', [])
    expect(names(next.stations[2].participants)).toEqual(['a1'])
  })

  it('moves an unassigned home item into a station as base', () => {
    const next = moveToHoveredContainer(board(), 'u1', 'a1', [])
    expect(names(next.unassigned)).toEqual(['u2'])
    expect(next.stations[0].participants[0]).toEqual({ id: 'u1', name: 'U1', availability: 'base' })
  })

  it('moves a station item into unassigned with its member availability', () => {
    const members = [member('A1', 'home')]
    const before = moveToHoveredContainer(board(), 'a1', 'u2', members)
    expect(names(before.unassigned)).toEqual(['u1', 'a1', 'u2'])
    expect(before.unassigned[1].availability).toBe('home')

    const appended = moveToHoveredContainer(board(), 'a2', 'droppable-unassigned', [])
    expect(names(appended.unassigned)).toEqual(['u1', 'u2', 'a2'])
    expect(appended.unassigned[2].availability).toBe('base')
  })
})

describe('reorderWithinContainer', () => {
  it('returns prev for unknown ids or across containers', () => {
    const s = board()
    expect(reorderWithinContainer(s, 'nope', 'a1')).toBe(s)
    expect(reorderWithinContainer(s, 'a1', 'nope')).toBe(s)
    expect(reorderWithinContainer(s, 'a1', 'b1')).toBe(s)
  })

  it('returns prev when dropping on a zone (no item position)', () => {
    const s = board()
    expect(reorderWithinContainer(s, 'a1', 'droppable-a')).toBe(s)
    expect(reorderWithinContainer(s, 'u1', 'droppable-unassigned')).toBe(s)
  })

  it('reorders within a station', () => {
    const next = reorderWithinContainer(board(), 'a1', 'a3')
    expect(names(next.stations[0].participants)).toEqual(['a2', 'a3', 'a1'])
  })

  it('reorders within unassigned', () => {
    const next = reorderWithinContainer(board(), 'u2', 'u1')
    expect(names(next.unassigned)).toEqual(['u2', 'u1'])
  })
})

describe('shuffleStationParticipants', () => {
  it('keeps the same members in the shuffled station and leaves others untouched', () => {
    const s = board()
    const next = shuffleStationParticipants(s, 0)
    expect(names(next.stations[0].participants).sort()).toEqual(['a1', 'a2', 'a3'])
    expect(next.stations[1]).toBe(s.stations[1])
    expect(next.unassigned).toBe(s.unassigned)
  })
})

describe('reLotteryStations', () => {
  it('redistributes all assigned items keeping per-station counts', () => {
    const s = board()
    const next = reLotteryStations(s)
    expect(next.stations.map((st) => st.participants.length)).toEqual([3, 1, 0])
    expect(names(next.stations.flatMap((st) => st.participants)).sort()).toEqual([
      'a1',
      'a2',
      'a3',
      'b1',
    ])
    expect(next.unassigned).toBe(s.unassigned)
  })
})

describe('removeFromStation', () => {
  it('moves the item to the end of unassigned with its member availability', () => {
    const next = removeFromStation(board(), 0, 'a2', [member('A2', 'home')])
    expect(names(next.stations[0].participants)).toEqual(['a1', 'a3'])
    expect(next.unassigned[2]).toEqual({ id: 'a2', name: 'A2', availability: 'home' })
  })

  it('defaults to base when the member is no longer in the group', () => {
    const next = removeFromStation(board(), 1, 'b1', [])
    expect(next.unassigned[2].availability).toBe('base')
  })

  it('returns prev for an unknown id', () => {
    const s = board()
    expect(removeFromStation(s, 0, 'b1', [])).toBe(s)
  })
})

describe('sendStationParticipantHome', () => {
  it('moves the item to unassigned as home', () => {
    const next = sendStationParticipantHome(board(), 0, 'a1')
    expect(names(next.stations[0].participants)).toEqual(['a2', 'a3'])
    expect(next.unassigned[2]).toEqual({ id: 'a1', name: 'A1', availability: 'home' })
  })

  it('returns prev for an unknown id', () => {
    const s = board()
    expect(sendStationParticipantHome(s, 1, 'a1')).toBe(s)
  })
})

describe('setUnassignedAvailability', () => {
  it('changes only the matching unassigned item', () => {
    const s = board()
    const next = setUnassignedAvailability(s, 'u1', 'base')
    expect(next.unassigned.map((p) => p.availability)).toEqual(['base', 'base'])
    expect(next.stations).toBe(s.stations)
  })
})

describe('toWizardStations', () => {
  it('writes the ordered names into each wizard station, keeping its other fields', () => {
    const ws = [wizardStation('a', ['X']), wizardStation('b'), wizardStation('c')]
    const result = toWizardStations(ws, board().stations)
    expect(result.map((s) => s.participants)).toEqual([
      [{ name: 'A1' }, { name: 'A2' }, { name: 'A3' }],
      [{ name: 'B1' }],
      [],
    ])
    expect(result[0].config).toBe(ws[0].config)
    expect(result[0].startTime).toBe('20:00')
  })
})

describe('countUnassigned', () => {
  it('counts members at base who are in no station', () => {
    const stations = [{ participants: [{ name: 'Dan' }] }, { participants: [] }]
    const members = [member('Dan'), member('Ron'), member('Gil', 'home'), member('Avi')]
    expect(countUnassigned(stations, members)).toBe(2)
    expect(countUnassigned(stations, [])).toBe(0)
  })
})
