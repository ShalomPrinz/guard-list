import { subscribeStorage } from '../shared/store/store'
import { getCitations } from '../features/citations/storage/citations'
import { getGroups } from '../features/groups/storage/groups'
import { getSchedules } from '../features/schedule/storage/savedSchedules'
import { getStationsConfig } from '../features/schedule/storage/stationsConfig'
import { getShare, isJoinedGroup } from '../features/shared-group/storage/shares'
import {
  finishStatisticsReset,
  getBackedUpStats,
  isStatisticsResetPending,
} from '../features/statistics/storage/statistics'
import {
  citationKey,
  groupKey,
  isNoBackupSet,
  scheduleKey,
  stationConfigKey,
  statisticsKey,
  THEME_KEY,
} from './backup'
import {
  BACKUP_QUEUE_KEY,
  inTurn,
  moveToQueueEnd,
  queuedAt,
  queuedKeys,
  settleBackup,
} from './backupQueue'
import { kvDel, kvSet, type KvWrite } from './cloudStorage'
import { getTheme } from './theme'
import { getUsername } from './userStorage'

/** The server takes 60 calls a minute from one address; the rest are left for what a screen waits for. */
const MAX_A_MINUTE = 40
const MINUTE_MS = 60_000

/** Everything the backup should hold of what is on the phone now, by key. */
export function backedUpItems(): Map<string, unknown> {
  const items = new Map<string, unknown>()
  for (const g of getGroups()) {
    // Marked as shared, so a copy restored from the backup knows that a link connects it again
    if (!isJoinedGroup(g.id)) items.set(groupKey(g.id), getShare(g.id) ? { ...g, shared: true } : g)
  }
  for (const c of getStationsConfig()) items.set(stationConfigKey(c.id), c)
  for (const s of getSchedules()) {
    if (!isJoinedGroup(s.groupId)) items.set(scheduleKey(s.groupId, s.id), s)
  }
  for (const c of getCitations()) items.set(citationKey(c.id), c)
  for (const [name, stats] of getBackedUpStats()) items.set(statisticsKey(name), stats)
  const theme = getTheme()
  if (theme) items.set(THEME_KEY, { theme })
  return items
}

/** Makes the backup of one key the same as the phone: written as it is now, or deleted if it is gone. */
export function sendBackup(key: string): Promise<KvWrite> {
  return inTurn(async () => {
    const at = queuedAt(key)
    const items = backedUpItems()
    const result = await (items.has(key) ? kvSet(key, items.get(key)) : kvDel(key))
    // One the server will never take is not tried again until it changes
    if (result !== 'unreachable') settleBackup(key, at)
    return result
  })
}

/** Whether the server said, since the last call without an answer, that the backup wasn't removed. */
let isBackupKnown = false
let isSending = false
let sentAt: number[] = []

async function waitForRoom(): Promise<void> {
  sentAt = sentAt.filter((at) => Date.now() - at < MINUTE_MS)
  if (sentAt.length >= MAX_A_MINUTE) {
    await new Promise((resolve) => setTimeout(resolve, MINUTE_MS))
    sentAt = []
  }
  sentAt.push(Date.now())
}

/** A queued key whose turn it is. After a reset the numbers wait until the old ones are deleted. */
const nextKey = () =>
  queuedKeys().find((key) => !key.startsWith(statisticsKey('')) || !isStatisticsResetPending())

/** Sends what is queued, what is queued meanwhile included; resolves false when some of it still waits. */
export async function sendQueuedBackups(): Promise<boolean> {
  const isWaiting = queuedKeys().length > 0 || isStatisticsResetPending()
  if (isSending || !isWaiting || getUsername() === null) return true
  isSending = true
  try {
    // Another device may have removed the backup while this one was offline
    if (!isBackupKnown && !localStorage.getItem('noBackup')) {
      if (await isNoBackupSet()) localStorage.setItem('noBackup', '1')
      isBackupKnown = true
    }
    await finishStatisticsReset()
    for (let key = nextKey(); key; key = nextKey()) {
      await waitForRoom()
      if ((await sendBackup(key)) === 'unreachable') {
        moveToQueueEnd(key)
        isBackupKnown = false
        return false
      }
    }
    return !isStatisticsResetPending()
  } catch {
    return false // no answer on whether the backup was removed
  } finally {
    isSending = false
  }
}

/**
 * Sends each change to the backup while the app is open, until the function it returns is called. With no
 * connection it waits, and tries again when the connection or the user returns, and every minute.
 */
export function watchBackup(): () => void {
  let isStopped = false
  let timer: ReturnType<typeof setTimeout> | undefined
  /** How many times the connection or the user came back. */
  let returns = 0
  const waiting = () => `${isStatisticsResetPending()} ${localStorage.getItem(BACKUP_QUEUE_KEY)}`
  let last = waiting()

  async function send(): Promise<void> {
    clearTimeout(timer)
    const before = returns
    const isSent = await sendQueuedBackups()
    last = waiting()
    if (isSent || isStopped) return
    // The connection came back while a call from before that was still waiting for its failure
    if (returns !== before) return send()
    clearTimeout(timer)
    timer = setTimeout(sendIfVisible, MINUTE_MS)
  }

  /** Hidden, it leaves the queue to the tab in use, so that two don't send the same item at once. */
  function sendIfVisible() {
    if (document.visibilityState !== 'visible') return
    returns++
    void send()
  }

  function onStorageChange() {
    const now = waiting()
    if (now === last) return
    last = now
    void send()
  }

  const unsubscribe = subscribeStorage(onStorageChange)
  document.addEventListener('visibilitychange', sendIfVisible)
  window.addEventListener('online', sendIfVisible)
  sendIfVisible()

  return () => {
    isStopped = true
    clearTimeout(timer)
    unsubscribe()
    document.removeEventListener('visibilitychange', sendIfVisible)
    window.removeEventListener('online', sendIfVisible)
  }
}
