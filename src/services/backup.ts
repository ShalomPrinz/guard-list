import type {
  AppErrorReport,
  Citation,
  Group,
  ParticipantStats,
  Schedule,
  StationConfig,
} from '../shared/types'
import { isJoinedGroup } from '../features/shared-group/storage/shares'
import { forgetQueue, inTurn, queueBackup, queuedKeys } from './backupQueue'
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
} from './cloudStorage'

/** The backup's keys, and what changes them. Key names live here; callers never see them. */

// A write is queued under its key (backupQueue.ts) and sent by backupSync.ts as the item is by then, so
// a deletion is queued the same way as an edit. Call these once the change is saved on the phone.

// A group that came by a link is never backed up, its lists included: a username alone would open it.
// The others' phones do keep it, so nothing of it is queued.

export const groupKey = (id: string) => `groups:${id}`
export const scheduleKey = (groupId: string, id: string) => `schedules:${groupId}:${id}`
export const stationConfigKey = (id: string) => `stationConfigs:${id}`
export const citationKey = (id: string) => `citations:${id}`
export const statisticsKey = (name: string) => `statistics:${name}`
export const THEME_KEY = 'prefs:global'
const GUEST_CITATIONS = 'guestCitations:'

export function backupGroup(id: string, storage?: Storage): void {
  if (!isJoinedGroup(id, storage)) queueBackup(groupKey(id), storage)
}

export function backupSchedule(groupId: string, id: string, storage?: Storage): void {
  if (!isJoinedGroup(groupId, storage)) queueBackup(scheduleKey(groupId, id), storage)
}

export function backupStationConfig(id: string, storage?: Storage): void {
  queueBackup(stationConfigKey(id), storage)
}

export function backupCitation(id: string, storage?: Storage): void {
  queueBackup(citationKey(id), storage)
}

export function backupParticipantStats(name: string, storage?: Storage): void {
  queueBackup(statisticsKey(name), storage)
}

export function backupTheme(storage?: Storage): void {
  queueBackup(THEME_KEY, storage)
}

/** A guest's submission that was accepted or rejected goes from the server; the phone holds none. */
export function removeGuestCitation(id: string): void {
  queueBackup(GUEST_CITATIONS + id)
}

/** The submissions answered on this phone that the server may still list. */
export function answeredGuestCitations(): Set<string> {
  const keys = queuedKeys().filter((key) => key.startsWith(GUEST_CITATIONS))
  return new Set(keys.map((key) => key.slice(GUEST_CITATIONS.length)))
}

/** Unlike the other writes it throws when the server gives no answer, so a reset can be finished later. */
export function removeAllParticipantStatsBackups(): Promise<void> {
  return inTurn(() => kvDelAll(statisticsKey('')))
}

/** Sent at once and never queued: the app that would send it later has crashed. */
export function backupErrorReport(report: AppErrorReport): Promise<unknown> {
  return kvSet(`errors:${Date.now()}`, report)
}

// Restore reads: each returns the backups whose id is not in the local set, batch-read in one kvMGet,
// and throws KvUnreachableError when the server gives no answer. One that was deleted here and is still
// to be deleted there is not missing.

async function readMissingBackups<T>(
  prefix: string,
  localIds: Set<string>,
  idOf: (key: string) => string = (key) => key.slice(prefix.length),
): Promise<{ id: string; value: T }[]> {
  // Before the read, as the deletion may be sent and leave the queue during it
  const queued = new Set(queuedKeys())
  const keys = (await kvList(prefix)).filter((key) => !localIds.has(idOf(key)) && !queued.has(key))
  if (keys.length === 0) return []
  const values = await kvMGet<T>(keys)
  return keys.flatMap((key, i) => {
    const value = values[i]
    return value ? [{ id: idOf(key), value }] : []
  })
}

const valuesOf = <T>(entries: { value: T }[]): T[] => entries.map((e) => e.value)

export async function readMissingGroupBackups(localIds: Set<string>): Promise<Group[]> {
  return valuesOf(await readMissingBackups<Group>(groupKey(''), localIds))
}

export async function readMissingStationConfigBackups(
  localIds: Set<string>,
): Promise<StationConfig[]> {
  return valuesOf(await readMissingBackups<StationConfig>(stationConfigKey(''), localIds))
}

export async function readMissingScheduleBackups(localIds: Set<string>): Promise<Schedule[]> {
  // Keys are schedules:{groupId}:{id}, so the id is the last segment.
  const idOf = (key: string) => key.slice(key.lastIndexOf(':') + 1)
  return valuesOf(await readMissingBackups<Schedule>('schedules:', localIds, idOf))
}

export async function readMissingCitationBackups(localIds: Set<string>): Promise<Citation[]> {
  return valuesOf(await readMissingBackups<Citation>(citationKey(''), localIds))
}

/** Per-participant stats missing locally, keyed by participant name. */
export function readMissingParticipantStatsBackups(
  localNames: Set<string>,
): Promise<{ id: string; value: ParticipantStats }[]> {
  return readMissingBackups<ParticipantStats>(statisticsKey(''), localNames)
}

export async function readThemeBackup(): Promise<'dark' | 'light' | null> {
  const prefs = await kvGet<{ theme: 'dark' | 'light' }>(THEME_KEY)
  return prefs?.theme ?? null
}

/** The keys the cloud already holds. */
export async function listBackedUpKeys(): Promise<Set<string>> {
  return new Set(await kvList(''))
}

/** Whether the durable noBackup flag is set in the cloud; throws KvUnreachableError with no answer. */
export function isNoBackupSet(): Promise<boolean> {
  return kvGetNoBackup()
}

/**
 * Deletes every cloud key of the user, sets the durable noBackup flag and stops the backup here, in one
 * turn, so that no queued write gets in after the deletion. Resolves false when nothing changed.
 */
export function removeAllBackup(): Promise<boolean> {
  return inTurn(async () => {
    if (!(await kvClearUserData())) return false
    forgetQueue()
    localStorage.setItem('noBackup', '1')
    return true
  })
}

/** Removes the durable noBackup flag from the cloud. */
export async function clearNoBackupFlag(): Promise<boolean> {
  return (await kvDel('prefs:noBackup')) === 'done'
}

/** Timestamp until which backup is suspended (checked server-side), or null. */
export function getBackupSuspension(): Promise<number | null> {
  return kvGetBackupSuspension()
}

export function clearBackupSuspension(): Promise<void> {
  return kvClearBackupSuspension()
}
