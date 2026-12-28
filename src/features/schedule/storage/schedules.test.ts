import { describe, it, expect } from 'vitest'
import { createLocalStorageMock } from '../../../shared/testing/localStorageMock'
import {
  getSchedules,
  saveSchedules,
  getScheduleById,
  addSchedule,
  deleteSchedule,
  updateScheduleName,
  updateScheduleStations,
} from './schedules'
import { getStatistics, recordScheduleShifts } from '../../statistics/storage/statistics'
import type { Schedule } from '../../../shared/types'

function makeSchedule(overrides: Partial<Schedule> = {}): Schedule {
  return {
    id: 's1',
    name: 'Night Watch',
    groupId: 'g1',
    createdAt: '2026-01-01T22:00:00.000Z',
    date: '2026-01-01',
    stations: [],
    unevenDistributionMode: 'equal-duration',
    ...overrides,
  }
}

function makeGuardedSchedule(): Schedule {
  const shift = { startTime: '22:00', endTime: '23:00', date: '2026-01-01', durationMinutes: 60 }
  return makeSchedule({
    stations: [
      {
        stationConfigId: 'st1',
        stationName: 'Main Gate',
        stationType: 'time-based',
        participants: [{ name: 'Alice', ...shift }],
      },
    ],
  })
}

describe('getSchedules', () => {
  it('returns empty array when storage is empty', () => {
    expect(getSchedules(createLocalStorageMock())).toEqual([])
  })

  it('returns empty array on malformed JSON', () => {
    const storage = createLocalStorageMock()
    storage.setItem('schedules', 'bad-json')
    expect(getSchedules(storage)).toEqual([])
  })
})

describe('saveSchedules / getSchedules round-trip', () => {
  it('persists and retrieves schedules correctly', () => {
    const storage = createLocalStorageMock()
    const schedules = [makeSchedule(), makeSchedule({ id: 's2', name: 'Day Watch' })]
    saveSchedules(schedules, storage)
    expect(getSchedules(storage)).toEqual(schedules)
  })
})

describe('getScheduleById', () => {
  it('finds a schedule by id', () => {
    const storage = createLocalStorageMock()
    saveSchedules([makeSchedule({ id: 's1' }), makeSchedule({ id: 's2' })], storage)
    expect(getScheduleById('s1', storage)?.name).toBe('Night Watch')
  })

  it('returns undefined for unknown id', () => {
    expect(getScheduleById('nope', createLocalStorageMock())).toBeUndefined()
  })
})

describe('addSchedule', () => {
  it('appends a schedule to the list', () => {
    const storage = createLocalStorageMock()
    addSchedule(makeSchedule({ id: 's1' }), storage)
    addSchedule(makeSchedule({ id: 's2' }), storage)
    expect(getSchedules(storage)).toHaveLength(2)
  })
})

describe('deleteSchedule', () => {
  it('removes the schedule with the given id', () => {
    const storage = createLocalStorageMock()
    saveSchedules([makeSchedule({ id: 's1' }), makeSchedule({ id: 's2' })], storage)
    deleteSchedule('s1', storage)
    expect(getSchedules(storage)).toHaveLength(1)
    expect(getScheduleById('s1', storage)).toBeUndefined()
  })

  it("takes the list's hours out of the statistics", () => {
    const storage = createLocalStorageMock()
    addSchedule(makeGuardedSchedule(), storage)
    recordScheduleShifts(makeGuardedSchedule(), storage)
    deleteSchedule('s1', storage)
    expect(getStatistics(storage)).toEqual({ participants: {} })
  })

  it('is a no-op for unknown id', () => {
    const storage = createLocalStorageMock()
    saveSchedules([makeSchedule()], storage)
    deleteSchedule('ghost', storage)
    expect(getSchedules(storage)).toHaveLength(1)
  })
})

describe('updateScheduleName', () => {
  it('renames the target schedule', () => {
    const storage = createLocalStorageMock()
    saveSchedules([makeSchedule({ id: 's1', name: 'Old Name' })], storage)
    updateScheduleName('s1', 'New Name', storage)
    expect(getScheduleById('s1', storage)?.name).toBe('New Name')
  })

  it('renames the list in the statistics history too', () => {
    const storage = createLocalStorageMock()
    addSchedule(makeGuardedSchedule(), storage)
    recordScheduleShifts(makeGuardedSchedule(), storage)
    updateScheduleName('s1', 'New Name', storage)
    expect(getStatistics(storage).participants['Alice'].history[0].scheduleName).toBe('New Name')
  })

  it('leaves other schedules untouched', () => {
    const storage = createLocalStorageMock()
    saveSchedules([makeSchedule({ id: 's1' }), makeSchedule({ id: 's2', name: 'Other' })], storage)
    updateScheduleName('s1', 'Changed', storage)
    expect(getScheduleById('s2', storage)?.name).toBe('Other')
  })

  it('is a no-op for unknown id', () => {
    const storage = createLocalStorageMock()
    saveSchedules([makeSchedule({ id: 's1', name: 'Night Watch' })], storage)
    updateScheduleName('ghost', 'X', storage)
    expect(getScheduleById('s1', storage)?.name).toBe('Night Watch')
  })
})

describe('updateScheduleStations', () => {
  it('saves the new guards, drops a hand-edited text and moves the statistics with them', () => {
    const storage = createLocalStorageMock()
    const before = { ...makeGuardedSchedule(), customWhatsAppText: 'edited' }
    addSchedule(before, storage)
    recordScheduleShifts(before, storage)
    const stations = before.stations.map((st) => ({
      ...st,
      participants: st.participants.map((p) => ({ ...p, name: 'Bob' })),
    }))
    updateScheduleStations('s1', { stations }, storage)
    const saved = getScheduleById('s1', storage)
    expect(saved?.stations[0].participants[0].name).toBe('Bob')
    expect(saved && 'customWhatsAppText' in saved).toBe(false)
    const { participants } = getStatistics(storage)
    expect(participants['Bob'].history).toHaveLength(1)
    expect(participants['Alice']?.history ?? []).toHaveLength(0)
  })

  it('puts back an earlier version with its hand-edited text, counting each shift once', () => {
    const storage = createLocalStorageMock()
    const before = { ...makeGuardedSchedule(), customWhatsAppText: 'edited' }
    addSchedule(before, storage)
    recordScheduleShifts(before, storage)
    const statistics = getStatistics(storage)
    updateScheduleStations('s1', { stations: [] }, storage)
    updateScheduleStations('s1', before, storage)
    expect(getScheduleById('s1', storage)).toEqual(before)
    expect(getStatistics(storage)).toEqual(statistics)
  })

  it('is a no-op for an unknown id', () => {
    const storage = createLocalStorageMock()
    updateScheduleStations('ghost', { stations: [] }, storage)
    expect(getSchedules(storage)).toEqual([])
  })
})
