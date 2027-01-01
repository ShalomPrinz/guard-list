import type { Schedule } from '../../../shared/types'
import { backupSchedule } from '../../../services/backup'
import {
  recordScheduleShifts,
  removeScheduleShifts,
  renameScheduleShifts,
} from '../../statistics/storage/statistics'
import { markListDeleted, markListSaved } from '../../shared-group/storage/shares'
import { getSchedules, saveSchedules } from './savedSchedules'

export { SCHEDULES_KEY, getSchedules, parseSchedules, saveSchedules } from './savedSchedules'

export function getScheduleById(
  id: string,
  storage: Storage = window.localStorage,
): Schedule | undefined {
  return getSchedules(storage).find((s) => s.id === id)
}

export function addSchedule(schedule: Schedule, storage: Storage = window.localStorage): void {
  markListSaved(schedule, storage)
  saveSchedules([...getSchedules(storage), schedule], storage)
  backupSchedule(schedule.groupId, schedule.id, storage)
}

export function deleteSchedule(id: string, storage: Storage = window.localStorage): void {
  const schedule = getScheduleById(id, storage)
  if (schedule) markListDeleted(schedule, storage)
  // Before the list goes, as whether its hours are backed up depends on its group
  removeScheduleShifts(id, storage)
  saveSchedules(
    getSchedules(storage).filter((s) => s.id !== id),
    storage,
  )
  if (schedule) backupSchedule(schedule.groupId, id, storage)
}

export function updateScheduleName(
  id: string,
  name: string,
  storage: Storage = window.localStorage,
): void {
  const schedule = getScheduleById(id, storage)
  if (!schedule) return
  upsertSchedule({ ...schedule, name }, storage)
  renameScheduleShifts(id, name, storage)
}

export function updateScheduleCustomText(
  id: string,
  text: string | undefined,
  storage: Storage = window.localStorage,
): void {
  const schedule = getScheduleById(id, storage)
  if (!schedule) return
  const updated = { ...schedule, customWhatsAppText: text }
  if (text === undefined) delete updated.customWhatsAppText
  upsertSchedule(updated, storage)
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
  markListSaved(schedule, storage)
  saveSchedules(schedules, storage)
  backupSchedule(schedule.groupId, schedule.id, storage)
}
