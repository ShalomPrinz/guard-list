import type { Schedule } from '../../../shared/types'
import { backupSchedule, removeScheduleBackup } from '../../../services/backup'
import {
  recordScheduleShifts,
  removeScheduleShifts,
  renameScheduleShifts,
} from '../../statistics/storage/statistics'
import { notifyStorageChange } from '../../../shared/store/store'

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

export function saveSchedules(schedules: Schedule[], storage: Storage = window.localStorage): void {
  storage.setItem(SCHEDULES_KEY, JSON.stringify(schedules))
  notifyStorageChange()
}

export function getScheduleById(
  id: string,
  storage: Storage = window.localStorage,
): Schedule | undefined {
  return getSchedules(storage).find((s) => s.id === id)
}

export function addSchedule(schedule: Schedule, storage: Storage = window.localStorage): void {
  const schedules = getSchedules(storage)
  schedules.push(schedule)
  saveSchedules(schedules, storage)
  void backupSchedule(schedule)
}

export function deleteSchedule(id: string, storage: Storage = window.localStorage): void {
  const schedule = getScheduleById(id, storage)
  saveSchedules(
    getSchedules(storage).filter((s) => s.id !== id),
    storage,
  )
  if (schedule) void removeScheduleBackup(schedule.groupId, id)
  removeScheduleShifts(id, storage)
}

export function updateScheduleName(
  id: string,
  name: string,
  storage: Storage = window.localStorage,
): void {
  saveSchedules(
    getSchedules(storage).map((s) => (s.id === id ? { ...s, name } : s)),
    storage,
  )
  renameScheduleShifts(id, name, storage)
  const updated = getScheduleById(id, storage)
  if (updated) void backupSchedule(updated)
}

export function updateScheduleCustomText(
  id: string,
  text: string | undefined,
  storage: Storage = window.localStorage,
): void {
  const schedules = getSchedules(storage).map((s) => {
    if (s.id !== id) return s
    const updated = { ...s }
    if (text === undefined) {
      delete updated.customWhatsAppText
    } else {
      updated.customWhatsAppText = text
    }
    return updated
  })
  saveSchedules(schedules, storage)
  const updated = getScheduleById(id, storage)
  if (updated) void backupSchedule(updated)
}

/** Saves a list's new guards; a hand-edited text would keep the old names, so it goes unless given too. */
export function updateScheduleStations(
  id: string,
  { stations, customWhatsAppText }: Pick<Schedule, 'stations' | 'customWhatsAppText'>,
  storage: Storage = window.localStorage,
): void {
  const schedule = getScheduleById(id, storage)
  if (!schedule) return
  const updated: Schedule = { ...schedule, stations, customWhatsAppText }
  if (customWhatsAppText === undefined) delete updated.customWhatsAppText
  upsertSchedule(updated, storage)
  recordScheduleShifts(updated, storage)
}

export function upsertSchedule(schedule: Schedule, storage: Storage = window.localStorage): void {
  const schedules = getSchedules(storage)
  const idx = schedules.findIndex((s) => s.id === schedule.id)
  if (idx >= 0) {
    schedules[idx] = schedule
  } else {
    schedules.push(schedule)
  }
  saveSchedules(schedules, storage)
  void backupSchedule(schedule)
}
