import type { Group, StationConfig, Schedule, Citation, ParticipantStats } from '../shared/types'
import {
  kvGet,
  kvList,
  kvMGet,
  kvSet,
  kvCrossReadGroupMember,
  kvGroupGetMembers,
  kvGetNoBackup,
} from './cloudStorage'
import { readDeviceRegistration, registerDevice } from './device'
import { getUsername, getOrCreateDeviceId } from './userStorage'
import { getGroups, upsertGroup } from '../features/groups/storage/groups'
import { getStationsConfig, saveStationsConfig } from '../features/schedule/storage/stationsConfig'
import { getSchedules, upsertSchedule } from '../features/schedule/storage/schedules'
import {
  getCitations,
  upsertCitation,
  deleteCitationSilent,
} from '../features/citations/storage/citations'
import { getStatistics, saveStatistics } from '../features/statistics/storage/statistics'
import { getTheme, saveTheme } from './theme'
import { getLocalGroup, setLocalGroup } from '../features/citations/storage/citationShare'
import { getCloudGroupId } from './sharing'

/**
 * Backfills all six KV namespaces into localStorage on app startup.
 * Only writes data that does not already exist locally — never overwrites.
 * Safe to call multiple times (idempotent). Catches all errors silently.
 * Returns immediately if no username is set or if already synced.
 */
export async function syncFromCloud(): Promise<void> {
  if (getUsername() === null) return
  // Check opt-out: fast path via localStorage, durable path via KV
  if (localStorage.getItem('noBackup')) return
  const noBackup = await kvGetNoBackup()
  if (noBackup) {
    localStorage.setItem('noBackup', '1')
    return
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

  if (localStorage.getItem('synced')) return

  // Groups
  try {
    const keys = await kvList('groups:')
    const localIds = new Set(getGroups().map((g) => g.id))
    const missingKeys = keys.filter((key) => !localIds.has(key.replace('groups:', '')))
    if (missingKeys.length > 0) {
      const values = await kvMGet<Group>(missingKeys)
      for (const group of values) {
        if (group) upsertGroup(group)
      }
    }
  } catch {
    /* silent */
  }

  // Station configs
  try {
    const keys = await kvList('stationConfigs:')
    const localConfigs = getStationsConfig()
    const localIds = new Set(localConfigs.map((c) => c.id))
    const missingKeys = keys.filter((key) => !localIds.has(key.replace('stationConfigs:', '')))
    if (missingKeys.length > 0) {
      const values = await kvMGet<StationConfig>(missingKeys)
      const newConfigs = values.filter((v): v is StationConfig => v !== null)
      if (newConfigs.length > 0) {
        saveStationsConfig([...localConfigs, ...newConfigs])
      }
    }
  } catch {
    /* silent */
  }

  // Schedules
  try {
    const keys = await kvList('schedules:')
    const localIds = new Set(getSchedules().map((s) => s.id))
    const missingKeys = keys.filter((key) => {
      const parts = key.split(':')
      const id = parts[parts.length - 1]
      return !localIds.has(id)
    })
    if (missingKeys.length > 0) {
      const values = await kvMGet<Schedule>(missingKeys)
      for (const schedule of values) {
        if (schedule) upsertSchedule(schedule)
      }
    }
  } catch {
    /* silent */
  }

  // Citations
  try {
    const keys = await kvList('citations:')
    const localIds = new Set(getCitations().map((c) => c.id))
    const missingKeys = keys.filter((key) => !localIds.has(key.replace('citations:', '')))
    if (missingKeys.length > 0) {
      const values = await kvMGet<Citation>(missingKeys)
      for (const citation of values) {
        if (citation) upsertCitation(citation)
      }
    }
  } catch {
    /* silent */
  }

  // Statistics (per-participant)
  try {
    const keys = await kvList('statistics:')
    const stats = getStatistics()
    const missingKeys = keys.filter((key) => !stats.participants[key.replace('statistics:', '')])
    if (missingKeys.length > 0) {
      const values = await kvMGet<ParticipantStats>(missingKeys)
      let changed = false
      for (let i = 0; i < missingKeys.length; i++) {
        const participantStats = values[i]
        if (participantStats) {
          const name = missingKeys[i].replace('statistics:', '')
          stats.participants[name] = participantStats
          changed = true
        }
      }
      if (changed) saveStatistics(stats)
    }
  } catch {
    /* silent */
  }

  // Prefs (theme)
  try {
    if (getTheme() === null) {
      const prefs = await kvGet<{ theme: 'dark' | 'light' }>('prefs:global')
      if (prefs?.theme) saveTheme(prefs.theme)
    }
  } catch {
    /* silent */
  }

  // Citation sharing: restore group membership from KV if localStorage is stale
  // This handles the case where localStorage was wiped but the user is still in a group in KV.
  // Without this, kvGroupJoin returns 400 "Already in a group" when accepting a new invitation.
  try {
    if (getLocalGroup() === null) {
      const groupId = await getCloudGroupId()
      if (groupId) {
        const members = await kvGroupGetMembers(groupId)
        if (members !== null && members.length > 0) {
          setLocalGroup({ groupId, members, joinedAt: Date.now() })
        }
      }
    }
  } catch {
    /* silent */
  }

  // Citation sharing: sync all group member citations
  try {
    const group = getLocalGroup()
    if (group !== null) {
      const currentUser = getUsername()
      const otherMembers = group.members.filter((m) => m !== currentUser)
      for (const member of otherMembers) {
        try {
          const result = await kvCrossReadGroupMember(member)
          if (result !== null) {
            const localIds = new Set(getCitations().map((c) => c.id))
            for (const citation of result.citations) {
              if (!localIds.has(citation.id)) upsertCitation(citation)
            }
            for (const deletedId of result.deleteLog) {
              if (localIds.has(deletedId)) deleteCitationSilent(deletedId)
            }
          }
          // null means member may have left — skip silently, Sharing Center handles refresh
        } catch {
          /* silent */
        }
      }
    }
  } catch {
    /* silent */
  }

  localStorage.setItem('synced', '1')
}

/**
 * Uploads all existing localStorage data to KV under the current username.
 * Called once at registration when the device already has local data.
 * Requires username to be set in localStorage before calling.
 * Catches all errors silently.
 */
export async function pushLocalToCloud(): Promise<void> {
  if (getUsername() === null) return

  // Groups
  for (const group of getGroups()) {
    await kvSet('groups:' + group.id, group)
  }

  // Station configs
  for (const config of getStationsConfig()) {
    await kvSet('stationConfigs:' + config.id, config)
  }

  // Schedules
  for (const schedule of getSchedules()) {
    await kvSet('schedules:' + schedule.groupId + ':' + schedule.id, schedule)
  }

  // Citations
  for (const citation of getCitations()) {
    await kvSet('citations:' + citation.id, citation)
  }

  // Statistics
  const stats = getStatistics()
  for (const [name, participantStats] of Object.entries(stats.participants)) {
    await kvSet('statistics:' + name, participantStats as ParticipantStats)
  }

  // Prefs
  const theme = getTheme()
  if (theme) {
    await kvSet('prefs:global', { theme })
  }
}
