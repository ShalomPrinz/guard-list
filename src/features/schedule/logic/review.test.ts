import { describe, it, expect } from 'vitest'
import {
  recomputeTimes,
  buildReviewStations,
  renameItem,
  changeItemDuration,
  addItem,
  applyTimingConfig,
  timingSessionUpdate,
  timingStartDate,
  moveAcrossStations,
  finalizeDrag,
  toWizardStations,
  durationSettings,
  resolveCitation,
  toScheduleStations,
  buildReviewSchedule,
  type ReviewItem,
  type ReviewStation,
} from './review'
import type { CommanderRank, TimeConfig, WizardSession } from '../../../shared/types'

const timeConfig: TimeConfig = {
  startTime: '20:00',
  endTime: '23:00',
  roundingAlgorithm: 'round-nearest',
  unevenMode: 'equal-endtime',
}

function item(id: string, name: string, durationMinutes = 60): ReviewItem {
  return { id, name, durationMinutes, startTime: '', endTime: '', date: '' }
}

function station(id: string, names: string[], extra: Partial<ReviewStation> = {}): ReviewStation {
  const st: ReviewStation = {
    stationConfigId: id,
    stationName: `עמדה ${id}`,
    items: names.map((n, i) => item(`${id}-${i}`, n)),
    startTime: '20:00',
    startDate: '2026-03-10',
    roundingAlgorithm: 'round-nearest',
    durationMode: 'endingHour',
    ...extra,
  }
  return { ...st, items: recomputeTimes(st.items, st.startTime, st.startDate) }
}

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

describe('recomputeTimes', () => {
  it('chains times and rolls the date past midnight', () => {
    const items = recomputeTimes([item('1', 'א', 90), item('2', 'ב', 60)], '23:00', '2026-03-10')
    expect(items.map((i) => [i.startTime, i.endTime, i.date])).toEqual([
      ['23:00', '00:30', '2026-03-10'],
      ['00:30', '01:30', '2026-03-11'],
    ])
  })
})

describe('buildReviewStations', () => {
  it('splits the span per station by participant count', () => {
    const [a, b] = buildReviewStations(session())
    expect(a.items.map((i) => i.durationMinutes)).toEqual([60, 60, 60])
    expect(a.items[0].id).toBe('a-0')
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
})

describe('item edits', () => {
  const stations = [station('a', ['דני', 'רון']), station('b', ['אבי'])]

  it('renames one item', () => {
    expect(renameItem(stations, 'a-1', 'יוסי')[0].items.map((i) => i.name)).toEqual(['דני', 'יוסי'])
  })

  it('changes one duration and re-chains its station only', () => {
    const next = changeItemDuration(stations, 'a-0', 'a', 30)
    expect(next[0].items.map((i) => i.startTime)).toEqual(['20:00', '20:30'])
    expect(next[1]).toBe(stations[1])
  })

  it('adds with the last duration, or 60 in an empty station', () => {
    const withShort = changeItemDuration(stations, 'a-1', 'a', 20)
    const added = addItem(withShort, 'a', 'חדש', 7, timeConfig)
    expect(added[0].items[2]).toMatchObject({ id: 'a-add-7', name: 'חדש', durationMinutes: 20 })
    const empty = addItem([station('c', [])], 'c', 'ראשון', 1, timeConfig)
    expect(empty[0].items[0]).toMatchObject({ durationMinutes: 60, startTime: '20:00' })
    expect(addItem(stations, 'a', 'x', 1, timeConfig)[1]).toBe(stations[1])
  })
})

describe('applyTimingConfig', () => {
  const stations = [station('a', ['דני', 'רון']), station('b', ['אבי'])]

  it('switches a station to a constant duration and drops an end-time override', () => {
    const next = applyTimingConfig(
      [{ ...stations[0], endTimeOverride: '22:00' }, stations[1]],
      'a',
      { startTime: '21:00', durationMode: 'constantDuration', constantDurationMinutes: 40 },
    )
    expect(next[0].items.map((i) => i.endTime)).toEqual(['21:40', '22:20'])
    expect(next[0]).toMatchObject({ durationMode: 'constantDuration', endTimeOverride: undefined })
    expect(next[1]).toBe(stations[1])
  })

  it('spreads an end time and records it as an override', () => {
    const next = applyTimingConfig(stations, 'a', {
      endTime: '22:00',
      roundingAlgorithm: 'round-up-5',
    })
    expect(next[0].items.map((i) => i.endTime)).toEqual(['21:00', '22:00'])
    expect(next[0]).toMatchObject({ endTimeOverride: '22:00', roundingAlgorithm: 'round-up-5' })
  })

  it('only moves the start when no end time or constant duration is given', () => {
    const next = applyTimingConfig(stations, 'a', { startTime: '19:00' })
    expect(next[0].items.map((i) => i.startTime)).toEqual(['19:00', '20:00'])
  })

  it('moves the items to the start date given with the hour', () => {
    const next = applyTimingConfig(stations, 'a', { startTime: '00:30', startDate: '2026-03-11' })
    expect(next[0]).toMatchObject({ startTime: '00:30', startDate: '2026-03-11' })
    expect(next[0].items.map((i) => i.date)).toEqual(['2026-03-11', '2026-03-11'])
  })

  it('keeps settings on an empty station', () => {
    const next = applyTimingConfig([station('c', [])], 'c', {
      startTime: '18:00',
      durationMode: 'constantDuration',
      constantDurationMinutes: 30,
    })
    expect(next[0]).toMatchObject({ startTime: '18:00', items: [], constantDurationMinutes: 30 })
  })
})

describe('timingStartDate', () => {
  const st = station('a', ['דני'], { startTime: '01:00', startDate: '2026-03-11' })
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

  it('defaults the mode and clears a constant duration', () => {
    const s = session({ stationConstantDurations: { a: 30 } })
    const update = timingSessionUpdate(s, 'a', {})
    expect(update.stationDurationModes).toEqual({ a: 'endingHour' })
    expect(update.stationConstantDurations).toEqual({})
    expect(update.stations[0]).toEqual(s.stations[0])
  })
})

describe('moveAcrossStations', () => {
  const stations = [station('a', ['דני', 'רון']), station('b', ['אבי'])]

  it('inserts before the hovered item of another station', () => {
    const next = moveAcrossStations(stations, 'a-1', 'b-0')
    expect(next[0].items.map((i) => i.name)).toEqual(['דני'])
    expect(next[1].items.map((i) => i.name)).toEqual(['רון', 'אבי'])
  })

  it('appends when hovering the station zone itself', () => {
    const next = moveAcrossStations(stations, 'a-0', 'b')
    expect(next[1].items.map((i) => i.name)).toEqual(['אבי', 'דני'])
  })

  it('ignores same-station, unknown and missing targets', () => {
    expect(moveAcrossStations(stations, 'a-0', 'a-1')).toBe(stations)
    expect(moveAcrossStations(stations, 'zz', 'b')).toBe(stations)
    expect(moveAcrossStations(stations, 'a-0', 'nowhere')).toBe(stations)
  })
})

describe('finalizeDrag', () => {
  it('reorders within a station and recalculates from the session config', () => {
    const stations = [station('a', ['דני', 'רון', 'משה']), station('b', ['אבי'])]
    const next = finalizeDrag(stations, stations, 'a-0', 'a-2', timeConfig)
    expect(next).not.toBeNull()
    const [a, b] = next as ReviewStation[]
    expect(a.items.map((i) => i.name)).toEqual(['רון', 'משה', 'דני'])
    expect(a.items.map((i) => i.durationMinutes)).toEqual([60, 60, 60])
    expect(b.items[0].durationMinutes).toBe(180)
  })

  it('refuses a cross-station move that empties its source', () => {
    const snap = [station('a', ['דני', 'רון']), station('b', ['אבי'])]
    const moved = moveAcrossStations(snap, 'b-0', 'a-0')
    expect(finalizeDrag(moved, snap, 'b-0', 'a-0', timeConfig)).toBe('empty-source')
  })

  it('returns null when the item is gone', () => {
    expect(finalizeDrag([station('a', ['דני'])], null, 'x', 'a-0', timeConfig)).toBeNull()
  })

  it('keeps constant-duration and end-time stations on their own timing', () => {
    const stations = [
      station('a', ['דני', 'רון'], {
        durationMode: 'constantDuration',
        constantDurationMinutes: 25,
      }),
      station('b', ['אבי', 'גיל'], { endTimeOverride: '22:00' }),
    ]
    const [a, b] = finalizeDrag(stations, stations, 'a-0', 'a-0', timeConfig) as ReviewStation[]
    expect(a.items.map((i) => i.durationMinutes)).toEqual([25, 25])
    expect(b.items.map((i) => i.endTime)).toEqual(['21:00', '22:00'])
  })
})

describe('a list with an exact end', () => {
  const minutes = (st: ReviewStation) => st.items.map((i) => i.durationMinutes)
  const names = Array.from({ length: 5 }, (_, i) => `לוחם ${i}`)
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

  it('gives the shorter last shift to whoever is last, also after a reorder', () => {
    const stations = build(exactConfig)
    expect(minutes(stations[0])).toEqual([50, 50, 50, 50, 40])
    const [moved] = finalizeDrag(stations, stations, 'a-4', 'a-0', exactConfig) as ReviewStation[]
    expect(moved.items[0]).toMatchObject({ name: 'לוחם 4', durationMinutes: 50 })
    expect(moved.items[4]).toMatchObject({ durationMinutes: 40, endTime: '00:00' })
  })

  it('leaves a station with a constant duration alone', () => {
    const own = {
      stationDurationModes: { a: 'constantDuration' as const },
      stationConstantDurations: { a: 45 },
    }
    expect(minutes(build(exactConfig, own)[0])).toEqual([45, 45, 45, 45, 45])
  })

  it('still ends at the hour with one more guard, while fixed shifts go on past it whole', () => {
    const [split] = addItem(build(exactConfig), 'a', 'חדש', 1, exactConfig)
    expect(minutes(split)).toEqual([40, 40, 40, 40, 40, 40])
    const fixed = build(fixedConfig, {}, 4)
    expect(minutes(fixed[0])).toEqual([60, 60, 60, 20])
    expect(minutes(addItem(fixed, 'a', 'חדש', 1, fixedConfig)[0])).toEqual([60, 60, 60, 60, 60])
  })

  it('ends exactly at an hour set for one station, and keeps it after a drag', () => {
    const stations = applyTimingConfig(build(exactConfig), 'a', {
      startTime: '20:00',
      endTime: '23:20',
      durationMode: 'endingHour',
    })
    expect(minutes(stations[0])).toEqual([40, 40, 40, 40, 40])
    const [moved] = finalizeDrag(stations, stations, 'a-0', 'a-1', exactConfig) as ReviewStation[]
    expect(moved.items[4].endTime).toBe('23:20')
  })
})

describe('session and schedule mapping', () => {
  const stations = [
    station('a', ['דני', 'רון'], {
      startTime: '21:00',
      startDate: '2026-03-11',
      durationMode: 'constantDuration',
      constantDurationMinutes: 40,
    }),
  ]

  it('writes participants and start times back onto matching session stations', () => {
    const s = session()
    const ws = toWizardStations(s.stations, stations)
    expect(ws[0]).toMatchObject({
      participants: [{ name: 'דני' }, { name: 'רון' }],
      startTime: '21:00',
      startDate: '2026-03-11',
    })
    expect(ws[1]).toBe(s.stations[1])
  })

  it('collects duration settings, skipping stations with no constant duration', () => {
    expect(durationSettings([...stations, station('b', [])])).toEqual({
      stationDurationModes: { a: 'constantDuration', b: 'endingHour' },
      stationConstantDurations: { a: 40 },
    })
  })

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
    const scheduleStations = toScheduleStations(stations)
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
