import type { ParticipantStats, Schedule, ShiftRecord, Statistics } from '../../../shared/types'
import { backupParticipantStats, removeParticipantStatsBackup } from '../../../services/backup'
import { notifyStorageChange } from '../../../shared/store/store'

export const STATISTICS_KEY = 'statistics'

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
  storage.removeItem(STATISTICS_KEY)
  notifyStorageChange()
}

/** Makes the statistics hold exactly this list's shifts, replacing what an earlier save of it recorded. */
export function recordScheduleShifts(
  schedule: Schedule,
  storage: Storage = window.localStorage,
): void {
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
  replaceScheduleShifts(schedule.id, (name) => shifts.get(name) ?? [], [...shifts.keys()], storage)
}

export function removeScheduleShifts(
  scheduleId: string,
  storage: Storage = window.localStorage,
): void {
  replaceScheduleShifts(scheduleId, () => [], [], storage)
}

/** Renames the list in the shifts already recorded; adds none, so a reset stays a reset. */
export function renameScheduleShifts(
  scheduleId: string,
  scheduleName: string,
  storage: Storage = window.localStorage,
): void {
  const renamed = (_name: string, old: ShiftRecord[]) => old.map((r) => ({ ...r, scheduleName }))
  replaceScheduleShifts(scheduleId, renamed, [], storage)
}

/** Swaps one list's records per participant; unchanged participants are skipped to spare a KV write each. */
function replaceScheduleShifts(
  scheduleId: string,
  next: (name: string, old: ShiftRecord[]) => ShiftRecord[],
  newNames: string[],
  storage: Storage,
): void {
  const stats = getStatistics(storage)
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
  if (changed.length === 0) return
  saveStatistics(stats, storage)
  for (const name of changed) {
    const p = stats.participants[name]
    void (p ? backupParticipantStats(name, p) : removeParticipantStatsBackup(name))
  }
}

function toParticipantStats(history: ShiftRecord[]): ParticipantStats {
  const totalMinutes = history.reduce((sum, r) => sum + r.durationMinutes, 0)
  return { totalShifts: history.length, totalMinutes, history }
}
