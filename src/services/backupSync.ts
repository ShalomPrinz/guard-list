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
  queuedKeys,
  queueSnapshot,
  settleBackups,
} from './backupQueue'
import { kvBatch, type KvChange, type KvWrite } from './cloudStorage'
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

/**
 * Makes the backup the same as the phone for the first of these keys, as many as fit in one call: each is
 * written as it is now, or deleted if it is gone. Resolves those keys and what became of them together.
 */
export function sendBackups(
  keys: readonly string[],
): Promise<{ sent: readonly string[]; result: KvWrite }> {
  return inTurn(async () => {
    const before = queueSnapshot()
    const items = backedUpItems()
    const { count, result } = await kvBatch(keys.map((key): KvChange => [key, items.get(key)]))
    const sent = keys.slice(0, count)
    // One the server will never take is not tried again until it changes
    if (result !== 'unreachable') settleBackups(sent, before)
    return { sent, result }
  })
}

/** Whether the server said, since the last call without an answer, that the backup wasn't removed. */
let isBackupKnown = false
let isSending = false
let sentAt: number[] = []
/** How many keys may go together: halved by a failure, so that one item at fault ends up alone. */
let mostTogether = Infinity

async function waitForRoom(): Promise<void> {
  sentAt = sentAt.filter((at) => Date.now() - at < MINUTE_MS)
  if (sentAt.length >= MAX_A_MINUTE) {
    await new Promise((resolve) => setTimeout(resolve, MINUTE_MS))
    sentAt = []
  }
  sentAt.push(Date.now())
}

/** The queued keys whose turn it is. After a reset the numbers wait until the old ones are deleted. */
function nextKeys(): string[] {
  const isResetPending = isStatisticsResetPending()
  return queuedKeys()
    .filter((key) => !isResetPending || !key.startsWith(statisticsKey('')))
    .slice(0, mostTogether)
}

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
    while (nextKeys().length > 0) {
      await waitForRoom()
      const { sent, result } = await sendBackups(nextKeys())
      if (result === 'unreachable') {
        moveToQueueEnd(sent)
        mostTogether = Math.max(1, Math.floor(sent.length / 2))
        isBackupKnown = false
        return false
      }
      mostTogether = Infinity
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
