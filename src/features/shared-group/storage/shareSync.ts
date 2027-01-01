import type { Group, GroupShare, Schedule } from '../../../shared/types'
import { backupGroup, backupSchedule } from '../../../services/backup'
import {
  createSharedGroup,
  joinSharedGroupByInvite,
  leaveSharedGroupOnServer,
  newSharedGroupInvite,
  syncSharedGroup,
  type SharedGroupReply,
} from '../../../services/sharedGroup'
import { getUsername } from '../../../services/userStorage'
import { notifyStorageChange } from '../../../shared/store/store'
import { deleteGroup, getGroupById, getGroups, saveGroups } from '../../groups/storage/groups'
import { getSchedules, saveSchedules } from '../../schedule/storage/savedSchedules'
import { listsWithoutHours, storeReceivedShifts } from '../../statistics/storage/statistics'
import { markedPart, nextBatch, type Batch } from '../logic/batch'
import { mergeLists, takeItems, toItems, withPlaces, type GroupCopy } from '../logic/items'
import { getPhoneKey, getShare, getShares, newToken, putShare } from './shares'

/** `unreachable`: no answer, and what waits is sent later. `out`: the server doesn't know this phone. */
export type ShareStatus = 'synced' | 'unreachable' | 'out'

export interface ShareState {
  status: ShareStatus | 'unknown' // no sync has ended since the app opened
  unansweredSince: number | null // since when changes made here wait for an answer
}

export type InviteResult = { invite: string } | 'unreachable' | 'out' | 'noGroup'

export type JoinResult =
  | { status: 'joined' | 'alreadyIn'; groupId: string }
  | { status: 'used' | 'cancelled' | 'notFound' | 'unreachable' }

const UNKNOWN: ShareState = { status: 'unknown', unansweredSince: null }
const FULL_READ_EVERY_MS = 24 * 60 * 60 * 1000
const MAX_COLLISIONS = 5

const states = new Map<string, ShareState>()
/** When each group was last read whole since the app opened; the first sync always does. */
const fullReads = new Map<string, number>()
const waiting = new Map<string, Promise<ShareStatus | 'notShared'>>()
let queue: Promise<unknown> = Promise.resolve()

// One operation at a time, so that each starts from what the one before it saved.
function enqueue<T>(run: () => Promise<T>): Promise<T> {
  const result = queue.then(run)
  queue = result.catch(() => undefined)
  return result
}

export function getShareState(groupId: string): ShareState {
  return states.get(groupId) ?? UNKNOWN
}

/** Notifies only on a change, as most answers hold nothing new. */
function setStatus(groupId: string, status: ShareStatus, storage: Storage): ShareStatus {
  const before = getShareState(groupId)
  const { pending = {} } = getShare(groupId, storage) ?? {}
  // A question for news that failed says nothing about a change made long after it
  const isLate = status === 'unreachable' && Object.keys(pending).length > 0
  const unansweredSince = isLate ? (before.unansweredSince ?? Date.now()) : null
  if (status !== before.status || unansweredSince !== before.unansweredSince) {
    states.set(groupId, { status, unansweredSince })
    notifyStorageChange()
  }
  return status
}

/** Null when the server gave no answer; the call's own answer is wrapped, as it may be null too. */
async function answerOf<T>(call: Promise<T>): Promise<{ value: T } | null> {
  try {
    return { value: await call }
  } catch {
    return null
  }
}

function updateShare(
  groupId: string,
  change: (share: GroupShare) => GroupShare,
  storage: Storage,
): void {
  const share = getShare(groupId, storage)
  if (!share) return
  putShare(groupId, change(share), storage)
  notifyStorageChange()
}

function readCopy(groupId: string, share: GroupShare, storage: Storage): GroupCopy {
  return withPlaces({
    group: getGroupById(groupId, storage) ?? null,
    lists: getSchedules(storage).filter((l) => l.groupId === groupId),
    places: share.places,
    uncounted: share.uncounted,
  })
}

function saveGroup(group: Group, storage: Storage): void {
  const groups = getGroups(storage)
  const isHere = groups.some((g) => g.id === group.id)
  saveGroups(
    isHere ? groups.map((g) => (g.id === group.id ? group : g)) : [...groups, group],
    storage,
  )
}

/** A copy from the backup says that it was shared; once it is connected it is no longer such a copy. */
function dropSharedFlag(groupId: string, storage: Storage): void {
  const group = getGroupById(groupId, storage)
  if (!group?.shared) return
  const { shared: _shared, ...connected } = group
  saveGroup(connected, storage)
}

/** Marks what the server has never heard of, so that it is sent: a whole answer names even what was deleted. */
function markUnknown(
  copy: GroupCopy,
  reply: SharedGroupReply,
  pending: GroupShare['pending'],
  storage: Storage,
): GroupCopy {
  const known = new Set(reply.items.map((i) => i.key))
  const at = Date.now()
  const isUnknown = (key: string) => !known.has(key) && !pending[key]
  const reset = listsWithoutHours(
    copy.lists.filter((l) => isUnknown(`list:${l.id}`) && isUnknown(`hours:${l.id}`)),
    storage,
  ).map((l) => l.id)
  const next = { ...copy, uncounted: [...new Set([...copy.uncounted, ...reset])] }
  for (const key of toItems(next).keys()) if (isUnknown(key)) pending[key] = { at }
  return next
}

/**
 * Puts an answer into this phone's group, lists and hours. An item changed here since it was sent keeps
 * its change. Saves the revision last, so an answer cut off in the middle is asked for again. Returns
 * false, with nothing saved, when the answer can't be used: another tab took a newer one meanwhile, or
 * there is no group in it.
 */
function takeReply(
  groupId: string,
  asked: GroupShare,
  batch: Batch,
  reply: SharedGroupReply,
  storage: Storage,
): boolean {
  const share = getShare(groupId, storage)
  if (!share || share.shareId !== asked.shareId || share.rev !== asked.rev) return false

  const pending = { ...share.pending }
  for (const { key, at } of batch.settles) if (pending[key]?.at === at) delete pending[key]
  const received = reply.items.filter((i) => !pending[i.key])
  const before = readCopy(groupId, share, storage)
  const taken = takeItems(before, groupId, received)
  const { changed } = taken
  if (!taken.copy.group) return false
  const copy = reply.full ? markUnknown(taken.copy, reply, pending, storage) : taken.copy

  if (copy.group && copy.group !== before.group) saveGroup(copy.group, storage)
  const changedLists = changed.filter((key) => key.startsWith('list:')).map((key) => key.slice(5))
  if (changedLists.length > 0) {
    saveSchedules(mergeLists(getSchedules(storage), groupId, copy.lists, copy.places), storage)
  }
  const listsById = new Map(copy.lists.map((l) => [l.id, l]))
  // Not only the changed ones: a list restored from the backup is here without its hours
  const shifts = new Map<string, Schedule | null>()
  for (const { key } of received) {
    const id = /^(?:list|hours):(.*)$/.exec(key)?.[1]
    if (id) shifts.set(id, copy.uncounted.includes(id) ? null : (listsById.get(id) ?? null))
  }
  if (shifts.size > 0) storeReceivedShifts(shifts, storage)

  const { out: _out, invite, ...rest } = share
  const people = reply.people ?? share.people
  const hasNewcomer = people.some((p) => !share.people.includes(p))
  const next: GroupShare = {
    ...rest,
    rev: reply.rev,
    people,
    pending,
    places: copy.places,
    uncounted: copy.uncounted,
    ...(invite && !hasNewcomer && { invite }),
  }
  if (JSON.stringify(next) !== JSON.stringify(share)) {
    putShare(groupId, next, storage)
    notifyStorageChange()
  }

  if (copy.group && copy.group !== before.group) backupGroup(groupId, storage)
  for (const id of changedLists) backupSchedule(groupId, id, storage)
  return true
}

async function syncNow(groupId: string, storage: Storage): Promise<ShareStatus | 'notShared'> {
  const atStart = getShare(groupId, storage)
  if (!atStart) return 'notShared'
  // What is changed from here on waits for the next sync, or typing would send a call per answer
  const until = Math.max(Date.now(), ...Object.values(atStart.pending).map((p) => p.at))
  const key = getPhoneKey(storage)
  let collisions = 0
  for (;;) {
    const share = getShare(groupId, storage)
    if (!share) return 'notShared'
    const access = { shareId: share.shareId, key }
    if (share.creating) {
      if (!(await answerOf(createSharedGroup(access, groupId)))) return 'unreachable'
      updateShare(groupId, ({ creating: _creating, ...created }) => created, storage)
    }

    const copy = readCopy(groupId, share, storage)
    const lastFullRead = fullReads.get(groupId) ?? -Infinity
    const isFull = !copy.group || Date.now() - lastFullRead > FULL_READ_EVERY_MS
    const batch = nextBatch(share.pending, copy, Date.now(), until)
    const answer = await answerOf(
      syncSharedGroup(access, isFull ? undefined : share.rev, batch.changes),
    )
    if (!answer) return 'unreachable'
    const reply = answer.value
    if (!reply) {
      if (!share.out) updateShare(groupId, (s) => ({ ...s, out: true }), storage)
      return 'out'
    }
    if (!takeReply(groupId, share, batch, reply, storage)) {
      if (++collisions === MAX_COLLISIONS) return 'unreachable'
      continue
    }
    if (reply.full) fullReads.set(groupId, Date.now())
    const left = getShare(groupId, storage)?.pending ?? {}
    if (nextBatch(left, readCopy(groupId, share, storage), 0, until).settles.length === 0) {
      return 'synced'
    }
  }
}

async function syncAndReport(
  groupId: string,
  storage: Storage,
): Promise<ShareStatus | 'notShared'> {
  try {
    const status = await syncNow(groupId, storage)
    return status === 'notShared' ? status : setStatus(groupId, status, storage)
  } catch (e) {
    // Not the server's doing (a full localStorage), but a retry is the same remedy.
    console.error('[shared group] sync failed:', e)
    return setStatus(groupId, 'unreachable', storage)
  }
}

/** Sends this phone's changes of one group and takes in the others'. */
export function syncShare(
  groupId: string,
  storage: Storage = window.localStorage,
): Promise<ShareStatus | 'notShared'> {
  // One that hasn't started will send whatever is marked by then; a running one won't
  const planned = waiting.get(groupId)
  if (planned) return planned
  const sync = enqueue(() => {
    waiting.delete(groupId)
    return syncAndReport(groupId, storage)
  })
  waiting.set(groupId, sync)
  return sync
}

/** Makes the next sync read everything: another tab wrote, and it may be an older version of the app. */
export function requestFullReads(): void {
  fullReads.clear()
}

function startSharing(group: Group, storage: Storage): void {
  dropSharedFlag(group.id, storage)
  const share: GroupShare = {
    shareId: newToken(),
    joined: false,
    rev: 0,
    people: [getUsername() ?? ''],
    pending: {},
    places: {},
    uncounted: [],
    creating: true,
  }
  const { lists, ...copy } = readCopy(group.id, share, storage)
  // Cleared by a reset before the sharing: the others must not count them, nor give them back
  const uncounted = listsWithoutHours(lists, storage).map((l) => l.id)
  const at = Date.now()
  for (const key of toItems({ ...copy, lists, uncounted }).keys()) share.pending[key] = { at }
  putShare(group.id, { ...share, places: copy.places, uncounted }, storage)
  // Nothing to repair in a group that is all this phone's
  fullReads.set(group.id, at)
  notifyStorageChange()
  // Now marked as shared
  backupGroup(group.id, storage)
}

/**
 * The link's secret, for one person. Shares the group first if it isn't, and gives it only once
 * everything is on the server, so nobody opens half a group; cut off, the next call or sync goes on.
 * The same one is given until someone uses it, as a new one (`renew`) cancels it.
 */
export function inviteToGroup(
  groupId: string,
  { renew = false }: { renew?: boolean } = {},
  storage: Storage = window.localStorage,
): Promise<InviteResult> {
  return enqueue(async () => {
    const group = getGroupById(groupId, storage)
    if (!group) return 'noGroup'
    if (!getShare(groupId, storage)) startSharing(group, storage)
    const status = await syncAndReport(groupId, storage)
    if (status !== 'synced') return status === 'out' ? 'out' : 'unreachable'
    const share = getShare(groupId, storage)!
    if (share.invite && !renew) return { invite: share.invite }
    // First, as a new link whose answer is lost has cancelled the one here all the same
    if (share.invite) updateShare(groupId, ({ invite: _old, ...rest }) => rest, storage)
    const access = { shareId: share.shareId, key: getPhoneKey(storage) }
    const answer = await answerOf(newSharedGroupInvite(access))
    if (!answer) return 'unreachable'
    const invite = answer.value
    if (!invite) return 'out'
    updateShare(groupId, (s) => ({ ...s, invite }), storage)
    return { invite }
  })
}

/**
 * Opens a shared group by its link. Over a copy already here (from the backup, or after being out) the
 * server's items win, and what only this phone has is sent. Calls off a delete that waits.
 */
export function joinGroup(
  invite: string,
  storage: Storage = window.localStorage,
): Promise<JoinResult> {
  return enqueue(async () => {
    const answer = await answerOf(joinSharedGroupByInvite(getPhoneKey(storage), invite))
    if (!answer) return { status: 'unreachable' }
    const reply = answer.value
    if (reply.status !== 'joined' && reply.status !== 'alreadyIn') return { status: reply.status }

    const { status, shareId, groupId } = reply
    const isCallingOff = getShares(storage)[groupId]?.leaving !== undefined
    if (isCallingOff && !(await sendLastChanges(groupId, storage))) return { status: 'unreachable' }
    const old = getShares(storage)[groupId]
    if (!old || old.left || old.shareId !== shareId) {
      dropSharedFlag(groupId, storage)
      const share: GroupShare = {
        shareId,
        // A copy that is here without a link is from this username's own backup, which goes on keeping it
        joined: old ? old.joined : !getGroupById(groupId, storage),
        rev: 0,
        people: reply.people ?? [],
        pending: {},
        places: {},
        uncounted: [],
      }
      putShare(groupId, share, storage)
    }
    const nothingSent: Batch = { changes: [], settles: [] }
    let isTaken = false
    try {
      isTaken = takeReply(groupId, getShare(groupId, storage)!, nothingSent, reply, storage)
    } catch (e) {
      console.error('[shared group] join failed:', e)
    }
    if (!isTaken) {
      putShare(groupId, old ?? null, storage)
      notifyStorageChange()
      return { status: 'unreachable' }
    }
    fullReads.set(groupId, Date.now())
    setStatus(groupId, 'synced', storage)
    // The answer is from before this phone's last changes were sent
    if (isCallingOff) await syncAndReport(groupId, storage)
    return { status: isCallingOff ? 'joined' : status, groupId }
  })
}

/**
 * Deletes a group from this phone alone, at once; the others keep it, and the server is told when there
 * is a connection. Its lists and hours stay here, as when any group is deleted.
 */
export function leaveSharedGroup(groupId: string, storage: Storage = window.localStorage): void {
  const share = getShare(groupId, storage)
  if (share) {
    // Nobody else is in a group that was never created, so nothing of it is worth sending
    const pending = share.creating ? {} : share.pending
    const copy = readCopy(groupId, share, storage)
    const { invite: _invite, out: _out, ...rest } = share
    const leaving = markedPart(pending, copy)
    const next = { ...rest, people: [], pending, places: copy.places, left: true as const, leaving }
    // First, or the next sync would bring the group back
    putShare(groupId, next, storage)
    states.delete(groupId)
    fullReads.delete(groupId)
  }
  deleteGroup(groupId, storage)
  if (share) void finishLeaving(groupId, storage)
}

/** Sends what was changed here before the group was deleted; the answer's news are for nobody here. */
async function sendLastChanges(groupId: string, storage: Storage): Promise<'sent' | 'out' | null> {
  for (;;) {
    const share = getShares(storage)[groupId]
    if (!share?.leaving) return 'sent'
    const { shareId, rev, pending, places, uncounted, leaving } = share
    const copy = { ...leaving, places, uncounted }
    const { changes, settles } = nextBatch(pending, copy, Date.now(), Infinity)
    if (changes.length === 0) return 'sent'
    const access = { shareId, key: getPhoneKey(storage) }
    const answer = await answerOf(syncSharedGroup(access, rev, changes))
    if (!answer) return null
    if (!answer.value) return 'out'
    const now = getShares(storage)[groupId]
    if (now?.shareId !== shareId || !now.leaving) return 'sent' // another tab went on
    const left = { ...now.pending }
    for (const { key } of settles) delete left[key]
    putShare(groupId, { ...now, pending: left, leaving: markedPart(left, copy) }, storage)
  }
}

/** Tells the server about a group that was deleted here; false while it gives no answer. */
export function finishLeaving(
  groupId: string,
  storage: Storage = window.localStorage,
): Promise<boolean> {
  return enqueue(async () => {
    const share = getShares(storage)[groupId]
    if (!share?.leaving) return true
    const { shareId, joined } = share
    const sent = await sendLastChanges(groupId, storage)
    if (!sent) return false
    const access = { shareId, key: getPhoneKey(storage) }
    if (sent !== 'out' && !(await answerOf(leaveSharedGroupOnServer(access)))) return false
    const now = getShares(storage)[groupId]
    if (now?.shareId !== shareId || !now.leaving) return true // joined again in another tab
    const nothing = { rev: 0, people: [], pending: {}, places: {}, uncounted: [] }
    putShare(groupId, joined ? { shareId, joined, ...nothing, left: true } : null, storage)
    notifyStorageChange()
    return true
  })
}
