import { describe, it, expect } from 'vitest'
import {
  buildReviewSchedule,
  buildReviewStations,
  describeShifts,
  dropStationTimes,
  keepSavedShifts,
  resolveCitation,
  timingSessionUpdate,
  timingStartDate,
  toScheduleStations,
  type ReviewStation,
} from './review'
import type { CommanderRank, TimeConfig, WizardSession } from '../../../shared/types'

const timeConfig: TimeConfig = {
  startTime: '20:00',
  endTime: '23:00',
  roundingAlgorithm: 'round-nearest',
  unevenMode: 'equal-endtime',
}

const minutesOf = (st: ReviewStation) => st.items.map((i) => i.durationMinutes)

function session(overrides: Partial<WizardSession> = {}): WizardSession {
  return {
    mode: 'new',
    groupId: 'g1',
    groupName: 'קבוצה',
    scheduleName: 'רשימה',
    date: '2026-03-10',
    timeConfig,
    stations: [
      {
        config: { id: 'a', name: 'שער' } as WizardSession['stations'][number]['config'],
        participants: [{ name: 'דני' }, { name: 'רון' }, { name: 'משה' }],
        startTime: '20:00',
        startDate: '2026-03-10',
      },
      {
        config: { id: 'b', name: 'מגדל' } as WizardSession['stations'][number]['config'],
        participants: [{ name: 'אבי' }],
        startTime: '20:00',
        startDate: '2026-03-10',
      },
    ],
    ...overrides,
  }
}

describe('buildReviewStations', () => {
  it('splits the span per station by participant count', () => {
    const [a, b] = buildReviewStations(session())
    expect(a.items.map((i) => i.durationMinutes)).toEqual([60, 60, 60])
    expect(b.items[0].durationMinutes).toBe(180)
    expect(a.durationMode).toBe('endingHour')
  })

  it('uses a saved constant duration', () => {
    const [a] = buildReviewStations(
      session({
        stationDurationModes: { a: 'constantDuration' },
        stationConstantDurations: { a: 45 },
      }),
    )
    expect(a.items.map((i) => i.endTime)).toEqual(['20:45', '21:30', '22:15'])
    expect(a.constantDurationMinutes).toBe(45)
  })

  it('recalculates a station with its own rounding from its own start', () => {
    const s = session()
    s.stations[0] = { ...s.stations[0], startTime: '20:30', roundingAlgorithm: 'round-up-10' }
    const [a] = buildReviewStations(s)
    expect(a.roundingAlgorithm).toBe('round-up-10')
    expect(a.items[0].durationMinutes).toBe(50)
  })

  it('uses the global duration when no end time or fixed duration is set', () => {
    const [only] = buildReviewStations(
      session({
        stations: [session().stations[1]],
        timeConfig: { ...timeConfig, endTime: undefined },
      }),
    )
    expect(only.items[0].durationMinutes).toBe(0)
  })

  it("splits a station's own end hour between its warriors, however many they are", () => {
    const s = session()
    s.stations[0] = { ...s.stations[0], endTime: '21:30' }
    expect(minutesOf(buildReviewStations(s)[0])).toEqual([30, 30, 30])
    s.stations[0] = { ...s.stations[0], participants: [{ name: 'דני' }, { name: 'רון' }] }
    expect(minutesOf(buildReviewStations(s)[0])).toEqual([45, 45])
  })

  it('rolls the date past midnight', () => {
    const s = session()
    s.stations[0] = { ...s.stations[0], startTime: '23:00', endTime: '02:00' }
    expect(buildReviewStations(s)[0].items.map((i) => [i.startTime, i.date])).toEqual([
      ['23:00', '2026-03-10'],
      ['00:00', '2026-03-11'],
      ['01:00', '2026-03-11'],
    ])
  })
})

describe('describeShifts', () => {
  it('names the last shift when only it differs, and a range otherwise', () => {
    expect(describeShifts([60, 60])).toBe('60 דקות')
    expect(describeShifts([60])).toBe('60 דקות')
    expect(describeShifts([50, 50, 40])).toBe('50 דקות (האחרון 40)')
    expect(describeShifts([60, 30, 60])).toBe('30 עד 60 דקות')
  })
})

describe('keepSavedShifts', () => {
  const saved = (rows: number[][]) =>
    toScheduleStations(buildReviewStations(session())).map((st, i) => ({
      ...st,
      participants: st.participants.map((p, j) => ({ ...p, durationMinutes: rows[i][j] })),
    }))

  it('leaves stations the round times the same way alone', () => {
    const s = session()
    expect(keepSavedShifts(s, saved([[60, 60, 60], [180]])).stations).toEqual(s.stations)
  })

  it('keeps shifts edited one by one while the head count is the same', () => {
    const s = keepSavedShifts(session(), saved([[60, 30, 60], [180]]))
    expect(minutesOf(buildReviewStations(s)[0])).toEqual([60, 30, 60])
    expect(s.stations[1]).not.toHaveProperty('savedShifts')
    s.stations[0].participants.pop()
    expect(minutesOf(buildReviewStations(s)[0])).toEqual([90, 90])
  })

  it('gives a station of equal shifts the same shift for another warrior', () => {
    const s = keepSavedShifts(session(), saved([[45, 45, 45], [180]]))
    s.stations[0].participants.push({ name: 'גיל' })
    expect(minutesOf(buildReviewStations(s)[0])).toEqual([45, 45, 45, 45])
  })
})

describe('dropStationTimes', () => {
  const [own] = session().stations
  const stations = [{ ...own, endTime: '21:30', savedShifts: [60, 30, 60] }]
  const fixed: TimeConfig = { ...timeConfig, endTime: undefined, fixedDurationMinutes: 60 }

  it('keeps everything while the times are the same', () => {
    expect(dropStationTimes(stations, timeConfig, { ...timeConfig }, false)).toBe(stations)
  })

  it("replaces a station's own times once the round's change", () => {
    for (const change of [{ endTime: '22:00' }, { roundingAlgorithm: 'round-up-5' as const }]) {
      const next = dropStationTimes(stations, timeConfig, { ...timeConfig, ...change }, false)
      expect(next).toEqual([own])
    }
  })

  it('keeps fixed shifts, but not an end hour, when only the start moves', () => {
    expect(dropStationTimes(stations, fixed, fixed, true)).toEqual([
      { ...own, savedShifts: [60, 30, 60] },
    ])
    expect(dropStationTimes(stations, timeConfig, timeConfig, true)).toEqual([own])
  })
})

describe('timingStartDate', () => {
  const st = { startTime: '01:00', startDate: '2026-03-11' }
  const round = { date: '2026-03-10', startTime: '22:00' }

  it('keeps the date while the hour is unchanged', () => {
    expect(timingStartDate(st, '01:00', { ...round, startTime: '00:00' })).toBe('2026-03-11')
  })

  it("follows the round's start once the hour changes", () => {
    expect(timingStartDate(st, '00:30', round)).toBe('2026-03-11')
    expect(timingStartDate(st, '23:00', round)).toBe('2026-03-10')
  })
})

describe('timingSessionUpdate', () => {
  it('writes the mode, duration, start time and rounding for one station', () => {
    const s = session({ stationConstantDurations: { a: 30, b: 20 } })
    const update = timingSessionUpdate(s, 'a', {
      startTime: '21:00',
      startDate: '2026-03-11',
      roundingAlgorithm: 'round-up-5',
      durationMode: 'constantDuration',
      constantDurationMinutes: 50,
    })
    expect(update.stationDurationModes).toEqual({ a: 'constantDuration' })
    expect(update.stationConstantDurations).toEqual({ a: 50, b: 20 })
    expect(update.stations[0]).toMatchObject({
      startTime: '21:00',
      startDate: '2026-03-11',
      roundingAlgorithm: 'round-up-5',
    })
    expect(update.stations[1]).toBe(s.stations[1])
  })

  it('sets an end hour, which drops the constant duration and the saved shifts', () => {
    const s = session({ stationConstantDurations: { a: 30 } })
    s.stations[0] = { ...s.stations[0], savedShifts: [60, 30, 60] }
    const update = timingSessionUpdate(s, 'a', { endTime: '21:30', durationMode: 'endingHour' })
    expect(update.stations[0]).toMatchObject({ endTime: '21:30' })
    expect(update.stations[0]).not.toHaveProperty('savedShifts')
    expect(minutesOf(buildReviewStations({ ...s, ...update })[0])).toEqual([30, 30, 30])
  })

  it('ignores a constant duration of no minutes', () => {
    for (const constantDurationMinutes of [0, -5, NaN]) {
      const config = { durationMode: 'constantDuration' as const, constantDurationMinutes }
      const update = timingSessionUpdate(session(), 'a', config)
      expect(update.stationDurationModes).toEqual({ a: 'endingHour' })
      expect(update.stationConstantDurations).toEqual({})
    }
  })

  it('defaults the mode and clears a constant duration', () => {
    const s = session({ stationConstantDurations: { a: 30 } })
    const update = timingSessionUpdate(s, 'a', {})
    expect(update.stationDurationModes).toEqual({ a: 'endingHour' })
    expect(update.stationConstantDurations).toEqual({})
    expect(update.stations[0]).toEqual(s.stations[0])
  })
})

describe('a list with an exact end', () => {
  const names = Array.from({ length: 6 }, (_, i) => `לוחם ${i}`)
  const exactConfig: TimeConfig = {
    startTime: '20:00',
    endTime: '00:00',
    roundingAlgorithm: 'round-up-10',
    unevenMode: 'equal-duration',
    limit: { by: 'hour' },
  }
  const [wizardStation] = session().stations
  const build = (config: TimeConfig, extra: Partial<WizardSession> = {}, count = 5) =>
    buildReviewStations(
      session({
        timeConfig: config,
        stations: [
          { ...wizardStation, participants: names.slice(0, count).map((name) => ({ name })) },
        ],
        ...extra,
      }),
    )
  const fixedConfig: TimeConfig = {
    ...exactConfig,
    endTime: undefined,
    fixedDurationMinutes: 60,
    limit: { by: 'hour', stopTime: '23:20' },
  }

  it('gives the shorter last shift to whoever is last', () => {
    const [st] = build(exactConfig)
    expect(minutesOf(st)).toEqual([50, 50, 50, 50, 40])
    expect(st.items[4].endTime).toBe('00:00')
  })

  it('leaves a station with a constant duration alone', () => {
    const own = {
      stationDurationModes: { a: 'constantDuration' as const },
      stationConstantDurations: { a: 45 },
    }
    expect(minutesOf(build(exactConfig, own)[0])).toEqual([45, 45, 45, 45, 45])
  })

  it('still ends at the hour with one more guard, while fixed shifts go on past it whole', () => {
    expect(minutesOf(build(exactConfig, {}, 6)[0])).toEqual([40, 40, 40, 40, 40, 40])
    expect(minutesOf(build(fixedConfig, {}, 4)[0])).toEqual([60, 60, 60, 20])
    expect(minutesOf(build(fixedConfig, {}, 5)[0])).toEqual([60, 60, 60, 60, 60])
  })

  it('ends exactly at an hour set for one station, whoever is moved', () => {
    const own = { ...wizardStation, endTime: '23:10' }
    for (const count of [3, 4]) {
      const participants = names.slice(0, count).map((name) => ({ name }))
      const [st] = build(exactConfig, { stations: [{ ...own, participants }] })
      expect(st.items[count - 1].endTime).toBe('23:10')
    }
  })
})

describe('session and schedule mapping', () => {
  it('resolves the quote by citation mode', () => {
    const c = { id: 'c1', text: 'טקסט', author: '', usedInListIds: [] }
    expect(resolveCitation('random', c, 'x', 'y')).toEqual({
      quote: 'טקסט',
      quoteAuthor: undefined,
      citationId: 'c1',
    })
    expect(resolveCitation('collection', null, 'x', 'y')).toEqual({})
    expect(resolveCitation('manual', c, ' ציטוט ', '  ')).toEqual({
      quote: 'ציטוט',
      quoteAuthor: undefined,
    })
  })

  it('builds the schedule from the review', () => {
    const scheduleStations = toScheduleStations(buildReviewStations(session()))
    expect(scheduleStations[0]).toMatchObject({ stationConfigId: 'a', stationType: 'time-based' })
    expect(scheduleStations[0].participants[1]).toMatchObject({ name: 'רון', durationMinutes: 60 })
    const schedule = buildReviewSchedule({
      id: 's1',
      name: 'רשימה',
      createdAt: '2026-03-10T00:00:00.000Z',
      session: session({ parentScheduleId: 'p1' }),
      stations: scheduleStations,
      quote: 'q',
    })
    expect(schedule).toMatchObject({
      id: 's1',
      groupId: 'g1',
      date: '2026-03-10',
      parentScheduleId: 'p1',
      unevenDistributionMode: 'equal-endtime',
      quote: 'q',
      quoteAuthor: undefined,
    })
    expect(schedule).not.toHaveProperty('roundLimit')
    expect(schedule).not.toHaveProperty('timeConfig')
    expect(schedule).not.toHaveProperty('commandersOut')
    expect(schedule).not.toHaveProperty('commanderGuards')
  })

  it('saves the round limit with the schedule, and the times of an exact end', () => {
    const limit = { by: 'hour' } as const
    const limited = session()
    limited.timeConfig = { ...limited.timeConfig, limit }
    const args = { id: 's1', name: 'רשימה', createdAt: '', stations: [] }
    expect(buildReviewSchedule({ ...args, session: limited })).toMatchObject({
      roundLimit: limit,
      timeConfig: limited.timeConfig,
    })
  })
  it('saves which commanders were left out, none included', () => {
    const out = session()
    const args = { id: 's1', name: 'רשימה', createdAt: '', stations: [] }
    for (const commandersOut of [[], ['sergeant']] as CommanderRank[][]) {
      out.timeConfig = { ...out.timeConfig, commandersOut }
      expect(buildReviewSchedule({ ...args, session: out }).commandersOut).toEqual(commandersOut)
    }
    const commanderGuards = { m1: false }
    out.timeConfig = { ...out.timeConfig, commanderGuards }
    expect(buildReviewSchedule({ ...args, session: out })).toMatchObject({ commanderGuards })
  })
})
