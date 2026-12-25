import type { SharedCollection } from '../../../shared/types'
import {
  createSharedCollection,
  joinSharedCollection,
  leaveSharedCollection,
  leaveSharingGroup,
  migrateSharingGroup,
  syncSharedCollection,
  type CollectionChanges,
  type CollectionReply,
} from '../../../services/sharing'
import { getUsername } from '../../../services/userStorage'
import { notifyStorageChange } from '../../../shared/store/store'
import {
  applyCollectionReply,
  firstBatch,
  hasChanges,
  isMine,
  pendingChanges,
} from '../logic/collection'
import {
  clearLocalGroup,
  clearLocalGroupInvitation,
  clearOutgoingInvitation,
  getLocalGroup,
} from './citationShare'
import { getCitations, saveCitations } from './citations'
import { clearCollection, getCollection, getCollectionData, saveCollection } from './collection'

/**
 * `unreachable`: no answer, the saved collection still shows. `notMember`: the server no longer
 * lists this user, nothing was removed here, and joining by the same token brings them back.
 */
export type CollectionSyncStatus = 'idle' | 'syncing' | 'synced' | 'unreachable' | 'notMember'

export type JoinCollectionResult =
  | 'joined'
  | 'alreadyHere'
  | 'otherCollection' // in another one: ask, then call again with switchOver
  | 'notFound'
  | 'unreachable'

const NO_CHANGES: CollectionChanges = { upserts: [], deletes: [] }

let status: CollectionSyncStatus = 'idle'
let queue: Promise<unknown> = Promise.resolve()
let runningSync: Promise<CollectionSyncStatus> | null = null

export function getCollectionSyncStatus(): CollectionSyncStatus {
  return status
}

function setStatus(next: CollectionSyncStatus): CollectionSyncStatus {
  status = next
  notifyStorageChange()
  return next
}

// One operation at a time, so a late answer never undoes a newer one and a sync never outlives a leave.
function enqueue<T>(run: () => Promise<T>): Promise<T> {
  const result = queue.then(run)
  queue = result.catch(() => undefined)
  return result
}

/** Null when the server gave no answer; the call's own answer is wrapped, as it may be null too. */
async function answerOf<T>(call: Promise<T>): Promise<{ value: T } | null> {
  try {
    return { value: await call }
  } catch {
    return null
  }
}

function takeReply(
  collection: SharedCollection,
  sent: CollectionChanges,
  reply: CollectionReply,
  storage: Storage,
): void {
  saveCollection(
    { ...collection, members: reply.members, syncedAt: Date.now() },
    applyCollectionReply(getCollectionData(storage), sent, reply.citations, getUsername()),
    storage,
  )
}

function clearOldGroup(storage: Storage): void {
  clearLocalGroup(storage)
  clearLocalGroupInvitation(storage)
  clearOutgoingInvitation(storage)
}

function pending(storage: Storage): CollectionChanges {
  const { citations, shared, deletedIds } = getCollectionData(storage)
  return pendingChanges(citations, shared, deletedIds, getUsername())
}

async function sendAndRefresh(storage: Storage): Promise<CollectionSyncStatus> {
  const attempted = new Set<string>()
  const untried = (changes: CollectionChanges): CollectionChanges => ({
    upserts: changes.upserts.filter((u) => !attempted.has(JSON.stringify(u))),
    deletes: changes.deletes.filter((id) => !attempted.has(id)),
  })
  let left = pending(storage)
  // At least one call, to read; more while changes are left, those made during a call included.
  do {
    const collection = getCollection(storage)
    if (!collection) return 'idle'
    const batch = firstBatch(left)
    const answer = await answerOf(syncSharedCollection(collection.token, batch))
    if (!answer) return 'unreachable'
    if (!answer.value) return 'notMember'
    takeReply(collection, batch, answer.value, storage)
    // Each change goes out once per sync, so one the server doesn't keep can't loop.
    for (const upsert of batch.upserts) attempted.add(JSON.stringify(upsert))
    for (const id of batch.deletes) attempted.add(id)
    left = untried(pending(storage))
  } while (hasChanges(left))
  return 'synced'
}

// Moves the old sharing group to its one collection. Nothing is copied here: the next sync sends the user's citations.
async function moveOldGroup(storage: Storage): Promise<'moved' | 'noGroup' | 'unreachable'> {
  const group = getLocalGroup(storage)
  if (!group) return 'noGroup'
  const answer = await answerOf(migrateSharingGroup(group.groupId))
  if (!answer) return 'unreachable'
  const token = answer.value
  clearOldGroup(storage)
  // The server doesn't have this user in the group (they removed their backup), so there is nothing to move.
  if (!token) return 'noGroup'
  saveCollection(
    { token, members: group.members, syncedAt: null, groupId: group.groupId },
    getCollectionData(storage),
    storage,
  )
  return 'moved'
}

async function leaveNow(storage: Storage): Promise<'left' | 'unreachable'> {
  const collection = getCollection(storage)
  if (!collection) return 'left'
  // Changes still waiting go out first: after leaving, the collection can't be changed from here.
  if (hasChanges(pending(storage)) && (await sendAndRefresh(storage)) === 'unreachable') {
    return 'unreachable'
  }
  if (!(await answerOf(leaveSharedCollection(collection.token)))) return 'unreachable'
  // Out of the old group as well, or a restore from the backup would bring its membership back.
  if (collection.groupId) await leaveSharingGroup(collection.groupId)
  const username = getUsername()
  clearCollection(storage)
  clearOldGroup(storage)
  saveCitations(
    getCitations(storage).filter((c) => isMine(c, username)),
    storage,
  )
  return 'left'
}

/** Moves an old sharing group if there is one, then sends this phone's changes and refreshes the collection. */
export function syncCollection(
  storage: Storage = window.localStorage,
): Promise<CollectionSyncStatus> {
  runningSync ??= enqueue(async () => {
    try {
      if (!getCollection(storage) && !getLocalGroup(storage)) return setStatus('idle')
      setStatus('syncing')
      if (!getCollection(storage) && (await moveOldGroup(storage)) === 'unreachable') {
        return setStatus('unreachable')
      }
      return setStatus(await sendAndRefresh(storage))
    } catch (e) {
      // Not the server's doing (a full localStorage), but a retry is the same remedy.
      console.error('[collection] sync failed:', e)
      return setStatus('unreachable')
    } finally {
      runningSync = null
    }
  })
  return runningSync
}

/** Starts a collection to share; keeps the one the user is in, or their old group's, if there is one. */
export function createCollection(
  storage: Storage = window.localStorage,
): Promise<'created' | 'unreachable'> {
  return enqueue(async () => {
    if (getCollection(storage)) return 'created'
    const moved = await moveOldGroup(storage)
    if (moved !== 'noGroup') return moved === 'moved' ? 'created' : 'unreachable'
    const answer = await answerOf(createSharedCollection())
    if (!answer) return 'unreachable'
    const members = [getUsername() ?? '']
    takeReply(
      { token: answer.value, members, syncedAt: null },
      NO_CHANGES,
      { citations: [], members },
      storage,
    )
    return 'created'
  })
}

/** Joins by a link's token. Someone in another collection leaves it only with `switchOver`, once the new one is open. */
export function joinCollection(
  token: string,
  { switchOver = false }: { switchOver?: boolean } = {},
  storage: Storage = window.localStorage,
): Promise<JoinCollectionResult> {
  return enqueue(async () => {
    if (!getCollection(storage) && (await moveOldGroup(storage)) === 'unreachable') {
      return 'unreachable'
    }
    const current = getCollection(storage)
    const isHere = current?.token === token
    if (current && !isHere && !switchOver) return 'otherCollection'

    const answer = await answerOf(joinSharedCollection(token))
    if (!answer) return 'unreachable'
    if (!answer.value) return 'notFound'
    if (current && !isHere && (await leaveNow(storage)) === 'unreachable') return 'unreachable'
    takeReply(
      isHere ? current : { token, members: [], syncedAt: null },
      NO_CHANGES,
      answer.value,
      storage,
    )
    setStatus('synced')
    return isHere ? 'alreadyHere' : 'joined'
  })
}

/** Leaves for good only when the server took it. The user's citations stay in the collection and on this phone. */
export function leaveCollection(
  storage: Storage = window.localStorage,
): Promise<'left' | 'unreachable'> {
  return enqueue(async () => {
    const result = await leaveNow(storage)
    if (result === 'left') setStatus('idle')
    return result
  })
}
