import {
  backupCitation,
  backupGroup,
  backupParticipantStats,
  backupSchedule,
  backupStationConfig,
  backupTheme,
  isNoBackupSet,
  listBackedUpIds,
  readMissingCitationBackups,
  readMissingGroupBackups,
  readMissingParticipantStatsBackups,
  readMissingScheduleBackups,
  readMissingStationConfigBackups,
  readThemeBackup,
} from './backup'
import { readDeviceRegistration, registerDevice } from './device'
import { getUsername, getOrCreateDeviceId } from './userStorage'
import { getGroups, saveGroups } from '../features/groups/storage/groups'
import { getStationsConfig, storeStationsConfig } from '../features/schedule/storage/stationsConfig'
import { getSchedules, saveSchedules } from '../features/schedule/storage/schedules'
import { getCitations, saveCitations } from '../features/citations/storage/citations'
import {
  finishStatisticsReset,
  getBackedUpStats,
  getStatistics,
  isStatisticsResetPending,
  saveStatistics,
} from '../features/statistics/storage/statistics'
import { getTheme, saveTheme } from './theme'
import { getLocalGroup, setLocalGroup } from '../features/citations/storage/citationShare'
import { getCollection } from '../features/citations/storage/collection'
import { isMine } from '../features/citations/logic/collection'
import { getCloudGroupId, getSharingGroupMembers } from './sharing'

/** The items on the device now, which may have grown since the read, and the restored ones they lack. */
function addMissing<T extends { id: string }>(local: T[], restored: T[]): T[] {
  const ids = new Set(local.map((item) => item.id))
  return [...local, ...restored.filter((item) => !ids.has(item.id))]
}

/**
 * Backfills all six KV namespaces into localStorage on app startup.
 * Only writes data that does not already exist locally — never overwrites. It writes to the device
 * alone: sending each item back up would pass the server's rate limit and cut the restore short.
 * Safe to call multiple times (idempotent). Catches all errors silently.
 * Returns immediately if no username is set or if already synced.
 * Resolves false when some part got no answer; then 'synced' stays unset so the next run tries again.
 */
export async function syncFromCloud(): Promise<boolean> {
  if (getUsername() === null) return true
  // Check opt-out: fast path via localStorage, durable path via KV
  if (localStorage.getItem('noBackup')) return true
  let noBackup
  try {
    noBackup = await isNoBackupSet()
  } catch {
    return false // no connection, so there is nothing to ask for
  }
  if (noBackup) {
    localStorage.setItem('noBackup', '1')
    return true
  }
  // Heal: ensure this device has a registered device key in KV.
  // Older registrations with Hebrew/Unicode usernames may have silently failed because
  // RAW_KEY_RE used to allow ASCII only. Guarded by its own flag so it runs once
  // independently of the 'synced' flag — existing users with synced='1' are also healed.
  // REMOVAL Note: Should be removed after some time, once most users have been healed
  if (!localStorage.getItem('deviceKeyHealed')) {
    try {
      const username = getUsername()!
      const existing = await readDeviceRegistration(username)
      if (existing === null) {
        await registerDevice(username, getOrCreateDeviceId())
      }
      localStorage.setItem('deviceKeyHealed', '1')
    } catch {
      /* silent — device registration is best-effort */
    }
  }

  await finishStatisticsReset()

  if (localStorage.getItem('synced')) return true
  let ok = true

  // Groups
  try {
    const missing = await readMissingGroupBackups(new Set(getGroups().map((g) => g.id)))
    if (missing.length > 0) saveGroups(addMissing(getGroups(), missing))
  } catch {
    ok = false
  }

  // Station configs
  try {
    const missing = await readMissingStationConfigBackups(
      new Set(getStationsConfig().map((c) => c.id)),
    )
    if (missing.length > 0) storeStationsConfig(addMissing(getStationsConfig(), missing))
  } catch {
    ok = false
  }

  // Schedules
  try {
    const missing = await readMissingScheduleBackups(new Set(getSchedules().map((s) => s.id)))
    if (missing.length > 0) saveSchedules(addMissing(getSchedules(), missing))
  } catch {
    ok = false
  }

  // Citations
  try {
    const missing = await readMissingCitationBackups(new Set(getCitations().map((c) => c.id)))
    // Backups of before the shared collection also hold others' citations; those come from it.
    const mine = missing.filter((c) => isMine(c, getUsername()))
    if (mine.length > 0) saveCitations(addMissing(getCitations(), mine))
  } catch {
    ok = false
  }

  // Statistics (per-participant); after an unfinished reset the cloud still holds the old numbers
  try {
    if (!isStatisticsResetPending()) {
      const stats = getStatistics()
      const missing = await readMissingParticipantStatsBackups(
        new Set(Object.keys(stats.participants)),
      )
      for (const { id: name, value } of missing) stats.participants[name] = value
      if (missing.length > 0) saveStatistics(stats)
    }
  } catch {
    ok = false
  }

  // Prefs (theme)
  try {
    if (getTheme() === null) {
      const theme = await readThemeBackup()
      if (theme) saveTheme(theme)
    }
  } catch {
    ok = false
  }

  // Citation sharing: a phone that lost its data finds its old group again, which then moves to its
  // shared collection. The collection itself is not in the backup.
  try {
    const isSharing = () => getLocalGroup() !== null || getCollection() !== null
    if (!isSharing()) {
      const groupId = await getCloudGroupId()
      if (groupId) {
        const members = await getSharingGroupMembers(groupId)
        if (members !== null && members.length > 0 && !isSharing()) {
          setLocalGroup({ groupId, members, joinedAt: Date.now() })
        }
      }
    }
  } catch {
    ok = false
  }

  if (ok) localStorage.setItem('synced', '1')
  return ok
}

/**
 * What a login does with the data: brings the cloud backup down, then uploads the local items it
 * lacks. An item in both keeps its cloud copy, which may be the fuller one. Never throws; what got
 * no answer is left to the startup sync.
 */
export async function restoreAtLogin(): Promise<void> {
  // Left from another login on this device, it would skip the restore.
  localStorage.removeItem('synced')
  await syncFromCloud()
  try {
    const inCloud = await listBackedUpIds()
    await uploadLocal((id) => !inCloud.has(id))
  } catch {
    /* no answer: uploading blind could overwrite the backup */
  }
}

/**
 * Uploads all existing localStorage data to KV under the current username, from the cloud menu.
 * With `only`, uploads just those items (the ids an earlier call returned), as they are now.
 * Resolves the ids of the items whose upload failed; [] when all went through. With no connection
 * that is all of them, at once.
 */
export async function pushLocalToCloud(only?: readonly string[]): Promise<string[]> {
  if (getUsername() === null) return []
  const wanted = only ? new Set(only) : null
  const isWanted = (id: string) => wanted === null || wanted.has(id)
  try {
    await isNoBackupSet()
  } catch {
    return localUploads()
      .map(([id]) => id)
      .filter(isWanted)
  }
  return uploadLocal(isWanted)
}

/** Everything on the device that the backup holds, by id, and how to send it. */
function localUploads(): [id: string, run: () => Promise<boolean>][] {
  const uploads: [id: string, run: () => Promise<boolean>][] = []
  for (const g of getGroups()) uploads.push([`group:${g.id}`, () => backupGroup(g)])
  for (const c of getStationsConfig()) {
    uploads.push([`stationConfig:${c.id}`, () => backupStationConfig(c)])
  }
  for (const s of getSchedules()) uploads.push([`schedule:${s.id}`, () => backupSchedule(s)])
  for (const c of getCitations()) uploads.push([`citation:${c.id}`, () => backupCitation(c)])
  for (const [name, stats] of getBackedUpStats()) {
    uploads.push([`statistics:${name}`, () => backupParticipantStats(name, stats)])
  }
  const theme = getTheme()
  if (theme) uploads.push(['theme', () => backupTheme(theme)])
  return uploads
}

async function uploadLocal(isWanted: (id: string) => boolean): Promise<string[]> {
  const failed: string[] = []
  // One at a time, and no retry: a failure past the server's rate limit is reported, not resent.
  for (const [id, run] of localUploads()) {
    if (!isWanted(id)) continue
    if (!(await run())) failed.push(id)
  }
  return failed
}
