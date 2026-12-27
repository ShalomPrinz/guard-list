import type {
  Schedule,
  ScheduleStation,
  WizardStation,
  WizardParticipant,
} from '../../../shared/types'
import { addDaysToDate, shuffleArray } from './generateSchedule'
import { addMinutesToTime, distributeParticipants } from './scheduling'

// ─── Internal helpers ─────────────────────────────────────────────────────────

function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

/**
 * Convert a YYYY-MM-DD date and HH:MM time to a sortable number.
 * Always use this (not timeToMinutes alone) when participants may span midnight.
 */
export function datetimeToSortKey(date: string, time: string): number {
  const [y, mo, d] = date.split('-').map(Number)
  return (y * 12 * 31 + (mo - 1) * 31 + (d - 1)) * 1440 + timeToMinutes(time)
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface UnifiedSchedule {
  name: string
  quote?: string
  quoteAuthor?: string
  stations: Array<{
    stationName: string
    participants: Array<{ name: string; startTime: string; date: string; durationMinutes: number }>
  }>
}

// ─── Previous round's end ─────────────────────────────────────────────────────

export interface RoundEnd {
  time: string
  date: string
}

/** When a station's last shift ends, or null without shifts; a shift's own date is the day it starts. */
export function stationEnd(station: ScheduleStation): RoundEnd | null {
  const last = station.participants[station.participants.length - 1]
  if (!last) return null
  // The duration, unlike the end time alone, also tells how many midnights a long shift crosses
  const { dateOffset } = addMinutesToTime(last.startTime, last.durationMinutes)
  return { time: last.endTime, date: addDaysToDate(last.date, dateOffset) }
}

/** The stations' earliest and latest ends, or null when no station has a shift. */
export function roundEndRange(
  stations: ScheduleStation[],
): { earliest: RoundEnd; latest: RoundEnd } | null {
  const ends = stations
    .map(stationEnd)
    .filter((end): end is RoundEnd => end !== null)
    .sort((a, b) => datetimeToSortKey(a.date, a.time) - datetimeToSortKey(b.date, b.time))
  return ends.length > 0 ? { earliest: ends[0], latest: ends[ends.length - 1] } : null
}

// ─── Continue round ordering ──────────────────────────────────────────────────

/** The round `parentId` names and those it continues, newest first; stops at a deleted round or a loop. */
export function linkedRounds(
  schedules: ReadonlyArray<Schedule>,
  parentId: string | undefined,
): Schedule[] {
  const rounds: Schedule[] = []
  let next = schedules.find((s) => s.id === parentId)
  while (next && !rounds.includes(next)) {
    rounds.push(next)
    const { parentScheduleId } = next
    next = schedules.find((s) => s.id === parentScheduleId)
  }
  return rounds
}

/** Each warrior's first start and last station in the newest of `rounds` (newest first) they guarded in. */
function lastGuarded(
  rounds: ReadonlyArray<Schedule>,
): Map<string, { start: number; stationConfigId: string }> {
  const last = new Map<string, { start: number; stationConfigId: string }>()
  for (const round of rounds) {
    const inRound = new Map<string, { start: number; stationConfigId: string }>()
    for (const { stationConfigId, participants } of round.stations) {
      for (const p of participants) {
        const start = datetimeToSortKey(p.date, p.startTime)
        const earlier = inRound.get(p.name)?.start ?? start
        inRound.set(p.name, { start: Math.min(start, earlier), stationConfigId })
      }
    }
    for (const [name, shift] of inRound) if (!last.has(name)) last.set(name, shift)
  }
  return last
}

/**
 * Build the ordered queue of warrior names for a continuation round.
 *
 * 1. Warriors who guarded in none of the linked rounds go first (shuffled among themselves).
 * 2. The rest go by their start in the newest round they guarded in, longest ago first;
 *    ties keep that round's station order.
 * 3. Warriors marked 'home' are excluded entirely.
 */
export function buildContinueRoundQueue(
  rounds: ReadonlyArray<Schedule>,
  groupMembers: ReadonlyArray<{ name: string; availability: 'base' | 'home' }>,
): string[] {
  const baseMembers = groupMembers.filter((m) => m.availability === 'base').map((m) => m.name)
  const last = lastGuarded(rounds)

  // The sort is stable, so reopening the round gives ties the same order
  const guarded = [...last]
    .filter(([name]) => baseMembers.includes(name))
    .sort(([, a], [, b]) => a.start - b.start)

  return [
    ...shuffleArray(baseMembers.filter((name) => !last.has(name))),
    ...guarded.map(([name]) => name),
  ]
}

/**
 * Assign warriors from the ordered queue to stations using round-robin until each has its count,
 * then apply a best-effort station rotation pass to reduce same-station repeats.
 */
export function buildContinueRoundStations(
  queue: string[],
  stations: ReadonlyArray<WizardStation>,
  rounds: ReadonlyArray<Schedule>,
  counts: number[] = distributeParticipants(queue.length, stations.length),
): WizardStation[] {
  const stationCount = stations.length
  if (stationCount === 0) return [...stations]

  const last = lastGuarded(rounds)
  const prevStationOf = (name: string) => last.get(name)?.stationConfigId

  // Round-robin assignment
  const assigned: string[][] = Array.from({ length: stationCount }, () => [])
  const waiting = [...queue]
  for (let place = 0; place < Math.max(...counts); place++) {
    assigned.forEach((names, si) => {
      if (place < counts[si] && waiting.length > 0) names.push(waiting.shift()!)
    })
  }

  // Best-effort rotation: swap two warriors between stations if the swap
  // eliminates both of their same-station repeats without creating new ones.
  for (let si = 0; si < stationCount; si++) {
    for (let pi = 0; pi < assigned[si].length; pi++) {
      const name = assigned[si][pi]
      if (prevStationOf(name) !== stations[si].config.id) continue

      let swapped = false
      for (let sj = 0; sj < stationCount && !swapped; sj++) {
        if (sj === si) continue
        for (let pj = 0; pj < assigned[sj].length && !swapped; pj++) {
          const partner = assigned[sj][pj]
          const nameWouldRepeat = prevStationOf(name) === stations[sj].config.id
          const partnerWouldRepeat = prevStationOf(partner) === stations[si].config.id
          if (!nameWouldRepeat && !partnerWouldRepeat) {
            assigned[si][pi] = partner
            assigned[sj][pj] = name
            swapped = true
          }
        }
      }
    }
  }

  return stations.map((ws, si) => ({
    ...ws,
    participants: assigned[si].map((name): WizardParticipant => ({ name })),
  }))
}

// ─── Unite schedules ──────────────────────────────────────────────────────────

/**
 * Merge a parent schedule and its child (continued) schedule into a single
 * unified view.  Uses the parent's name, quote, and quoteAuthor.
 * Per station: combines parent participants + child participants,
 * sorted by start time ascending.  Does NOT persist to localStorage.
 */
export function uniteSchedules(parent: Schedule, child: Schedule): UnifiedSchedule {
  // Preserve station order: parent stations first, then child-only stations
  const stationNames: string[] = []
  const seen = new Set<string>()
  for (const st of parent.stations) {
    if (!seen.has(st.stationName)) {
      stationNames.push(st.stationName)
      seen.add(st.stationName)
    }
  }
  for (const st of child.stations) {
    if (!seen.has(st.stationName)) {
      stationNames.push(st.stationName)
      seen.add(st.stationName)
    }
  }

  const stations = stationNames.map((stationName) => {
    const parentParts = (
      parent.stations.find((s) => s.stationName === stationName)?.participants ?? []
    ).map((p) => ({
      name: p.name,
      startTime: p.startTime,
      date: p.date,
      durationMinutes: p.durationMinutes,
    }))
    const childParts = (
      child.stations.find((s) => s.stationName === stationName)?.participants ?? []
    ).map((p) => ({
      name: p.name,
      startTime: p.startTime,
      date: p.date,
      durationMinutes: p.durationMinutes,
    }))

    const combined = [...parentParts, ...childParts]
    combined.sort(
      (a, b) => datetimeToSortKey(a.date, a.startTime) - datetimeToSortKey(b.date, b.startTime),
    )
    return { stationName, participants: combined }
  })

  return {
    name: parent.name,
    quote: parent.quote,
    quoteAuthor: parent.quoteAuthor,
    stations,
  }
}

/**
 * Format a unified schedule for WhatsApp sharing (same format as regular schedules).
 */
export function formatUnifiedScheduleForWhatsApp(unified: UnifiedSchedule): string {
  const lines: string[] = [`🔒 ${unified.name}`]
  for (const st of unified.stations) {
    lines.push('')
    lines.push(`📍 ${st.stationName}`)
    for (const p of st.participants) {
      lines.push(`${p.startTime} ${p.name}`)
    }
  }
  if (unified.quote) {
    lines.push('')
    lines.push(`"${unified.quote}"${unified.quoteAuthor ? ` (${unified.quoteAuthor})` : ''}`)
  }
  return lines.join('\n')
}
