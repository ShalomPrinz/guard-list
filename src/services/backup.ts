import type {
  AppErrorReport,
  Citation,
  Group,
  ParticipantStats,
  Schedule,
  StationConfig,
} from '../shared/types'
import {
  kvClearBackupSuspension,
  kvClearUserData,
  kvDel,
  kvGetBackupSuspension,
  kvSet,
  kvSetBackupSuspension,
} from './cloudStorage'

/** Per-entity KV backup writes. Key names live here; callers never see them. */

export function backupGroup(group: Group): Promise<void> {
  return kvSet('groups:' + group.id, group)
}

export function removeGroupBackup(id: string): Promise<void> {
  return kvDel('groups:' + id)
}

export function backupStationConfig(config: StationConfig): Promise<void> {
  return kvSet('stationConfigs:' + config.id, config)
}

export function backupSchedule(schedule: Schedule): Promise<void> {
  return kvSet('schedules:' + schedule.groupId + ':' + schedule.id, schedule)
}

export function removeScheduleBackup(groupId: string, id: string): Promise<void> {
  return kvDel('schedules:' + groupId + ':' + id)
}

export function backupCitation(citation: Citation): Promise<void> {
  return kvSet('citations:' + citation.id, citation)
}

export function removeCitationBackup(id: string): Promise<void> {
  return kvDel('citations:' + id)
}

export function backupParticipantStats(name: string, stats: ParticipantStats): Promise<void> {
  return kvSet('statistics:' + name, stats)
}

export function backupErrorReport(report: AppErrorReport): Promise<void> {
  return kvSet(`errors:${Date.now()}`, report)
}

/** Deletes every cloud key of the user and sets the durable noBackup flag. */
export function removeAllBackup(): Promise<void> {
  return kvClearUserData()
}

/** Removes the durable noBackup flag from the cloud. */
export function clearNoBackupFlag(): Promise<void> {
  return kvDel('prefs:noBackup')
}

/** Timestamp until which backup is suspended (checked server-side), or null. */
export function getBackupSuspension(): Promise<number | null> {
  return kvGetBackupSuspension()
}

export function suspendBackupUntil(until: number): Promise<void> {
  return kvSetBackupSuspension(until)
}

export function clearBackupSuspension(): Promise<void> {
  return kvClearBackupSuspension()
}
