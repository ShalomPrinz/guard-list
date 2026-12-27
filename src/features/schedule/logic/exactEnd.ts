import type { RoundingAlgorithm, TimeConfig, WizardStation } from '../../../shared/types'
import { applyRounding, parseTimeToMinutes } from './scheduling'

type StationStart = Pick<WizardStation, 'startDate' | 'startTime' | 'roundingAlgorithm'>

const STEP: Record<RoundingAlgorithm, number> = {
  'round-up-10': 10,
  'round-up-5': 5,
  'round-nearest': 1,
}

/** The hour the list must end at, or undefined when it goes on until everyone has guarded. */
export function exactEndTime(
  timeConfig: Pick<TimeConfig, 'endTime' | 'fixedDurationMinutes' | 'limit'>,
): string | undefined {
  const { endTime, fixedDurationMinutes, limit } = timeConfig
  if (!limit) return undefined
  // With an end time, a number of warriors splits it between them, so it is exact too
  if (fixedDurationMinutes === undefined) return endTime
  return (limit.by === 'hour' && fixedDurationMinutes > 0 && limit.stopTime) || undefined
}

export function absoluteMinutes({ startDate, startTime }: StationStart): number {
  return Date.parse(`${startDate}T00:00Z`) / 60_000 + parseTimeToMinutes(startTime)
}

/** Minutes from each station's start to the first `endTime` after the round's first start; null while a start is missing. */
export function minutesUntil(
  stations: ReadonlyArray<StationStart>,
  endTime: string,
): number[] | null {
  const starts = stations.map(absoluteMinutes)
  const first = Math.min(...starts)
  const length = (parseTimeToMinutes(endTime) - (first % 1440) + 1440) % 1440 || 1440
  const minutes = starts.map((start) => first + length - start)
  return minutes.every(Number.isFinite) ? minutes : null
}

/** Whether the last shift is close enough to the others: at least a third of one, at most a third over. */
function isFairLast(last: number, shift: number): boolean {
  return last >= shift / 3 && last <= (shift * 4) / 3
}

/** The shift, in whole steps, whose last one comes out closest to it, or null when none is fair. */
function steppedShift(count: number, minutes: number, step: number): number | null {
  const even = minutes / count / step
  const lastOf = (shift: number) => minutes - (count - 1) * shift
  const [best] = [Math.ceil(even) * step, Math.floor(even) * step]
    .filter((shift) => shift > 0 && isFairLast(lastOf(shift), shift))
    .sort((a, b) => Math.abs(lastOf(a) - a) - Math.abs(lastOf(b) - b))
  return best ?? null
}

/** Splits exactly `minutes` between `count` guards: equal rounded shifts, and the last takes what is left. */
export function splitExactly(
  count: number,
  minutes: number,
  algorithm: RoundingAlgorithm,
): number[] {
  if (count === 0) return []
  // A count set by hand may not fit the chosen rounding, so finer ones follow
  const shift =
    steppedShift(count, minutes, STEP[algorithm]) ??
    steppedShift(count, minutes, 5) ??
    steppedShift(count, minutes, 1) ??
    Math.floor(minutes / count)
  return [...Array<number>(count - 1).fill(shift), minutes - (count - 1) * shift]
}

/** The most guards, up to `count`, who fill `minutes` with shifts in the chosen rounding. */
export function fittingCount(count: number, minutes: number, algorithm: RoundingAlgorithm): number {
  let fitting = count
  while (fitting > 1 && steppedShift(fitting, minutes, STEP[algorithm]) === null) fitting--
  return fitting
}

/** How many shifts of a fixed length fill `minutes`; under a third of a shift goes to the last one instead. */
export function shiftsNeeded(minutes: number, shift: number): number {
  if (minutes <= 0) return 0
  return Math.max(1, Math.floor(minutes / shift) + (minutes % shift >= shift / 3 ? 1 : 0))
}

function fixedShifts(count: number, minutes: number, shift: number): number[] {
  const shifts = Array<number>(count).fill(shift)
  const last = minutes - (count - 1) * shift
  // With too few guards, or more than needed, every shift stays whole
  if (isFairLast(last, shift) || (count === 1 && last < shift)) shifts[count - 1] = last
  return shifts
}

/** Each station's shifts when the list ends at an exact hour; null where it doesn't, or starts too late for it. */
export function exactShifts(
  stations: ReadonlyArray<StationStart>,
  timeConfig: TimeConfig,
  counts: number[],
): (number[] | null)[] {
  const endTime = exactEndTime(timeConfig)
  const minutes = endTime ? minutesUntil(stations, endTime) : null
  const { fixedDurationMinutes } = timeConfig
  return stations.map((station, i) => {
    if (!minutes || minutes[i] <= 0 || counts[i] === 0) return null
    const algorithm = station.roundingAlgorithm ?? timeConfig.roundingAlgorithm
    return fixedDurationMinutes
      ? fixedShifts(counts[i], minutes[i], applyRounding(fixedDurationMinutes, algorithm))
      : splitExactly(counts[i], minutes[i], algorithm)
  })
}
