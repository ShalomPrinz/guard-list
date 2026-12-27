import { describe, it, expect } from 'vitest'
import { describeLimit, planGuards, roundLimitError } from './roundLimit'
import type { RoundLimit, WizardStation } from '../../../shared/types'

function station(startTime: string, startDate = '2026-01-15', name = 'ש.ג'): WizardStation {
  return {
    config: { id: name, name, type: 'time-based' },
    participants: [],
    startTime,
    startDate,
  }
}

function plan(
  stations: WizardStation[],
  limit: RoundLimit | undefined,
  baseCount: number,
  fixedDurationMinutes: number | undefined = 30,
) {
  const roundingAlgorithm = 'round-up-10' as const
  return planGuards(stations, { fixedDurationMinutes, roundingAlgorithm, limit }, baseCount)
}

const until = (stopTime: string): RoundLimit => ({ by: 'hour', stopTime })
const only = (warriorCount: number): RoundLimit => ({ by: 'count', warriorCount })

describe('planGuards', () => {
  it('has everyone guard without a limit, or while it is not filled in', () => {
    const two = [station('20:00'), station('20:00')]
    const everyone = { counts: [4, 3], wanted: [4, 3], limited: false }
    expect(plan(two, undefined, 7)).toEqual(everyone)
    expect(plan(two, { by: 'hour' }, 7)).toEqual(everyone)
    expect(plan(two, { by: 'count' }, 7)).toEqual(everyone)
    expect(planGuards(two, { roundingAlgorithm: 'round-up-10', limit: until('03:00') }, 7)).toEqual(
      everyone,
    )
    expect(plan(two, until('03:00'), 7, -5)).toEqual(everyone)
    expect(plan([station('20:00', ''), station('20:00', '')], until('03:00'), 7)).toEqual(everyone)
  })

  it.each([
    ['across midnight', '23:00', '03:00', 30, 8],
    ['within one day', '20:00', '22:00', 30, 4],
    ['with a whole last shift when it does not divide evenly', '23:00', '03:10', 30, 9],
    ['with the rounded shift', '23:00', '03:00', 45, 5],
    ['at the start hour, a full day later', '20:00', '20:00', 60, 24],
  ])('takes the warriors one station needs until the hour, %s', (_case, start, stop, shift, n) => {
    expect(plan([station(start)], until(stop), 40, shift).counts).toEqual([n])
  })

  it('counts each station from its own start, on either side of midnight', () => {
    const stations = [
      station('01:30', '2026-02-01'),
      station('22:00', '2026-01-31'),
      station('03:00', '2026-02-01'),
    ]
    expect(plan(stations, until('03:00'), 40).counts).toEqual([3, 10, 0])
  })

  it('shares out too few warriors evenly, never past what a station needs', () => {
    const stations = [station('02:00', '2026-01-16'), station('23:00')]
    expect(plan(stations, until('03:00'), 7)).toEqual({
      counts: [2, 5],
      wanted: [2, 8],
      limited: true,
    })
  })

  it('splits a number of warriors like everyone is split, up to those at base', () => {
    const two = [station('20:00'), station('20:00')]
    expect(plan(two, only(5), 20).counts).toEqual([3, 2])
    expect(plan(two, only(50), 7)).toEqual({ counts: [4, 3], wanted: [25, 25], limited: true })
  })
})

describe('roundLimitError', () => {
  const error = (limit: RoundLimit | undefined, stations: WizardStation[], base = 20) =>
    roundLimitError(limit, stations, plan(stations, limit, base))

  it('passes no limit and a workable one', () => {
    expect(error(undefined, [station('23:00')])).toBeNull()
    expect(error(until('03:00'), [station('23:00')])).toBeNull()
    expect(error(only(8), [station('23:00')])).toBeNull()
  })

  it('asks for the missing value, and for a whole number', () => {
    expect(error({ by: 'hour' }, [station('23:00')])).toBe('יש להזין עד איזו שעה שומרים')
    expect(error({ by: 'count' }, [station('23:00')])).toBe('יש להזין כמה לוחמים שומרים')
    for (const n of [-3, 2.5])
      expect(error(only(n), [station('23:00')])).toBe('מספר הלוחמים חייב להיות מספר שלם וחיובי')
  })

  it('refuses a limit that leaves a station with nobody', () => {
    const late = [station('22:00'), station('04:00', '2026-01-16', 'סיור')]
    expect(error(until('03:00'), late)).toBe('סיור מתחילה ב-04:00. יש לבחור שעה מאוחרת יותר')
    expect(error(only(1), late)).toBe('יש לבחור לפחות לוחם אחד לכל עמדה')
  })

  it('allows fewer warriors at base than stations, as without a limit', () => {
    expect(error(only(3), [station('22:00'), station('22:00'), station('22:00')], 2)).toBeNull()
  })
})

describe('describeLimit', () => {
  const one = [station('23:00')]
  const describeFor = (
    limit: RoundLimit,
    base: number,
    mode: 'end-time' | 'fixed-duration',
    stations = one,
    minutes = stations.map(() => 30),
  ) => describeLimit(limit, plan(stations, limit, base), base, mode, stations, minutes)

  it('says what will be worked out until the limit is filled in', () => {
    expect(describeFor({ by: 'hour' }, 20, 'fixed-duration').text).toBe('נחשב כמה לוחמים צריך')
    expect(describeFor({ by: 'count' }, 20, 'fixed-duration').text).toBe('נחשב מתי השמירה נגמרת')
    expect(describeFor({ by: 'count' }, 20, 'end-time').text).toBe('נחשב כמה זמן כל לוחם שומר')
  })

  it('says what a number of warriors comes to: the last end, or the shift', () => {
    const rest = '. השאר ראשונים בתור לסבב הבא'
    const two = [station('23:00'), station('01:00', '2026-01-16')]
    expect(describeFor(only(8), 20, 'fixed-duration').text).toBe(`שומרים עד 03:00${rest}`)
    expect(describeFor(only(5), 20, 'fixed-duration', two).text).toBe(`שומרים עד 02:00${rest}`)
    expect(describeFor(only(8), 20, 'end-time').text).toBe(`כל לוחם שומר 30 דקות${rest}`)
    for (const minutes of [
      [0, 0],
      [30, 40],
    ])
      expect(describeFor(only(8), 20, 'end-time', two, minutes).text).toBe(
        `שומרים 8 מתוך 20${rest}`,
      )
    expect(describeFor(only(8), 20, 'fixed-duration', one, [0]).text).toBe(
      `שומרים 8 מתוך 20${rest}`,
    )
  })

  it('says how many guard, or that there are too few', () => {
    expect(describeFor(until('03:00'), 20, 'fixed-duration')).toEqual({
      text: 'שומרים 8 מתוך 20. השאר ראשונים בתור לסבב הבא',
      short: false,
    })
    expect(describeFor(only(20), 20, 'end-time').text).toBe('כולם שומרים')
    expect(describeFor(until('03:00'), 5, 'fixed-duration')).toEqual({
      text: 'יש רק 5 לשמירה, אז השמירה נגמרת לפני 03:00',
      short: true,
    })
    expect(describeFor(only(30), 5, 'fixed-duration').text).toBe('יש רק 5 לשמירה, אז כולם שומרים')
  })
})
