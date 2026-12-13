import type { Statistics, ShiftRecord } from '../../../shared/types'
import { backupParticipantStats } from '../../../services/backup'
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

export function recordShift(
  participantName: string,
  record: ShiftRecord,
  storage: Storage = window.localStorage,
): void {
  const stats = getStatistics(storage)
  if (!stats.participants[participantName]) {
    stats.participants[participantName] = { totalShifts: 0, totalMinutes: 0, history: [] }
  }
  const p = stats.participants[participantName]
  p.totalShifts += 1
  p.totalMinutes += record.durationMinutes
  p.history.push(record)
  saveStatistics(stats, storage)
  void backupParticipantStats(participantName, p)
}
