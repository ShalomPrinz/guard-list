import { notifyStorageChange } from '../shared/store/store'
import { getUsername } from './userStorage'

/**
 * Which backup keys changed on this phone and haven't reached the server, by username, each with when it
 * last changed. The values are not here: an item is sent as it is by then, or deleted if it is gone, so
 * an older change can't undo a newer one.
 */
export const BACKUP_QUEUE_KEY = 'backupQueue'

type Queue = Record<string, number>

function readAll(storage: Storage): Record<string, Queue> {
  try {
    return (JSON.parse(storage.getItem(BACKUP_QUEUE_KEY) ?? '{}') as Record<string, Queue>) ?? {}
  } catch {
    return {}
  }
}

const readQueue = (storage: Storage): Queue => readAll(storage)[getUsername() ?? ''] ?? {}

function save(queue: Queue, storage: Storage): void {
  const { [getUsername() ?? '']: _old, ...others } = readAll(storage)
  const isEmpty = Object.keys(queue).length === 0
  const all = isEmpty ? others : { ...others, [getUsername() ?? '']: queue }
  storage.setItem(BACKUP_QUEUE_KEY, JSON.stringify(all))
}

/** In the order they are sent. */
export function queuedKeys(storage: Storage = window.localStorage): string[] {
  return Object.keys(readQueue(storage))
}

/** What is queued now, with when each last changed; `settleBackups` compares with it. */
export function queueSnapshot(storage: Storage = window.localStorage): Readonly<Queue> {
  return readQueue(storage)
}

export function queueBackup(key: string, storage: Storage = window.localStorage): void {
  if (!getUsername()) return
  const queue = readQueue(storage)
  try {
    // Always later than the change it replaces, which may be on its way to the server right now
    save({ ...queue, [key]: Math.max(Date.now(), (queue[key] ?? 0) + 1) }, storage)
  } catch (e) {
    console.error('[backup] not queued:', e) // no room left; the change itself is already saved
    return
  }
  notifyStorageChange()
}

/** Takes off the keys that were sent, except one that changed again since the snapshot. */
export function settleBackups(
  keys: readonly string[],
  before: Readonly<Queue>,
  storage: Storage = window.localStorage,
): void {
  const queue = Object.entries(readQueue(storage))
  const sent = new Set(keys)
  const left = queue.filter(([key, at]) => !sent.has(key) || at !== before[key])
  if (left.length < queue.length) save(Object.fromEntries(left), storage)
}

/** So that those the server has trouble with don't hold up the rest. */
export function moveToQueueEnd(
  keys: readonly string[],
  storage: Storage = window.localStorage,
): void {
  const failed = new Set(keys)
  const queue = Object.entries(readQueue(storage))
  const isLast = ([key]: [string, number]) => failed.has(key)
  save(Object.fromEntries([...queue.filter((q) => !isLast(q)), ...queue.filter(isLast)]), storage)
}

export function forgetQueue(storage: Storage = window.localStorage): void {
  save({}, storage)
}

let turn: Promise<unknown> = Promise.resolve()

/** One write at a time, so that two writes of one item can't pass each other on the way. */
export function inTurn<T>(run: () => Promise<T>): Promise<T> {
  const result = turn.then(run)
  turn = result.catch(() => undefined)
  return result
}
