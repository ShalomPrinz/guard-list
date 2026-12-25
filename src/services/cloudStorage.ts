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
 *   {username}:share:groupInvitation                  → GroupInvitation — written via crossSet by inviting user
 *   {username}:share:acceptNotification               → { byUsername: string, groupId: string, at: number } — written via crossSet by accepting user
 *   {username}:share:deleteLog                        → string[] (citation IDs deleted while in a group)
 *   group:{groupId}:members                           → string[] (all member usernames — managed server-side)
 *
 * Functions catch all errors silently, except the reads a screen shows as fresh (kvMGet, kvList,
 * kvGroupGetMembers, kvCrossReadGroupMember, kvListGuestCitationsLatest), kvCollection* and kvDelAll,
 * whose caller retries: those throw KvUnreachableError, so "no answer" is never mistaken for "nothing there".
 * kvSet, kvDel and kvClearUserData resolve false when the write may not have reached the server.
 * If no username is set, all helpers bail out silently without calling KV.
 */

import type { Citation, GuestCitationSubmission, SharedCitation } from '../shared/types'
import { getUsername } from './userStorage'

export const isKvAvailable: boolean = true

const KV_TIMEOUT_MS = 30_000
/** For a read someone is watching a screen wait for. */
export const KV_SCREEN_TIMEOUT_MS = 10_000

/** The server gave no usable answer: network, timeout, rate limit or a server error. */
export class KvUnreachableError extends Error {}

class KvHttpError extends Error {
  constructor(readonly status: number) {
    super(`KV HTTP ${status}`)
  }
}

function scopedKey(key: string): string | null {
  const username = getUsername()
  if (!username) return null
  return `${username}:${key}`
}

async function callKv(body: unknown, timeoutMs = KV_TIMEOUT_MS): Promise<unknown> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch('/api/kv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    if (!res.ok) throw new KvHttpError(res.status)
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

async function callKvRaw(body: unknown): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), KV_TIMEOUT_MS)
  try {
    return await fetch('/api/kv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
  } finally {
    clearTimeout(timer)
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

/** Resolves true when written, or skipped because the user opted out of backup. */
export async function kvSet(key: string, value: unknown): Promise<boolean> {
  if (localStorage.getItem('noBackup')) return true
  const username = getUsername()
  const prefixed = scopedKey(key)
  if (!prefixed || !username) {
    console.warn('[kv] set skipped: no username set')
    return false
  }
  try {
    // SECURITY: Pass username separately so the server can enforce namespace ownership.
    await callKv({ action: 'set', key: prefixed, value, username })
    return true
  } catch (e) {
    console.error('[kv] set failed:', e)
    return false
  }
}

export async function kvDel(key: string): Promise<boolean> {
  const username = getUsername()
  const prefixed = scopedKey(key)
  if (!prefixed || !username) {
    console.warn('[kv] del skipped: no username set')
    return false
  }
  try {
    // SECURITY: Pass username separately so the server can enforce namespace ownership.
    await callKv({ action: 'del', key: prefixed, username })
    return true
  } catch (e) {
    console.error('[kv] del failed:', e)
    return false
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
    for (const key of keys) await callKv({ action: 'del', key, username })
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
 * Write a cross-user key into another user's namespace.
 * Allowed sub-keys: 'share:groupInvitation', 'share:acceptNotification', 'share:rejectionNotification'.
 * Returns 'already_pending' if the target already has an open groupInvitation.
 * Returns 'target_not_found' if the target user does not exist.
 * Returns 'target_in_group' if the target user is already in a sharing group.
 */
export async function kvCrossSet(
  targetUsername: string,
  key: 'share:groupInvitation' | 'share:acceptNotification' | 'share:rejectionNotification',
  value: unknown,
): Promise<'ok' | 'already_pending' | 'target_not_found' | 'target_in_group' | 'error'> {
  const username = getUsername()
  if (!username) return 'error'
  try {
    const res = await callKvRaw({ action: 'crossSet', username, targetUsername, key, value })
    if (res.status === 404) return 'target_not_found'
    if (res.status === 422) return 'target_in_group'
    if (res.status === 409) return 'already_pending'
    if (!res.ok) {
      const body = await res.text()
      console.error('[kv] crossSet failed: HTTP', res.status, body)
      return 'error'
    }
    return 'ok'
  } catch {
    return 'error'
  }
}

/**
 * Read a group member's full citations collection.
 * Only succeeds if caller and target are in the same sharing group (verified server-side).
 * Returns null when refused (403: not in the same group); throws KvUnreachableError with no answer.
 */
export async function kvCrossReadGroupMember(
  partnerUsername: string,
): Promise<{ citations: Citation[]; deleteLog: string[] } | null> {
  const username = getUsername()
  if (!username) return null
  return (await callKvForScreen({ action: 'crossRead', username, partnerUsername })) as {
    citations: Citation[]
    deleteLog: string[]
  } | null
}

/**
 * Create a new sharing group. Returns { groupId } on success, null on error.
 */
export async function kvGroupCreate(): Promise<{ groupId: string } | null> {
  const username = getUsername()
  if (!username) return null
  try {
    const data = (await callKv({ action: 'groupCreate', username })) as { groupId: string }
    return data
  } catch {
    return null
  }
}

/**
 * Join an existing sharing group. Returns 'ok' or 'error'.
 */
export async function kvGroupJoin(groupId: string): Promise<'ok' | 'error'> {
  const username = getUsername()
  if (!username) return 'error'
  try {
    await callKv({ action: 'groupJoin', username, groupId })
    return 'ok'
  } catch {
    return 'error'
  }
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

/**
 * Batch-get multiple keys in a single network request.
 * Keys must be unscoped (no username prefix) — the prefix is added automatically.
 * Returns an array of values in the same order as the input keys.
 * Returns an all-null array when no username is set; throws KvUnreachableError on any failure.
 */
export async function kvMGet<T>(keys: string[], timeoutMs = KV_TIMEOUT_MS): Promise<(T | null)[]> {
  const username = getUsername()
  if (!username || keys.length === 0) return keys.map(() => null)
  const prefixed = keys.map((k) => `${username}:${k}`)
  try {
    const data = (await callKv({ action: 'mget', keys: prefixed, username }, timeoutMs)) as {
      values: (T | null)[]
    }
    return data.values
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
 * Cancel an outgoing group invitation by deleting the target's KV key.
 * Only succeeds if the caller is the one who sent the invitation (verified server-side).
 */
export async function kvInvitationCancel(targetUsername: string): Promise<void> {
  const username = getUsername()
  if (!username) return
  try {
    await callKv({ action: 'invitationCancel', username, targetUsername })
  } catch (e) {
    console.error('[kv] invitationCancel failed:', e)
  }
}

/**
 * Reject a pending group invitation by deleting the caller's own KV key.
 * Idempotent — succeeds even if the key is already gone.
 */
export async function kvInvitationDecline(): Promise<void> {
  const username = getUsername()
  if (!username) return
  try {
    await callKv({ action: 'invitationDecline', username })
  } catch (e) {
    console.error('[kv] invitationDecline failed:', e)
  }
}

/**
 * Delete a pending guest citation submission by id. Fire-and-forget.
 */
export async function kvDeleteGuestCitation(id: string): Promise<void> {
  await kvDel(`guestCitations:${id}`)
}

/**
 * Check whether the user has set the noBackup opt-out flag in KV.
 * Returns true if `{username}:prefs:noBackup` is set to true.
 */
export async function kvGetNoBackup(): Promise<boolean> {
  const val = await kvGet<boolean>('prefs:noBackup')
  return val === true
}

/**
 * Delete all user-namespaced KV keys and write the noBackup opt-out flag.
 * Server-side: deletes all `{username}:*` keys then sets `{username}:prefs:noBackup = true`.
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
 * Set the backup suspension timestamp in KV.
 * Must be called before noBackup is written to localStorage so kvSet's guard passes.
 */
export async function kvSetBackupSuspension(until: number): Promise<void> {
  await kvSet('backupSuspendedUntil', until)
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
