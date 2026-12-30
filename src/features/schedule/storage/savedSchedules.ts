import type { Schedule } from '../../../shared/types'
import { notifyStorageChange } from '../../../shared/store/store'

// The saved lists themselves, apart from schedules.ts, whose edits also reach the statistics, a shared
// group and the backup, and which the modules of those can't import.
export const SCHEDULES_KEY = 'schedules'

export function parseSchedules(raw: string | null): Schedule[] {
  if (!raw) return []
  try {
    return JSON.parse(raw) as Schedule[]
  } catch {
    return []
  }
}

export function getSchedules(storage: Storage = window.localStorage): Schedule[] {
  return parseSchedules(storage.getItem(SCHEDULES_KEY))
}

/** Saves on this phone alone; an edit goes through schedules.ts. */
export function saveSchedules(schedules: Schedule[], storage: Storage = window.localStorage): void {
  storage.setItem(SCHEDULES_KEY, JSON.stringify(schedules))
  notifyStorageChange()
}
