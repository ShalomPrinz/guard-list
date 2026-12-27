import type { RoundLimit, TimeConfig, TimeInputMode, WizardStation } from '../../../shared/types'
import {
  applyRounding,
  distributeParticipants,
  minutesToTime,
  parseTimeToMinutes,
} from './scheduling'

export interface GuardPlan {
  /** How many guard at each station. */
  counts: number[]
  /** How many the limit asks for at each station, more than `counts` when too few are at base. */
  wanted: number[]
  /** False while there is no limit, or it isn't filled in yet: everyone at base guards. */
  limited: boolean
}

function absoluteMinutes({ startDate, startTime }: Pick<WizardStation, 'startDate' | 'startTime'>) {
  return Date.parse(`${startDate}T00:00Z`) / 60_000 + parseTimeToMinutes(startTime)
}

/** Minutes from each station's start to the first `stopTime` after the round's first start. */
function minutesUntilStop(
  stations: ReadonlyArray<Pick<WizardStation, 'startDate' | 'startTime'>>,
  stopTime: string,
): number[] {
  const starts = stations.map(absoluteMinutes)
  const first = Math.min(...starts)
  const untilStop = (parseTimeToMinutes(stopTime) - (first % 1440) + 1440) % 1440 || 1440
  return starts.map((start) => first + untilStop - start)
}

/** Deals `total` guards one per station in turn, passing over stations that have all they want. */
function dealUpTo(total: number, wanted: number[]): number[] {
  const counts = wanted.map(() => 0)
  let left = Math.min(
    total,
    wanted.reduce((a, b) => a + b, 0),
  )
  for (let si = 0; left > 0; si = (si + 1) % wanted.length) {
    if (counts[si] === wanted[si]) continue
    counts[si]++
    left--
  }
  return counts
}

/** How many of the `baseCount` at base who can guard do so at each station, under the round's limit. */
export function planGuards(
  stations: ReadonlyArray<Pick<WizardStation, 'startDate' | 'startTime'>>,
  timeConfig: Pick<TimeConfig, 'fixedDurationMinutes' | 'roundingAlgorithm' | 'limit'>,
  baseCount: number,
): GuardPlan {
  const { fixedDurationMinutes, roundingAlgorithm, limit } = timeConfig
  let wanted: number[] | null = null

  if (limit?.by === 'count' && limit.warriorCount) {
    wanted = distributeParticipants(limit.warriorCount, stations.length)
  } else if (limit?.by === 'hour' && limit.stopTime && (fixedDurationMinutes ?? 0) > 0) {
    const shift = applyRounding(fixedDurationMinutes!, roundingAlgorithm)
    // The last shift is a whole one, so a post is never empty before the hour
    const needed = minutesUntilStop(stations, limit.stopTime).map((minutes) =>
      Math.max(0, Math.ceil(minutes / shift)),
    )
    if (needed.every(Number.isFinite)) wanted = needed
  }

  if (!wanted) {
    const everyone = distributeParticipants(baseCount, stations.length)
    return { counts: everyone, wanted: everyone, limited: false }
  }
  return { counts: dealUpTo(baseCount, wanted), wanted, limited: true }
}

/** What is wrong with the limit as typed, in words for the user, or null. */
export function roundLimitError(
  limit: RoundLimit | undefined,
  stations: ReadonlyArray<WizardStation>,
  plan: GuardPlan,
): string | null {
  if (!limit) return null
  if (limit.by === 'hour') {
    if (!limit.stopTime) return 'יש להזין עד איזו שעה שומרים'
    const late = stations[plan.wanted.indexOf(0)]
    return plan.limited && late
      ? `${late.config.name} מתחילה ב-${late.startTime}. יש לבחור שעה מאוחרת יותר`
      : null
  }
  if (!limit.warriorCount) return 'יש להזין כמה לוחמים שומרים'
  if (!Number.isInteger(limit.warriorCount) || limit.warriorCount < 0)
    return 'מספר הלוחמים חייב להיות מספר שלם וחיובי'
  return plan.wanted.includes(0) ? 'יש לבחור לפחות לוחם אחד לכל עמדה' : null
}

/** When the last station finishes, or null while the times aren't all there. */
function lastEnd(stations: ReadonlyArray<WizardStation>, counts: number[], minutes: number[]) {
  const end = Math.max(...stations.map((s, i) => absoluteMinutes(s) + counts[i] * minutes[i]))
  return Number.isFinite(end) && minutes.some((m) => m > 0) ? minutesToTime(end) : null
}

/** One line on who guards under the limit, or on what it will work out once filled in. */
export function describeLimit(
  limit: RoundLimit,
  plan: GuardPlan,
  baseCount: number,
  timeMode: TimeInputMode,
  stations: ReadonlyArray<WizardStation>,
  minutes: number[], // each station's shift
): { text: string; short: boolean } {
  if (!plan.limited) {
    if (limit.by === 'hour') return { text: 'נחשב כמה לוחמים צריך', short: false }
    return {
      text: timeMode === 'end-time' ? 'נחשב כמה זמן כל לוחם שומר' : 'נחשב מתי השמירה נגמרת',
      short: false,
    }
  }
  const sum = (counts: number[]) => counts.reduce((a, b) => a + b, 0)
  if (sum(plan.wanted) > baseCount) {
    const only = `יש רק ${baseCount} לשמירה`
    return {
      text:
        limit.by === 'hour'
          ? `${only}, אז השמירה נגמרת לפני ${limit.stopTime}`
          : `${only}, אז כולם שומרים`,
      short: true,
    }
  }
  const guards = sum(plan.counts)
  if (guards === baseCount) return { text: 'כולם שומרים', short: false }

  // The value worked out from the one typed
  let result = `שומרים ${guards} מתוך ${baseCount}`
  if (limit.by === 'count') {
    const end = lastEnd(stations, plan.counts, minutes)
    if (timeMode === 'fixed-duration' && end) result = `שומרים עד ${end}`
    if (timeMode === 'end-time' && minutes[0] > 0 && minutes.every((m) => m === minutes[0]))
      result = `כל לוחם שומר ${minutes[0]} דקות`
  }
  return { text: `${result}. השאר ראשונים בתור לסבב הבא`, short: false }
}
