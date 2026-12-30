import type { ParticipantStats, Schedule, ShiftRecord, Statistics } from '../../../shared/types'
import {
  backupParticipantStats,
  removeAllParticipantStatsBackups,
  removeParticipantStatsBackup,
} from '../../../services/backup'
import { notifyStorageChange } from '../../../shared/store/store'
import { joinedListIds, markHoursCounted, markHoursReset } from '../../shared-group/storage/shares'

export const STATISTICS_KEY = 'statistics'
/** Set from a reset until the cloud backup is cleared too. */
const RESET_PENDING_KEY = 'statisticsResetPending'

const EMPTY: Statistics = { participants: {} }

export function parseStatistics(raw: string | null): Statistics {
  if (!raw) return structuredClone(EMPTY)
  try {
    return JSON.parse(raw) as Statistics
  } catch {
    return structuredClone(EMPTY)
  }
}

export function getStatistics(storage: Storage = window.localStorage): Statistics {
  return parseStatistics(storage.getItem(STATISTICS_KEY))
}

export function saveStatistics(stats: Statistics, storage: Storage = window.localStorage): void {
  storage.setItem(STATISTICS_KEY, JSON.stringify(stats))
  notifyStorageChange()
}

export function resetStatistics(storage: Storage = window.localStorage): void {
  markHoursReset(storage)
  storage.removeItem(STATISTICS_KEY)
  storage.setItem(RESET_PENDING_KEY, '1')
  notifyStorageChange()
  void finishStatisticsReset(storage)
}

/** Whether the cloud may still hold the numbers from before a reset. */
export function isStatisticsResetPending(storage: Storage = window.localStorage): boolean {
  return storage.getItem(RESET_PENDING_KEY) !== null
}

/** Clears the backup of a pending reset, then backs up what was recorded since; a failure stays pending. */
export async function finishStatisticsReset(storage: Storage = window.localStorage): Promise<void> {
  if (!isStatisticsResetPending(storage)) return
  try {
    await removeAllParticipantStatsBackups()
  } catch {
    return
  }
  storage.removeItem(RESET_PENDING_KEY)
  for (const [name, p] of getBackedUpStats(storage)) void backupParticipantStats(name, p)
}

/** What the backup holds: everyone's hours, without those of lists that came with a joined group. */
export function getBackedUpStats(
  storage: Storage = window.localStorage,
): [name: string, stats: ParticipantStats][] {
  const participants = Object.entries(getStatistics(storage).participants)
  const joined = joinedListIds(storage)
  if (joined.size === 0) return participants
  return participants.flatMap(([name, p]) => {
    const history = p.history.filter((r) => !joined.has(r.scheduleId))
    return history.length > 0 ? [[name, toParticipantStats(history)]] : []
  })
}

/** Makes the statistics hold exactly this list's shifts, replacing what an earlier save of it recorded. */
export function recordScheduleShifts(
  schedule: Schedule,
  storage: Storage = window.localStorage,
): void {
  markHoursCounted(schedule, storage)
  const shifts = shiftsByName(schedule)
  swapShifts(schedule.id, (name) => shifts.get(name) ?? [], [...shifts.keys()], storage)
}

export function removeScheduleShifts(
  scheduleId: string,
  storage: Storage = window.localStorage,
): void {
  swapShifts(scheduleId, () => [], [], storage)
}

/** Renames the list in the shifts already recorded; adds none, so a reset stays a reset. */
export function renameScheduleShifts(
  scheduleId: string,
  scheduleName: string,
  storage: Storage = window.localStorage,
): void {
  const renamed = (_name: string, old: ShiftRecord[]) => old.map((r) => ({ ...r, scheduleName }))
  swapShifts(scheduleId, renamed, [], storage)
}

/**
 * Takes in lists that came from a shared group: each id's list, or null when its hours don't count or
 * it is gone. Not backed up, as that is a call per person; the lists bring the hours back.
 */
export function storeReceivedShifts(
  lists: Map<string, Schedule | null>,
  storage: Storage = window.localStorage,
): void {
  const stats = getStatistics(storage)
  let isChanged = false
  for (const [id, list] of lists) {
    const shifts = list ? shiftsByName(list) : new Map<string, ShiftRecord[]>()
    const next = (name: string) => shifts.get(name) ?? []
    if (replaceShifts(stats, id, next, [...shifts.keys()]).length > 0) isChanged = true
  }
  if (isChanged) saveStatistics(stats, storage)
}

/** The lists among these that guard someone and have no hours here, as a reset cleared them. */
export function listsWithoutHours(
  lists: Schedule[],
  storage: Storage = window.localStorage,
): Schedule[] {
  const counted = new Set<string>()
  for (const { history } of Object.values(getStatistics(storage).participants)) {
    for (const { scheduleId } of history) counted.add(scheduleId)
  }
  return lists.filter(
    (l) => !counted.has(l.id) && l.stations.some((s) => s.participants.length > 0),
  )
}

function shiftsByName(schedule: Schedule): Map<string, ShiftRecord[]> {
  const shifts = new Map<string, ShiftRecord[]>()
  for (const st of schedule.stations) {
    for (const p of st.participants) {
      const records = shifts.get(p.name) ?? []
      records.push({
        scheduleId: schedule.id,
        scheduleName: schedule.name,
        stationName: st.stationName,
        date: p.date,
        startTime: p.startTime,
        endTime: p.endTime,
        durationMinutes: p.durationMinutes,
      })
      shifts.set(p.name, records)
    }
  }
  return shifts
}

/** Swaps one list's records per participant in `stats`; returns the names whose records changed. */
function replaceShifts(
  stats: Statistics,
  scheduleId: string,
  next: (name: string, old: ShiftRecord[]) => ShiftRecord[],
  newNames: string[],
): string[] {
  const changed: string[] = []
  for (const name of new Set([...Object.keys(stats.participants), ...newNames])) {
    const history = stats.participants[name]?.history ?? []
    const old = history.filter((r) => r.scheduleId === scheduleId)
    const records = next(name, old)
    if (JSON.stringify(old) === JSON.stringify(records)) continue
    changed.push(name)
    const updated = [...history.filter((r) => r.scheduleId !== scheduleId), ...records]
    if (updated.length > 0) stats.participants[name] = toParticipantStats(updated)
    else delete stats.participants[name]
  }
  return changed
}

/** Saves the swap and backs it up; a participant it doesn't change is skipped, to spare a KV write each. */
function swapShifts(
  scheduleId: string,
  next: (name: string, old: ShiftRecord[]) => ShiftRecord[],
  newNames: string[],
  storage: Storage,
): void {
  const stats = getStatistics(storage)
  const changed = replaceShifts(stats, scheduleId, next, newNames)
  if (changed.length === 0) return
  saveStatistics(stats, storage)
  if (joinedListIds(storage).has(scheduleId)) return
  const backedUp = new Map(getBackedUpStats(storage))
  for (const name of changed) {
    const p = backedUp.get(name)
    void (p ? backupParticipantStats(name, p) : removeParticipantStatsBackup(name))
  }
}

function toParticipantStats(history: ShiftRecord[]): ParticipantStats {
  const totalMinutes = history.reduce((sum, r) => sum + r.durationMinutes, 0)
  return { totalShifts: history.length, totalMinutes, history }
}
