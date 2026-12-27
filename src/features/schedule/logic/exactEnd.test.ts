import { describe, it, expect } from 'vitest'
import {
  exactEndTime,
  exactShifts,
  fittingCount,
  minutesUntil,
  shiftsNeeded,
  splitExactly,
} from './exactEnd'
import type { TimeConfig } from '../../../shared/types'

const up10 = 'round-up-10' as const
const start = (startTime: string, startDate = '2026-01-15') => ({ startTime, startDate })
const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0)

describe('exactEndTime', () => {
  it.each([
    ['no limit', { endTime: '03:00' }, undefined],
    ['an end time', { endTime: '03:00', limit: { by: 'hour' } }, '03:00'],
    [
      'an end time split by a number',
      { endTime: '03:00', limit: { by: 'count', warriorCount: 4 } },
      '03:00',
    ],
    [
      'a fixed duration until an hour',
      { fixedDurationMinutes: 30, limit: { by: 'hour', stopTime: '02:00' } },
      '02:00',
    ],
    [
      'a duration that is no duration',
      { fixedDurationMinutes: -5, limit: { by: 'hour', stopTime: '02:00' } },
      undefined,
    ],
    [
      'a fixed duration and a number',
      { fixedDurationMinutes: 30, limit: { by: 'count', stopTime: '02:00' } },
      undefined,
    ],
  ] as const)('with %s', (_case, timeConfig, expected) => {
    expect(exactEndTime(timeConfig)).toBe(expected)
  })
})

describe('minutesUntil', () => {
  it('counts each station from its own start, on either side of midnight', () => {
    const stations = [start('23:00'), start('01:30', '2026-01-16'), start('04:00', '2026-01-16')]
    expect(minutesUntil(stations, '03:00')).toEqual([240, 90, -60])
    expect(minutesUntil([start('20:00')], '20:00')).toEqual([1440])
    expect(minutesUntil([start('20:00', '')], '03:00')).toBeNull()
  })
})

describe('splitExactly', () => {
  it.each([
    ['evenly', 6, 240, [40, 40, 40, 40, 40, 40]],
    ['with a shorter last shift', 5, 240, [50, 50, 50, 50, 40]],
    ['with a longer last shift when it is the closer one', 4, 205, [50, 50, 50, 55]],
    ['alone', 1, 37, [37]],
    ['in finer steps when ten minutes cannot fit', 7, 240, [35, 35, 35, 35, 35, 35, 30]],
    ['to the minute', 8, 61, [8, 8, 8, 8, 8, 8, 8, 5]],
    ['nobody', 0, 240, []],
  ])('%s', (_case, count, minutes, expected) => {
    expect(splitExactly(count, minutes, up10)).toEqual(expected)
  })

  it('always adds up to the minutes, however many guard', () => {
    for (let minutes = 15; minutes <= 900; minutes += 35)
      for (let count = 1; count <= 40; count++)
        for (const algorithm of [up10, 'round-up-5', 'round-nearest'] as const)
          expect(sum(splitExactly(count, minutes, algorithm))).toBe(minutes)
  })
})

describe('fittingCount', () => {
  it.each([
    [7, 240, 6],
    [11, 240, 8],
    [5, 240, 5],
    [40, 240, 24],
    [1, 7, 1],
    [0, 240, 0],
  ])('of %i guards for %i minutes, %i fit', (count, minutes, expected) => {
    expect(fittingCount(count, minutes, up10)).toBe(expected)
  })

  it('leaves shifts in whole steps, the last at least a third of one', () => {
    for (let minutes = 60; minutes <= 900; minutes += 25)
      for (let count = 2; count <= 40; count++) {
        const shifts = splitExactly(fittingCount(count, minutes, up10), minutes, up10)
        if (shifts.length === 1) continue
        expect(shifts[0] % 10).toBe(0)
        expect(shifts[shifts.length - 1]).toBeGreaterThanOrEqual(shifts[0] / 3)
      }
  })
})

describe('shiftsNeeded', () => {
  it.each([
    [240, 30, 8],
    [250, 30, 9],
    [245, 30, 8],
    [5, 60, 1],
    [0, 30, 0],
    [-60, 30, 0],
  ])('%i minutes by %i take %i', (minutes, shift, expected) => {
    expect(shiftsNeeded(minutes, shift)).toBe(expected)
  })
})

describe('exactShifts', () => {
  const config = (extra: Partial<TimeConfig>): TimeConfig => ({
    startTime: '23:00',
    roundingAlgorithm: up10,
    unevenMode: 'equal-duration',
    ...extra,
  })
  const fixed = (stopTime: string) =>
    config({ fixedDurationMinutes: 30, limit: { by: 'hour', stopTime } })

  it('has no say without an exact end, in an empty station or in one that starts too late', () => {
    expect(exactShifts([start('23:00')], config({ endTime: '03:00' }), [7])).toEqual([null])
    const stations = [start('23:00'), start('23:00'), start('04:00', '2026-01-16')]
    expect(exactShifts(stations, fixed('00:00'), [2, 0, 2])).toEqual([[30, 30], null, null])
  })

  it('cuts or stretches only the last fixed shift to end at the hour', () => {
    const one = [start('23:00')]
    expect(exactShifts(one, fixed('00:10'), [3])).toEqual([[30, 30, 10]])
    expect(exactShifts(one, fixed('00:05'), [2])).toEqual([[30, 35]])
    expect(exactShifts(one, fixed('23:05'), [1])).toEqual([[5]])
  })

  it('keeps fixed shifts whole with too few guards or too many', () => {
    const one = [start('23:00')]
    expect(exactShifts(one, fixed('03:00'), [2])).toEqual([[30, 30]])
    expect(exactShifts(one, fixed('00:10'), [4])).toEqual([[30, 30, 30, 30]])
  })

  it('splits each station by its own start, guards and rounding', () => {
    const stations = [
      start('23:00'),
      { ...start('01:00', '2026-01-16'), roundingAlgorithm: 'round-nearest' as const },
    ]
    const byEnd = config({ endTime: '03:00', limit: { by: 'hour' } })
    expect(exactShifts(stations, byEnd, [6, 7])).toEqual([
      [40, 40, 40, 40, 40, 40],
      [17, 17, 17, 17, 17, 17, 18],
    ])
  })
})
