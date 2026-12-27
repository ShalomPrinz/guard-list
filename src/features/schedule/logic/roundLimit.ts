import type { TimeConfig, WizardStation } from '../../../shared/types'
import { absoluteMinutes, exactEndTime, fittingCount, minutesUntil, shiftsNeeded } from './exactEnd'
import { applyRounding, distributeParticipants, minutesToTime } from './scheduling'

export interface GuardPlan {
  /** How many guard at each station. */
  counts: number[]
  /** How many the round asks for at each station, more than `counts` when too few are at base. */
  wanted: number[]
  /** False when nothing leaves anyone out, so everyone at base guards. */
  limited: boolean
}

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0)

/** Deals `total` guards one per station in turn, passing over stations that have all they want. */
function dealUpTo(total: number, wanted: number[]): number[] {
  const counts = wanted.map(() => 0)
  let left = Math.min(total, sum(wanted))
  for (let si = 0; left > 0; si = (si + 1) % wanted.length) {
    if (counts[si] === wanted[si]) continue
    counts[si]++
    left--
  }
  return counts
}

/** Gives each guard in turn to the station with the longest shifts so far, so shifts come out alike. */
function shareByLength(total: number, minutes: number[]): number[] {
  const counts = minutes.map(() => 0)
  const shift = (i: number) => (minutes[i] > 0 ? minutes[i] / counts[i] : 0)
  for (let left = total; left > 0; left--) {
    counts[minutes.reduce((best, _, i) => (shift(i) > shift(best) ? i : best), 0)]++
  }
  return counts
}

/** How many of the `baseCount` at base who can guard do so at each station, by the round's times and limit. */
export function planGuards(
  stations: ReadonlyArray<Pick<WizardStation, 'startDate' | 'startTime'>>,
  timeConfig: Omit<TimeConfig, 'startTime' | 'unevenMode'>,
  baseCount: number,
): GuardPlan {
  const { fixedDurationMinutes, roundingAlgorithm, limit } = timeConfig
  const endTime = exactEndTime(timeConfig)
  const minutes = endTime ? minutesUntil(stations, endTime) : null

  if (minutes && fixedDurationMinutes) {
    const shift = applyRounding(fixedDurationMinutes, roundingAlgorithm)
    const wanted = minutes.map((m) => shiftsNeeded(m, shift))
    return { counts: dealUpTo(baseCount, wanted), wanted, limited: true }
  }

  const share = (total: number) =>
    minutes ? shareByLength(total, minutes) : distributeParticipants(total, stations.length)

  if (limit?.by === 'count' && limit.warriorCount) {
    const wanted = distributeParticipants(limit.warriorCount, stations.length)
    return { counts: share(Math.min(limit.warriorCount, baseCount)), wanted, limited: true }
  }
  const everyone = share(baseCount)
  const counts = minutes
    ? everyone.map((count, i) => fittingCount(count, minutes[i], roundingAlgorithm))
    : everyone
  return { counts, wanted: counts, limited: sum(counts) < baseCount }
}

/** What is wrong with the limit as typed, in words for the user, or null. */
export function roundLimitError(
  timeConfig: TimeConfig,
  stations: ReadonlyArray<WizardStation>,
): string | null {
  const { limit } = timeConfig
  if (!limit) return null
  if (limit.by === 'count') {
    if (!limit.warriorCount) return 'יש להזין כמה לוחמים שומרים'
    if (!Number.isInteger(limit.warriorCount) || limit.warriorCount < 0)
      return 'מספר הלוחמים חייב להיות מספר שלם וחיובי'
    if (limit.warriorCount < stations.length) return 'יש לבחור לפחות לוחם אחד לכל עמדה'
  }
  const endTime = exactEndTime(timeConfig)
  if (!endTime) return limit.by === 'hour' ? 'יש להזין שעת סיום' : null
  const late = stations[minutesUntil(stations, endTime)?.findIndex((m) => m <= 0) ?? -1]
  if (late) return `${late.config.name} מתחילה ב-${late.startTime}. יש לבחור שעה מאוחרת יותר`
  return null
}

/** When the last station finishes, or null while the times aren't all there. */
function lastEnd(stations: ReadonlyArray<WizardStation>, shifts: number[][]): string | null {
  const end = Math.max(...stations.map((s, i) => absoluteMinutes(s) + sum(shifts[i])))
  return Number.isFinite(end) && shifts.flat().some((m) => m > 0) ? minutesToTime(end) : null
}

/** One line on who guards under the limit, or on what it will work out once filled in. */
export function describeLimit(
  timeConfig: TimeConfig,
  plan: GuardPlan,
  baseCount: number,
  stations: ReadonlyArray<WizardStation>,
  shifts: number[][], // each station's, in order
): { text: string; short: boolean } {
  const byHour = timeConfig.limit?.by === 'hour'
  const byEndTime = timeConfig.timeInputMode === 'end-time'
  const endTime = exactEndTime(timeConfig)
  const note = (text: string, short = false) => ({ text, short })

  if (byHour && !endTime)
    return note(byEndTime ? 'הרשימה תסתיים בדיוק בשעת הסיום' : 'נחשב כמה לוחמים צריך')
  if (!byHour && !timeConfig.limit?.warriorCount)
    return note(byEndTime ? 'נחשב כמה זמן כל לוחם שומר' : 'נחשב מתי השמירה נגמרת')

  if (sum(plan.wanted) > baseCount) {
    const only = `יש רק ${baseCount} לשמירה`
    return note(
      byHour ? `${only}, אז השמירה נגמרת לפני ${endTime}` : `${only}, אז כולם שומרים`,
      true,
    )
  }
  const guards = sum(plan.counts)
  if (guards === baseCount) return note('כולם שומרים')

  // The value worked out from the one typed
  let result = `שומרים ${guards} מתוך ${baseCount}`
  if (!byHour) {
    const [first, ...others] = shifts.flat()
    const end = lastEnd(stations, shifts)
    if (!byEndTime && end) result = `שומרים עד ${end}`
    if (byEndTime && first > 0 && others.every((m) => m === first))
      result = `כל לוחם שומר ${first} דקות`
  }
  return note(`${result}. השאר ראשונים בתור לסבב הבא`)
}
