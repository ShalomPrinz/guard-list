import { afterEach, describe, expect, it, vi } from 'vitest'
import { generateShortListSchedule } from './shortListGeneration'
import type { ShortListWizardSession, StationConfig } from '@/shared/types'

const station = (id: string, name: string): StationConfig => ({ id, name, type: 'time-based' })

function makeSession(extra: Partial<ShortListWizardSession> = {}): ShortListWizardSession {
  return {
    groupId: 'g1',
    stations: [station('st1', 'ש.ג')],
    drawOrder: ['אבי', 'בני', 'גדי', 'דני', 'הדס'],
    numberOfWarriors: 3,
    startHour: 14,
    startMinute: 5,
    minutesPerWarrior: 45,
    ...extra,
  }
}

describe('generateShortListSchedule', () => {
  it('gives the drawn names their hours, in the order drawn', () => {
    const list = generateShortListSchedule(makeSession())
    expect(list).toMatchObject({
      name: 'רשימת שמירה',
      groupId: 'g1',
      createdFromShortList: true,
      unevenDistributionMode: 'equal-duration',
    })
    expect(list.stations).toHaveLength(1)
    expect(list.stations[0]).toMatchObject({ stationConfigId: 'st1', stationName: 'ש.ג' })
    expect(list.stations[0].participants).toMatchObject([
      { name: 'אבי', startTime: '14:05', endTime: '14:50', durationMinutes: 45 },
      { name: 'בני', startTime: '14:50', endTime: '15:35', durationMinutes: 45 },
      { name: 'גדי', startTime: '15:35', endTime: '16:20', durationMinutes: 45 },
    ])
  })

  it('starts every station at the same hour', () => {
    const stations = [station('a', 'ש.ג'), station('b', '')]
    const list = generateShortListSchedule(makeSession({ stations, numberOfWarriors: 2 }))
    expect(list.stations.map((st) => st.stationName)).toEqual(['ש.ג', 'עמדה 2'])
    expect(list.stations.map((st) => st.participants.map((p) => p.name))).toEqual([
      ['אבי', 'גדי'],
      ['בני', 'דני'],
    ])
    expect(list.stations.map((st) => st.participants[0].startTime)).toEqual(['14:05', '14:05'])
  })

  it('names a post left unnamed', () => {
    const list = generateShortListSchedule(makeSession({ stations: [station('a', ' ')] }))
    expect(list.stations[0].stationName).toBe('עמדה')
  })

  it('moves to the next day after midnight', () => {
    const previous = { ...generateShortListSchedule(makeSession()), date: '2026-01-31' }
    const session = makeSession({ startHour: 23, startMinute: 0, minutesPerWarrior: 60 })
    const [{ participants }] = generateShortListSchedule(session, previous).stations
    expect(participants.map((p) => p.date)).toEqual(['2026-01-31', '2026-02-01', '2026-02-01'])
  })

  it('takes over the id, name and date of the list being edited', () => {
    const first = generateShortListSchedule(makeSession())
    const saved = { ...first, name: 'שם חדש', date: '2026-01-02' }
    const again = generateShortListSchedule(makeSession({ minutesPerWarrior: 30 }), saved)
    expect(again).toMatchObject({ id: first.id, name: 'שם חדש', date: '2026-01-02' })
    expect(again.stations[0].participants[0]).toMatchObject({ name: 'אבי', date: '2026-01-02' })
  })

  describe('date', () => {
    afterEach(() => {
      vi.useRealTimers()
      vi.unstubAllEnvs()
    })

    it.each([
      ['before midnight', '2026-01-15T21:59:00Z', '2026-01-15'],
      ['after midnight', '2026-01-15T22:01:00Z', '2026-01-16'],
    ])('is the local day %s', (_when, instant, expected) => {
      vi.stubEnv('TZ', 'Asia/Jerusalem')
      vi.useFakeTimers({ toFake: ['Date'], now: new Date(instant) })
      const result = generateShortListSchedule(makeSession({ startHour: 1 }))
      expect(result.date).toBe(expected)
      expect(result.stations[0].participants[0].date).toBe(expected)
    })
  })
})
