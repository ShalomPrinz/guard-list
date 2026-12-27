import { describe, it, expect } from 'vitest'
import { describeLimit, planGuards, roundLimitError } from './roundLimit'
import { exactShifts } from './exactEnd'
import type { RoundLimit, TimeConfig, WizardStation } from '../../../shared/types'

function station(startTime: string, startDate = '2026-01-15', name = 'ש.ג'): WizardStation {
  return {
    config: { id: name, name, type: 'time-based' },
    participants: [],
    startTime,
    startDate,
  }
}

const base = {
  startTime: '23:00',
  roundingAlgorithm: 'round-up-10',
  unevenMode: 'equal-duration',
} as const

const fixed = (limit?: RoundLimit, fixedDurationMinutes: number | undefined = 30): TimeConfig => ({
  ...base,
  timeInputMode: 'fixed-duration',
  fixedDurationMinutes,
  limit,
})
const byEnd = (limit?: RoundLimit, endTime: string | undefined = '03:00'): TimeConfig => ({
  ...base,
  timeInputMode: 'end-time',
  endTime,
  limit,
})
const until = (stopTime: string): RoundLimit => ({ by: 'hour', stopTime })
const exact: RoundLimit = { by: 'hour' }
const only = (warriorCount: number): RoundLimit => ({ by: 'count', warriorCount })

describe('planGuards', () => {
  it('has everyone guard without a limit, or while it is not filled in', () => {
    const two = [station('20:00'), station('20:00')]
    const everyone = { counts: [4, 3], wanted: [4, 3], limited: false }
    for (const config of [
      fixed(),
      fixed({ by: 'hour' }),
      fixed({ by: 'count' }),
      fixed(until('03:00'), -5),
      byEnd(),
      { ...byEnd(exact), endTime: undefined },
    ])
      expect(planGuards(two, config, 7)).toEqual(everyone)
    const undated = [station('20:00', ''), station('20:00', '')]
    expect(planGuards(undated, fixed(until('03:00')), 7)).toEqual(everyone)
  })

  it.each([
    ['across midnight', '23:00', '03:00', 30, 8],
    ['within one day', '20:00', '22:00', 30, 4],
    ['with a short last shift when it does not divide evenly', '23:00', '03:10', 30, 9],
    ['without one too short to stand on its own', '23:00', '03:05', 30, 8],
    ['with the rounded shift', '23:00', '03:00', 45, 5],
    ['at the start hour, a full day later', '20:00', '20:00', 60, 24],
  ])('takes the warriors one station needs until the hour, %s', (_case, start, stop, shift, n) => {
    expect(planGuards([station(start)], fixed(until(stop), shift), 40).counts).toEqual([n])
  })

  it('counts each station from its own start, on either side of midnight', () => {
    const stations = [
      station('01:30', '2026-02-01'),
      station('23:00', '2026-01-31'),
      station('02:00', '2026-02-01'),
    ]
    expect(planGuards(stations, fixed(until('03:00')), 40).counts).toEqual([3, 8, 2])
  })

  it('shares out too few warriors evenly, never past what a station needs', () => {
    const stations = [station('02:00', '2026-01-16'), station('23:00')]
    expect(planGuards(stations, fixed(until('03:00')), 7)).toEqual({
      counts: [2, 5],
      wanted: [2, 8],
      limited: true,
    })
  })

  it('leaves out whoever does not fit before an exact end time', () => {
    const plan = (n: number) => planGuards([station('23:00')], byEnd(exact), n)
    expect(plan(7)).toEqual({ counts: [6], wanted: [6], limited: true })
    expect(plan(5)).toEqual({ counts: [5], wanted: [5], limited: false })
    const two = [station('23:00'), station('23:00')]
    expect(planGuards(two, byEnd(exact), 13).counts).toEqual([6, 6])
  })

  it('sends more guards to the station that is open longer', () => {
    const stations = [station('01:00', '2026-01-16'), station('23:00')]
    expect(planGuards(stations, byEnd(exact), 9).counts).toEqual([3, 6])
    expect(planGuards(stations, byEnd(only(6)), 9).counts).toEqual([2, 4])
  })

  it('splits a number of warriors like everyone is split, up to those at base', () => {
    const two = [station('23:00'), station('23:00')]
    for (const config of [fixed, byEnd]) {
      expect(planGuards(two, config(only(5)), 20).counts).toEqual([3, 2])
      expect(planGuards(two, config(only(50)), 7)).toEqual({
        counts: [4, 3],
        wanted: [25, 25],
        limited: true,
      })
    }
  })
})

describe('roundLimitError', () => {
  const one = [station('23:00')]
  const late = [station('22:00'), station('04:00', '2026-01-16', 'סיור')]

  it('passes no limit and a workable one', () => {
    for (const config of [
      fixed(),
      fixed(until('03:00')),
      fixed(only(8)),
      byEnd(exact),
      byEnd(only(8)),
    ])
      expect(roundLimitError(config, one)).toBeNull()
  })

  it('asks for the missing value, and for a whole number', () => {
    expect(roundLimitError(fixed({ by: 'hour' }), one)).toBe('יש להזין שעת סיום')
    expect(roundLimitError(fixed({ by: 'count' }), one)).toBe('יש להזין כמה לוחמים שומרים')
    for (const n of [-3, 2.5])
      expect(roundLimitError(fixed(only(n)), one)).toBe('מספר הלוחמים חייב להיות מספר שלם וחיובי')
  })

  it('refuses a limit that leaves a station with nobody', () => {
    const later = 'סיור מתחילה ב-04:00. יש לבחור שעה מאוחרת יותר'
    expect(roundLimitError(fixed(until('03:00')), late)).toBe(later)
    expect(roundLimitError(byEnd(exact), late)).toBe(later)
    expect(roundLimitError(fixed(only(1)), late)).toBe('יש לבחור לפחות לוחם אחד לכל עמדה')
  })
})

describe('describeLimit', () => {
  const describeFor = (config: TimeConfig, atBase: number, stations = [station('23:00')]) => {
    const plan = planGuards(stations, config, atBase)
    const exactly = exactShifts(stations, config, plan.counts)
    const shifts = plan.counts.map(
      (n, i) => exactly[i] ?? Array<number>(n).fill(config.fixedDurationMinutes ?? 0),
    )
    return describeLimit(config, plan, atBase, stations, shifts)
  }
  const rest = '. השאר ראשונים בתור לסבב הבא'
  const noEnd = (limit: RoundLimit): TimeConfig => ({ ...byEnd(limit), endTime: undefined })

  it('says what will be worked out until the limit is filled in', () => {
    expect(describeFor(fixed({ by: 'hour' }), 20).text).toBe('נחשב כמה לוחמים צריך')
    expect(describeFor(fixed({ by: 'count' }), 20).text).toBe('נחשב מתי השמירה נגמרת')
    expect(describeFor(byEnd({ by: 'count' }), 20).text).toBe('נחשב כמה זמן כל לוחם שומר')
    expect(describeFor(noEnd(exact), 20).text).toBe('הרשימה תסתיים בדיוק בשעת הסיום')
  })

  it('says what a number of warriors comes to: the last end, or the shift', () => {
    const two = [station('23:00'), station('01:00', '2026-01-16')]
    expect(describeFor(fixed(only(8)), 20).text).toBe(`שומרים עד 03:00${rest}`)
    expect(describeFor(fixed(only(5)), 20, two).text).toBe(`שומרים עד 02:00${rest}`)
    expect(describeFor(byEnd(only(8)), 20).text).toBe(`כל לוחם שומר 30 דקות${rest}`)
    expect(describeFor(byEnd(only(5)), 20).text).toBe(`שומרים 5 מתוך 20${rest}`)
    expect(describeFor(noEnd(only(8)), 20).text).toBe(`שומרים 8 מתוך 20${rest}`)
    expect(describeFor(fixed(only(8), 0), 20).text).toBe(`שומרים 8 מתוך 20${rest}`)
  })

  it('says how many guard, or that there are too few', () => {
    expect(describeFor(fixed(until('03:00')), 20)).toEqual({
      text: `שומרים 8 מתוך 20${rest}`,
      short: false,
    })
    expect(describeFor(byEnd(exact), 7).text).toBe(`שומרים 6 מתוך 7${rest}`)
    expect(describeFor(byEnd(exact), 5).text).toBe('כולם שומרים')
    expect(describeFor(byEnd(only(20)), 20).text).toBe('כולם שומרים')
    expect(describeFor(fixed(until('03:00')), 5)).toEqual({
      text: 'יש רק 5 לשמירה, אז השמירה נגמרת לפני 03:00',
      short: true,
    })
    expect(describeFor(fixed(only(30)), 5).text).toBe('יש רק 5 לשמירה, אז כולם שומרים')
  })
})
