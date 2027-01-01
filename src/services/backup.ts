import type {
  AppErrorReport,
  Citation,
  Group,
  ParticipantStats,
  Schedule,
  StationConfig,
} from '../shared/types'
import { getShare, isJoinedGroup } from '../features/shared-group/storage/shares'
import {
  kvClearBackupSuspension,
  kvClearUserData,
  kvDel,
  kvDelAll,
  kvGet,
  kvGetBackupSuspension,
  kvGetNoBackup,
  kvList,
  kvMGet,
  kvSet,
  kvSetBackupSuspension,
} from './cloudStorage'

/** Per-entity KV backup writes. Key names live here; callers never see them. */

// A group that came by a link is never backed up, its lists included: a username alone would open it.
// The others' phones do keep it, so skipping it counts as done.

/** A shared group is marked as such, so a copy restored from the backup knows that a link connects it again. */
export function backupGroup(group: Group): Promise<boolean> {
  if (isJoinedGroup(group.id)) return Promise.resolve(true)
  return kvSet('groups:' + group.id, getShare(group.id) ? { ...group, shared: true } : group)
}

export function removeGroupBackup(id: string): Promise<boolean> {
  if (isJoinedGroup(id)) return Promise.resolve(true)
  return kvDel('groups:' + id)
}

export function backupStationConfig(config: StationConfig): Promise<boolean> {
  return kvSet('stationConfigs:' + config.id, config)
}

export function backupSchedule(schedule: Schedule): Promise<boolean> {
  if (isJoinedGroup(schedule.groupId)) return Promise.resolve(true)
  return kvSet('schedules:' + schedule.groupId + ':' + schedule.id, schedule)
}

export function removeScheduleBackup(groupId: string, id: string): Promise<boolean> {
  if (isJoinedGroup(groupId)) return Promise.resolve(true)
  return kvDel('schedules:' + groupId + ':' + id)
}

export function backupCitation(citation: Citation): Promise<boolean> {
  return kvSet('citations:' + citation.id, citation)
}

export function removeCitationBackup(id: string): Promise<boolean> {
  return kvDel('citations:' + id)
}

/** Takes only what getBackedUpStats() gives, which leaves out a joined group's lists. */
export function backupParticipantStats(name: string, stats: ParticipantStats): Promise<boolean> {
  return kvSet('statistics:' + name, stats)
}

export function removeParticipantStatsBackup(name: string): Promise<boolean> {
  return kvDel('statistics:' + name)
}

/** Unlike the other writes it throws when the server gives no answer, so a reset can be finished later. */
export function removeAllParticipantStatsBackups(): Promise<void> {
  return kvDelAll('statistics:')
}

export function backupTheme(theme: 'dark' | 'light'): Promise<boolean> {
  return kvSet('prefs:global', { theme })
}

export function backupErrorReport(report: AppErrorReport): Promise<boolean> {
  return kvSet(`errors:${Date.now()}`, report)
}

// Restore reads: each returns the backups whose id is not in the local set, batch-read in one kvMGet,
// and throws KvUnreachableError when the server gives no answer.

async function readMissingBackups<T>(
  prefix: string,
  localIds: Set<string>,
  idOf: (key: string) => string = (key) => key.slice(prefix.length),
): Promise<{ id: string; value: T }[]> {
  const keys = (await kvList(prefix)).filter((key) => !localIds.has(idOf(key)))
  if (keys.length === 0) return []
  const values = await kvMGet<T>(keys)
  return keys.flatMap((key, i) => {
    const value = values[i]
    return value ? [{ id: idOf(key), value }] : []
  })
}

const valuesOf = <T>(entries: { value: T }[]): T[] => entries.map((e) => e.value)

export async function readMissingGroupBackups(localIds: Set<string>): Promise<Group[]> {
  return valuesOf(await readMissingBackups<Group>('groups:', localIds))
}

export async function readMissingStationConfigBackups(
  localIds: Set<string>,
): Promise<StationConfig[]> {
  return valuesOf(await readMissingBackups<StationConfig>('stationConfigs:', localIds))
}

export async function readMissingScheduleBackups(localIds: Set<string>): Promise<Schedule[]> {
  // Keys are schedules:{groupId}:{id}, so the id is the last segment.
  const idOf = (key: string) => key.slice(key.lastIndexOf(':') + 1)
  return valuesOf(await readMissingBackups<Schedule>('schedules:', localIds, idOf))
}

export async function readMissingCitationBackups(localIds: Set<string>): Promise<Citation[]> {
  return valuesOf(await readMissingBackups<Citation>('citations:', localIds))
}

/** Per-participant stats missing locally, keyed by participant name. */
export function readMissingParticipantStatsBackups(
  localNames: Set<string>,
): Promise<{ id: string; value: ParticipantStats }[]> {
  return readMissingBackups<ParticipantStats>('statistics:', localNames)
}

export async function readThemeBackup(): Promise<'dark' | 'light' | null> {
  const prefs = await kvGet<{ theme: 'dark' | 'light' }>('prefs:global')
  return prefs?.theme ?? null
}

const UPLOAD_KINDS: Record<string, string> = {
  groups: 'group',
  stationConfigs: 'stationConfig',
  schedules: 'schedule',
  citations: 'citation',
  statistics: 'statistics',
}

/** What the cloud already holds, by the ids pushLocalToCloud() gives its items. */
export async function listBackedUpIds(): Promise<Set<string>> {
  const ids = new Set<string>()
  for (const key of await kvList('')) {
    const [namespace, ...rest] = key.split(':')
    const kind = UPLOAD_KINDS[namespace]
    if (key === 'prefs:global') ids.add('theme')
    else if (kind)
      ids.add(`${kind}:${namespace === 'schedules' ? rest[rest.length - 1] : rest.join(':')}`)
  }
  return ids
}

/** Whether the durable noBackup flag is set in the cloud; throws KvUnreachableError with no answer. */
export function isNoBackupSet(): Promise<boolean> {
  return kvGetNoBackup()
}

/** Deletes every cloud key of the user and sets the durable noBackup flag. */
export function removeAllBackup(): Promise<boolean> {
  return kvClearUserData()
}

/** Removes the durable noBackup flag from the cloud. */
export function clearNoBackupFlag(): Promise<boolean> {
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
