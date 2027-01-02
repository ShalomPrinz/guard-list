/**
 * Browser-side client for the /api/kv edge function.
 * Never imports @upstash/redis — all KV access goes through the edge function.
 *
 * Key scheme (all keys are automatically prefixed with the current username):
 *   {username}:groups:{groupId}                       → Group
 *   {username}:stationConfigs:{stationId}             → StationConfig
 *   {username}:schedules:{groupId}:{scheduleId}       → Schedule
 *   {username}:citations:{citationId}                 → Citation
 *   {username}:statistics:{participantName}           → ParticipantStats
 *   {username}:prefs:global                           → { theme: 'dark' | 'light' }
 *   {username}:share:groupId                          → string (groupId — managed server-side by group actions)
 *   group:{groupId}:members                           → string[] (all member usernames — managed server-side)
 *
 * Functions catch all errors silently, except the reads a screen shows as fresh (kvMGet, kvList,
 * kvGroupGetMembers, kvListGuestCitationsLatest), kvGetNoBackup, kvDeviceClaim, kvCollection*, kvSharedGroup, kvBirthdayPush
 * and kvDelAll, whose caller retries: those throw KvUnreachableError, so "no answer" is never mistaken for "nothing there".
 * kvSet, kvDel and kvBatch resolve what became of the write, and kvClearUserData false when it may not have happened.
 * If no username is set, all helpers but kvBirthdayPush bail out silently without calling KV.
 */

import type { GuestCitationSubmission, SharedCitation } from '../shared/types'
import { getUsername } from './userStorage'

export const isKvAvailable: boolean = true

const KV_TIMEOUT_MS = 30_000
/** For a read someone is watching a screen wait for. */
const KV_SCREEN_TIMEOUT_MS = 10_000

/** The server gave no usable answer: network, timeout, rate limit or a server error. */
export class KvUnreachableError extends Error {}

class KvHttpError extends Error {
  constructor(
    readonly status: number,
    readonly reason?: string, // the server's own `error` text
  ) {
    super(`KV HTTP ${status}`)
  }
}

function scopedKey(key: string): string | null {
  const username = getUsername()
  if (!username) return null
  return `${username}:${key}`
}

async function errorText(res: Response): Promise<string | undefined> {
  try {
    return ((await res.json()) as { error?: string }).error
  } catch {
    return undefined
  }
}

async function callKv(
  body: unknown,
  timeoutMs = KV_TIMEOUT_MS,
  init: RequestInit = {},
): Promise<unknown> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch('/api/kv', {
      ...init,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    if (!res.ok) throw new KvHttpError(res.status, await errorText(res))
    // Awaited so the timeout also covers a body that never finishes.
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

/** A read for a waiting screen: null when the server refused it, KvUnreachableError when it gave no answer. */
async function callKvForScreen(body: unknown): Promise<unknown> {
  try {
    return await callKv(body, KV_SCREEN_TIMEOUT_MS)
  } catch (e) {
    if (e instanceof KvHttpError && e.status >= 400 && e.status < 500 && e.status !== 429) {
      return null
    }
    throw new KvUnreachableError(String(e))
  }
}

export async function kvGet<T>(key: string): Promise<T | null> {
  const username = getUsername()
  const prefixed = scopedKey(key)
  if (!prefixed || !username) {
    console.warn('[kv] get skipped: no username set')
    return null
  }
  try {
    // SECURITY: Pass username separately so the server can enforce namespace ownership.
    const data = (await callKv({ action: 'get', key: prefixed, username })) as { value: T | null }
    return data.value
  } catch (e) {
    console.error('[kv] get failed:', e)
    return null
  }
}

/**
 * done: written, or skipped because the user opted out of backup. refused: the server will never take
 * this item, as it is too large. unreachable: no answer, or none about this item, such as the rate limit.
 */
export type KvWrite = 'done' | 'refused' | 'unreachable'

function failedWrite(e: unknown): KvWrite {
  // From a server older than this app, as after a rollback: it may know the action later
  if (e instanceof KvHttpError && e.reason === 'Unknown action') return 'unreachable'
  // A 400 with no reason of ours is from something else on the way, such as a hotel's network.
  const isRefused = e instanceof KvHttpError && (e.status === 413 || (e.status === 400 && e.reason))
  return isRefused ? 'refused' : 'unreachable'
}

export async function kvSet(key: string, value: unknown): Promise<KvWrite> {
  if (localStorage.getItem('noBackup')) return 'done'
  const username = getUsername()
  const prefixed = scopedKey(key)
  if (!prefixed || !username) {
    console.warn('[kv] set skipped: no username set')
    return 'unreachable'
  }
  try {
    // SECURITY: Pass username separately so the server can enforce namespace ownership.
    await callKv({ action: 'set', key: prefixed, value, username })
    return 'done'
  } catch (e) {
    console.error('[kv] set failed:', e)
    return failedWrite(e)
  }
}

export async function kvDel(key: string): Promise<KvWrite> {
  const username = getUsername()
  const prefixed = scopedKey(key)
  if (!prefixed || !username) {
    console.warn('[kv] del skipped: no username set')
    return 'unreachable'
  }
  try {
    // SECURITY: Pass username separately so the server can enforce namespace ownership.
    await callKv({ action: 'del', key: prefixed, username })
    return 'done'
  } catch (e) {
    console.error('[kv] del failed:', e)
    return failedWrite(e)
  }
}

/** What one batch may hold: the server takes 500 keys and 64 KB, of which this leaves some for the rest. */
const BATCH_MAX_KEYS = 500
const BATCH_MAX_BYTES = 60_000

const byteLength = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length

/** A key and its new value; undefined deletes it. */
export type KvChange = readonly [key: string, value: unknown]

/**
 * Writes the first `count` of these changes, as many as fit in one call; the caller goes on from there.
 * `result` is of all of them together. One too large to share a call goes alone, so it fails alone.
 */
export async function kvBatch(
  changes: readonly KvChange[],
): Promise<{ count: number; result: KvWrite }> {
  const username = getUsername()
  if (!username) {
    console.warn('[kv] batch skipped: no username set')
    return { count: changes.length, result: 'unreachable' }
  }
  const isBackupOff = localStorage.getItem('noBackup') !== null
  const set: Record<string, unknown> = {}
  const del: string[] = []
  let count = 0
  let keys = 0
  let bytes = 0
  for (const [key, value] of changes) {
    if (value === undefined || !isBackupOff) {
      const prefixed = `${username}:${key}`
      bytes += byteLength(prefixed) + (value === undefined ? 0 : byteLength(value)) + 2
      if (keys > 0 && (keys === BATCH_MAX_KEYS || bytes > BATCH_MAX_BYTES)) break
      if (value === undefined) del.push(prefixed)
      else set[prefixed] = value
      keys++
    }
    count++
  }
  if (keys === 0) return { count, result: 'done' }
  try {
    // SECURITY: Pass username separately so the server can enforce namespace ownership.
    await callKv({ action: 'batch', username, set, del })
    return { count, result: 'done' }
  } catch (e) {
    console.error('[kv] batch failed:', e)
    // Only alone is an item itself what was too large
    const isTooLarge = e instanceof KvHttpError && e.status === 413
    return { count, result: isTooLarge && keys > 1 ? 'unreachable' : failedWrite(e) }
  }
}

/** Deletes every key under a prefix; throws KvUnreachableError if any may be left, so the caller can retry. */
export async function kvDelAll(prefix: string): Promise<void> {
  const username = getUsername()
  const prefixed = scopedKey(prefix)
  if (!prefixed || !username) return
  try {
    const { keys } = (await callKv({ action: 'list', prefix: prefixed, username })) as {
      keys: string[]
    }
    let changes = keys.map((key): KvChange => [key.slice(username.length + 1), undefined])
    while (changes.length > 0) {
      const { count, result } = await kvBatch(changes)
      if (result !== 'done') throw new Error(`batch ${result}`)
      changes = changes.slice(count)
    }
  } catch (e) {
    throw new KvUnreachableError(String(e))
  }
}

/**
 * Raw KV get — no username prefix. Used only for device registration checks.
 */
export async function kvGetRaw<T>(key: string): Promise<T | null> {
  try {
    // SECURITY: Use rawGet action which applies a strict key pattern check on the server.
    const data = (await callKv({ action: 'rawGet', key })) as { value: T | null }
    return data.value
  } catch (e) {
    console.error('[kv] raw get failed:', e)
    return null
  }
}

/**
 * Raw KV set — no username prefix. Used only for device registration.
 */
export async function kvSetRaw(key: string, value: unknown): Promise<void> {
  try {
    // SECURITY: Use rawSet action which applies a strict key pattern check on the server.
    await callKv({ action: 'rawSet', key, value })
  } catch (e) {
    console.error('[kv] raw set failed:', e)
  }
}

/**
 * registered: a new name. connected: this device's already, or just moved to it. movable: may move here once.
 * refused: a name nobody can have, which the server answers with a 400.
 */
export type DeviceClaim = 'registered' | 'connected' | 'movable' | 'blocked' | 'refused'

/** Asks for a username on this device, before it is saved; `move` takes the name's one move. */
export async function kvDeviceClaim(
  username: string,
  deviceId: string,
  move: boolean,
): Promise<DeviceClaim> {
  try {
    const body = { action: 'deviceClaim', username, deviceId, move }
    return ((await callKv(body, KV_SCREEN_TIMEOUT_MS)) as { status: DeviceClaim }).status
  } catch (e) {
    if (e instanceof KvHttpError && e.status === 400) return 'refused'
    throw new KvUnreachableError(String(e))
  }
}

export async function kvList(prefix: string): Promise<string[]> {
  if (localStorage.getItem('noBackup')) return []
  const username = getUsername()
  const prefixed = scopedKey(prefix)
  if (!prefixed || !username) {
    console.warn('[kv] list skipped: no username set')
    return []
  }
  let data: { keys: string[] }
  try {
    // SECURITY: Pass username separately so the server can enforce namespace ownership.
    data = (await callKv({ action: 'list', prefix: prefixed, username })) as { keys: string[] }
  } catch (e) {
    throw new KvUnreachableError(String(e))
  }
  // Strip the username prefix from returned keys so callers see the original key format
  const userPrefix = `${username}:`
  return data.keys.map((k) => (k.startsWith(userPrefix) ? k.slice(userPrefix.length) : k))
}

/**
 * Leave a sharing group. Returns 'ok' or 'error'.
 */
export async function kvGroupLeave(groupId: string): Promise<'ok' | 'error'> {
  const username = getUsername()
  if (!username) return 'error'
  try {
    await callKv({ action: 'groupLeave', username, groupId })
    return 'ok'
  } catch {
    return 'error'
  }
}

/**
 * Get all members of a sharing group. Returns null when refused (not a member, or no such group);
 * throws KvUnreachableError with no answer.
 */
export async function kvGroupGetMembers(groupId: string): Promise<string[] | null> {
  const username = getUsername()
  if (!username) return null
  const data = (await callKvForScreen({ action: 'groupGetMembers', username, groupId })) as {
    members: string[]
  } | null
  return data?.members ?? null
}

/** The most keys the server reads in one mget. */
const MGET_MAX_KEYS = 100

/**
 * Batch-get multiple keys, in one network request per 100.
 * Keys must be unscoped (no username prefix) — the prefix is added automatically.
 * Returns an array of values in the same order as the input keys.
 * Returns an all-null array when no username is set; throws KvUnreachableError on any failure.
 */
export async function kvMGet<T>(keys: string[], timeoutMs = KV_TIMEOUT_MS): Promise<(T | null)[]> {
  const username = getUsername()
  if (!username || keys.length === 0) return keys.map(() => null)
  const prefixed = keys.map((k) => `${username}:${k}`)
  try {
    const values: (T | null)[] = []
    for (let i = 0; i < prefixed.length; i += MGET_MAX_KEYS) {
      const batch = prefixed.slice(i, i + MGET_MAX_KEYS)
      const data = (await callKv({ action: 'mget', keys: batch, username }, timeoutMs)) as {
        values: (T | null)[]
      }
      values.push(...data.values)
    }
    return values
  } catch (e) {
    throw new KvUnreachableError(String(e))
  }
}

/**
 * Fetch the latest guest citation submissions for the current user.
 * Server-side sorting by submittedAt descending (newest first) and limiting.
 * Returns [] when no username is set; throws KvUnreachableError with no answer.
 */
export async function kvListGuestCitationsLatest(
  limit: number = 5,
): Promise<GuestCitationSubmission[]> {
  const username = getUsername()
  if (!username) return []
  const data = (await callKvForScreen({ action: 'listGuestCitations', username, limit })) as {
    citations: GuestCitationSubmission[]
  } | null
  return data?.citations ?? []
}

/**
 * Check whether the user has set the noBackup opt-out flag in KV (`{username}:prefs:noBackup` is true).
 * Every sync and upload starts with it, so it throws KvUnreachableError with no answer: one wait tells
 * that there is no connection, rather than one for each item.
 */
export async function kvGetNoBackup(): Promise<boolean> {
  const username = getUsername()
  if (!username) return false
  const key = `${username}:prefs:noBackup`
  const data = (await callKvForScreen({ action: 'get', key, username })) as {
    value: boolean | null
  } | null
  return data?.value === true
}

/**
 * Delete all user-namespaced KV keys and write the noBackup opt-out flag.
 * Server-side: deletes all `{username}:*` keys, then sets `{username}:prefs:noBackup = true` and the
 * 24 hours in which backup can't be turned on again.
 */
export async function kvClearUserData(): Promise<boolean> {
  const username = getUsername()
  if (!username) return false
  try {
    await callKv({ action: 'clearUserData', username })
    return true
  } catch (e) {
    console.error('[kv] clearUserData failed:', e)
    return false
  }
}

/**
 * Check whether backup is currently suspended, using a server-side time comparison.
 * The server reads {username}:backupSuspendedUntil and compares it against Date.now()
 * server-side — the client never does any time arithmetic so Date.now() overrides cannot bypass it.
 * Returns the suspendedUntil timestamp if suspension is active, null otherwise.
 */
export async function kvGetBackupSuspension(): Promise<number | null> {
  const username = getUsername()
  if (!username) return null
  try {
    const data = (await callKv({ action: 'checkBackupSuspension', username })) as {
      suspended: boolean
      suspendedUntil?: number
    }
    if (!data.suspended) return null
    return data.suspendedUntil ?? null
  } catch (e) {
    console.error('[kv] checkBackupSuspension failed:', e)
    return null
  }
}

/**
 * Clear the backup suspension timestamp from KV.
 */
export async function kvClearBackupSuspension(): Promise<void> {
  await kvDel('backupSuspendedUntil')
}

// Shared citation collections

export interface CollectionChanges {
  upserts: { id: string; text: string; author: string }[]
  deletes: string[]
}

export interface CollectionReply {
  citations: SharedCitation[]
  members: string[]
}

/** Null only for `refusedStatus`; any other failure is no answer, so a caller never acts on it as a refusal. */
async function callCollection<T>(
  body: Record<string, unknown>,
  refusedStatus?: number,
): Promise<T | null> {
  const username = getUsername()
  if (!username) throw new KvUnreachableError('no username set')
  try {
    return (await callKv({ ...body, username }, KV_SCREEN_TIMEOUT_MS)) as T
  } catch (e) {
    if (e instanceof KvHttpError && e.status === refusedStatus) return null
    throw new KvUnreachableError(String(e))
  }
}

/** Creates a collection with the caller as its only member; resolves its link token. */
export async function kvCollectionCreate(): Promise<string> {
  return (await callCollection<{ token: string }>({ action: 'collectionCreate' }))!.token
}

/** Null when no collection has this token. Joining again is harmless. */
export function kvCollectionJoin(token: string): Promise<CollectionReply | null> {
  return callCollection({ action: 'collectionJoin', token }, 404)
}

/** Sends the caller's changes and reads the whole collection; null when the caller is not a member. */
export function kvCollectionSync(
  token: string,
  changes: CollectionChanges,
): Promise<CollectionReply | null> {
  return callCollection({ action: 'collectionSync', token, ...changes }, 403)
}

export async function kvCollectionLeave(token: string): Promise<void> {
  await callCollection({ action: 'collectionLeave', token })
}

/** The token of the one collection an old sharing group moves to; null when the caller is not in that group. */
export async function kvCollectionMigrate(groupId: string): Promise<string | null> {
  const reply = await callCollection<{ token: string }>(
    { action: 'collectionMigrate', groupId },
    403,
  )
  return reply?.token ?? null
}

// Shared groups

/**
 * One `sharedGroup*` action. Null only when the server says that this phone isn't in the group: a 403 of
 * anything else on the way must not read as that. `keepalive` lets the call outlive the page.
 */
export async function kvSharedGroup<T>(
  action: string,
  body: Record<string, unknown>,
  keepalive = false,
): Promise<T | null> {
  const username = getUsername()
  if (!username) throw new KvUnreachableError('no username set')
  try {
    return (await callKv({ action, username, ...body }, KV_SCREEN_TIMEOUT_MS, { keepalive })) as T
  } catch (e) {
    if (e instanceof KvHttpError && e.status === 403 && e.reason === 'Not a member') return null
    throw new KvUnreachableError(String(e))
  }
}

// Birthday notifications

/** One `birthdayPush*` action. It names no username: the server knows a phone by its push subscription. */
export async function kvBirthdayPush<T>(
  action: string,
  body: Record<string, unknown> = {},
  keepalive = false,
): Promise<T> {
  try {
    return (await callKv({ action, ...body }, KV_SCREEN_TIMEOUT_MS, { keepalive })) as T
  } catch (e) {
    throw new KvUnreachableError(String(e))
  }
}
