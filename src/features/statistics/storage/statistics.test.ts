import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createLocalStorageMock } from '../../../shared/testing/localStorageMock'
import { kvDel, kvDelAll, kvSet } from '../../../services/cloudStorage'
import {
  getStatistics,
  saveStatistics,
  resetStatistics,
  finishStatisticsReset,
  isStatisticsResetPending,
  recordScheduleShifts,
  removeScheduleShifts,
  renameScheduleShifts,
} from './statistics'
import type { Schedule, ShiftRecord } from '../../../shared/types'

function makeShiftRecord(overrides: Partial<ShiftRecord> = {}): ShiftRecord {
  return {
    scheduleId: 's1',
    scheduleName: 'Night Watch',
    stationName: 'Main Gate',
    date: '2026-01-01',
    startTime: '22:00',
    endTime: '23:30',
    durationMinutes: 90,
    ...overrides,
  }
}

/** A one-station list; each entry is a participant and their minutes. */
function makeSchedule(shifts: [string, number][], overrides: Partial<Schedule> = {}): Schedule {
  return {
    id: 's1',
    name: 'Night Watch',
    groupId: 'g1',
    createdAt: '2026-01-01T22:00:00.000Z',
    date: '2026-01-01',
    unevenDistributionMode: 'equal-duration',
    stations: [
      {
        stationConfigId: 'st1',
        stationName: 'Main Gate',
        stationType: 'time-based',
        participants: shifts.map(([name, durationMinutes]) => ({
          name,
          durationMinutes,
          startTime: '22:00',
          endTime: '23:30',
          date: '2026-01-01',
        })),
      },
    ],
    ...overrides,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('getStatistics', () => {
  it('returns empty participants object when storage is empty', () => {
    const stats = getStatistics(createLocalStorageMock())
    expect(stats).toEqual({ participants: {} })
  })

  it('returns empty participants object on malformed JSON', () => {
    const storage = createLocalStorageMock()
    storage.setItem('statistics', 'bad-json')
    expect(getStatistics(storage)).toEqual({ participants: {} })
  })
})

describe('saveStatistics / getStatistics round-trip', () => {
  it('persists and retrieves statistics correctly', () => {
    const storage = createLocalStorageMock()
    const stats = {
      participants: {
        Alice: { totalShifts: 2, totalMinutes: 180, history: [makeShiftRecord()] },
      },
    }
    saveStatistics(stats, storage)
    expect(getStatistics(storage)).toEqual(stats)
  })
})

describe('resetStatistics', () => {
  it('clears all statistics', () => {
    const storage = createLocalStorageMock()
    recordScheduleShifts(makeSchedule([['Alice', 90]]), storage)
    resetStatistics(storage)
    expect(getStatistics(storage)).toEqual({ participants: {} })
  })

  it('clears every participant from the backup, with nothing left pending', async () => {
    const storage = createLocalStorageMock()
    resetStatistics(storage)
    expect(kvDelAll).toHaveBeenCalledWith('statistics:')
    await vi.waitFor(() => expect(isStatisticsResetPending(storage)).toBe(false))
  })

  it('stays pending while the server gives no answer, then backs up what came after the reset', async () => {
    const storage = createLocalStorageMock()
    vi.mocked(kvDelAll).mockRejectedValue(new Error('down'))
    resetStatistics(storage)
    await finishStatisticsReset(storage)
    expect(isStatisticsResetPending(storage)).toBe(true)
    recordScheduleShifts(makeSchedule([['Alice', 60]]), storage)

    vi.clearAllMocks()
    vi.mocked(kvDelAll).mockResolvedValue(undefined)
    await finishStatisticsReset(storage)
    expect(isStatisticsResetPending(storage)).toBe(false)
    expect(kvSet).toHaveBeenCalledTimes(1)
    expect(kvSet).toHaveBeenCalledWith(
      'statistics:Alice',
      expect.objectContaining({ totalShifts: 1, totalMinutes: 60 }),
    )

    await finishStatisticsReset(storage)
    expect(kvDelAll).toHaveBeenCalledTimes(1)
  })
})

describe('recordScheduleShifts', () => {
  it('records each shift with its list and totals', () => {
    const storage = createLocalStorageMock()
    recordScheduleShifts(
      makeSchedule([
        ['Alice', 90],
        ['Bob', 60],
        ['Alice', 30],
      ]),
      storage,
    )
    const { Alice, Bob } = getStatistics(storage).participants
    expect(Alice).toMatchObject({ totalShifts: 2, totalMinutes: 120 })
    expect(Alice.history[0]).toEqual(makeShiftRecord())
    expect(Bob).toMatchObject({ totalShifts: 1, totalMinutes: 60 })
  })

  it('adds up across lists and keeps names that differ by case apart', () => {
    const storage = createLocalStorageMock()
    recordScheduleShifts(makeSchedule([['Alice', 90]]), storage)
    recordScheduleShifts(
      makeSchedule(
        [
          ['Alice', 60],
          ['alice', 30],
        ],
        { id: 's2' },
      ),
      storage,
    )
    const { Alice, alice } = getStatistics(storage).participants
    expect(Alice).toMatchObject({ totalShifts: 2, totalMinutes: 150 })
    expect(alice).toMatchObject({ totalShifts: 1, totalMinutes: 30 })
  })

  it('replaces what an earlier save of the same list recorded, other lists untouched', () => {
    const storage = createLocalStorageMock()
    recordScheduleShifts(makeSchedule([['Alice', 40]], { id: 'other' }), storage)
    recordScheduleShifts(
      makeSchedule([
        ['Alice', 90],
        ['Bob', 90],
      ]),
      storage,
    )
    recordScheduleShifts(
      makeSchedule([
        ['Alice', 60],
        ['Dana', 60],
      ]),
      storage,
    )
    const { participants } = getStatistics(storage)
    expect(Object.keys(participants)).toEqual(['Alice', 'Dana'])
    expect(participants['Alice']).toMatchObject({ totalShifts: 2, totalMinutes: 100 })
    expect(participants['Dana']).toMatchObject({ totalShifts: 1, totalMinutes: 60 })
  })

  it('counts a list saved again after a reset once', () => {
    const storage = createLocalStorageMock()
    recordScheduleShifts(makeSchedule([['Alice', 90]]), storage)
    resetStatistics(storage)
    recordScheduleShifts(makeSchedule([['Alice', 60]]), storage)
    recordScheduleShifts(makeSchedule([['Alice', 60]]), storage)
    expect(getStatistics(storage).participants['Alice']).toMatchObject({
      totalShifts: 1,
      totalMinutes: 60,
    })
  })

  it('backs up who changed, drops who left from the backup, and skips the rest', () => {
    const storage = createLocalStorageMock()
    recordScheduleShifts(
      makeSchedule([
        ['Alice', 90],
        ['Bob', 90],
      ]),
      storage,
    )
    vi.clearAllMocks()
    recordScheduleShifts(
      makeSchedule([
        ['Alice', 90],
        ['Dana', 90],
      ]),
      storage,
    )
    expect(kvSet).toHaveBeenCalledTimes(1)
    expect(kvSet).toHaveBeenCalledWith(
      'statistics:Dana',
      expect.objectContaining({ totalShifts: 1, totalMinutes: 90 }),
    )
    expect(kvDel).toHaveBeenCalledTimes(1)
    expect(kvDel).toHaveBeenCalledWith('statistics:Bob')
  })
})

describe('removeScheduleShifts', () => {
  it('takes the list out of the totals and drops participants left with nothing', () => {
    const storage = createLocalStorageMock()
    recordScheduleShifts(
      makeSchedule([
        ['Alice', 90],
        ['Bob', 90],
      ]),
      storage,
    )
    recordScheduleShifts(makeSchedule([['Alice', 60]], { id: 's2' }), storage)
    removeScheduleShifts('s1', storage)
    const { participants } = getStatistics(storage)
    expect(Object.keys(participants)).toEqual(['Alice'])
    expect(participants['Alice']).toMatchObject({ totalShifts: 1, totalMinutes: 60 })
    expect(kvDel).toHaveBeenCalledWith('statistics:Bob')
  })

  it('leaves everything alone for a list with no records', () => {
    const storage = createLocalStorageMock()
    recordScheduleShifts(makeSchedule([['Alice', 90]]), storage)
    const before = getStatistics(storage)
    vi.clearAllMocks()
    removeScheduleShifts('ghost', storage)
    expect(getStatistics(storage)).toEqual(before)
    expect(kvSet).not.toHaveBeenCalled()
    expect(kvDel).not.toHaveBeenCalled()
  })
})

describe('renameScheduleShifts', () => {
  it("changes only that list's name, and records nothing after a reset", () => {
    const storage = createLocalStorageMock()
    recordScheduleShifts(makeSchedule([['Alice', 90]]), storage)
    recordScheduleShifts(makeSchedule([['Alice', 60]], { id: 's2' }), storage)
    renameScheduleShifts('s1', 'Renamed', storage)
    const names = getStatistics(storage).participants['Alice'].history.map((r) => r.scheduleName)
    expect(names.sort()).toEqual(['Night Watch', 'Renamed'])

    resetStatistics(storage)
    renameScheduleShifts('s1', 'Again', storage)
    expect(getStatistics(storage)).toEqual({ participants: {} })
  })
})
