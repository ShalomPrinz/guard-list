import {
  backupCitation,
  backupGroup,
  backupParticipantStats,
  backupSchedule,
  backupStationConfig,
  backupTheme,
  isNoBackupSet,
  readMissingCitationBackups,
  readMissingGroupBackups,
  readMissingParticipantStatsBackups,
  readMissingScheduleBackups,
  readMissingStationConfigBackups,
  readThemeBackup,
} from './backup'
import { readDeviceRegistration, registerDevice } from './device'
import { getUsername, getOrCreateDeviceId } from './userStorage'
import { getGroups, upsertGroup } from '../features/groups/storage/groups'
import { getStationsConfig, saveStationsConfig } from '../features/schedule/storage/stationsConfig'
import { getSchedules, upsertSchedule } from '../features/schedule/storage/schedules'
import { getCitations, upsertCitation } from '../features/citations/storage/citations'
import {
  finishStatisticsReset,
  getStatistics,
  isStatisticsResetPending,
  saveStatistics,
} from '../features/statistics/storage/statistics'
import { getTheme, saveTheme } from './theme'
import {
  getLocalGroup,
  setLocalGroup,
  mergeMemberCitations,
} from '../features/citations/storage/citationShare'
import { getCloudGroupId, getSharingGroupMembers, readGroupMemberCitations } from './sharing'

/**
 * Backfills all six KV namespaces into localStorage on app startup.
 * Only writes data that does not already exist locally — never overwrites.
 * Safe to call multiple times (idempotent). Catches all errors silently.
 * Returns immediately if no username is set or if already synced.
 * Resolves false when some part got no answer; then 'synced' stays unset so the next run tries again.
 */
export async function syncFromCloud(): Promise<boolean> {
  if (getUsername() === null) return true
  // Check opt-out: fast path via localStorage, durable path via KV
  if (localStorage.getItem('noBackup')) return true
  const noBackup = await isNoBackupSet()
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
    for (const group of missing) upsertGroup(group)
  } catch {
    ok = false
  }

  // Station configs
  try {
    const localConfigs = getStationsConfig()
    const newConfigs = await readMissingStationConfigBackups(new Set(localConfigs.map((c) => c.id)))
    if (newConfigs.length > 0) {
      saveStationsConfig([...localConfigs, ...newConfigs])
    }
  } catch {
    ok = false
  }

  // Schedules
  try {
    const missing = await readMissingScheduleBackups(new Set(getSchedules().map((s) => s.id)))
    for (const schedule of missing) upsertSchedule(schedule)
  } catch {
    ok = false
  }

  // Citations
  try {
    const missing = await readMissingCitationBackups(new Set(getCitations().map((c) => c.id)))
    for (const citation of missing) upsertCitation(citation)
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

  // Citation sharing: restore group membership from KV if localStorage is stale
  // This handles the case where localStorage was wiped but the user is still in a group in KV.
  // Without this, kvGroupJoin returns 400 "Already in a group" when accepting a new invitation.
  try {
    if (getLocalGroup() === null) {
      const groupId = await getCloudGroupId()
      if (groupId) {
        const members = await getSharingGroupMembers(groupId)
        if (members !== null && members.length > 0) {
          setLocalGroup({ groupId, members, joinedAt: Date.now() })
        }
      }
    }
  } catch {
    ok = false
  }

  // Citation sharing: sync all group member citations
  try {
    const group = getLocalGroup()
    if (group !== null) {
      const currentUser = getUsername()
      const otherMembers = group.members.filter((m) => m !== currentUser)
      for (const member of otherMembers) {
        try {
          const result = await readGroupMemberCitations(member)
          if (result !== null) mergeMemberCitations(result)
          // null means member may have left — skip silently, Sharing Center handles refresh
        } catch {
          ok = false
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
 * Uploads all existing localStorage data to KV under the current username.
 * Called at registration when the device already has local data, and from the cloud menu.
 * With `only`, uploads just those items (the ids an earlier call returned), as they are now.
 * Resolves the ids of the items whose upload failed; [] when all went through.
 */
export async function pushLocalToCloud(only?: readonly string[]): Promise<string[]> {
  if (getUsername() === null) return []

  const uploads: [id: string, run: () => Promise<boolean>][] = []
  for (const g of getGroups()) uploads.push([`group:${g.id}`, () => backupGroup(g)])
  for (const c of getStationsConfig()) {
    uploads.push([`stationConfig:${c.id}`, () => backupStationConfig(c)])
  }
  for (const s of getSchedules()) uploads.push([`schedule:${s.id}`, () => backupSchedule(s)])
  for (const c of getCitations()) uploads.push([`citation:${c.id}`, () => backupCitation(c)])
  for (const [name, stats] of Object.entries(getStatistics().participants)) {
    uploads.push([`statistics:${name}`, () => backupParticipantStats(name, stats)])
  }
  const theme = getTheme()
  if (theme) uploads.push(['theme', () => backupTheme(theme)])

  const wanted = only ? new Set(only) : null
  const failed: string[] = []
  // One at a time, and no retry: a failure past the server's rate limit is reported, not resent.
  for (const [id, run] of uploads) {
    if (wanted && !wanted.has(id)) continue
    if (!(await run())) failed.push(id)
  }
  return failed
}
