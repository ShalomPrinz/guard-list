import type { GuestCitationSubmission } from '../shared/types'
import { answeredGuestCitations, removeGuestCitation } from './backup'
import {
  type CollectionChanges,
  type CollectionReply,
  kvCollectionCreate,
  kvCollectionJoin,
  kvCollectionLeave,
  kvCollectionMigrate,
  kvCollectionSync,
  kvGet,
  kvGroupGetMembers,
  kvGroupLeave,
  kvListGuestCitationsLatest,
} from './cloudStorage'

/** Citation-sharing KV calls: shared collections, the old sharing groups that move to them, guest inbox. */

export type { CollectionChanges, CollectionReply }

// Shared collection: each throws KvUnreachableError with no answer

export function createSharedCollection(): Promise<string> {
  return kvCollectionCreate()
}

/** Null when the link's token opens nothing. */
export function joinSharedCollection(token: string): Promise<CollectionReply | null> {
  return kvCollectionJoin(token)
}

/** Null when this user is not a member. */
export function syncSharedCollection(
  token: string,
  changes: CollectionChanges,
): Promise<CollectionReply | null> {
  return kvCollectionSync(token, changes)
}

export function leaveSharedCollection(token: string): Promise<void> {
  return kvCollectionLeave(token)
}

/** The collection token of an old sharing group; null when the server no longer has this user in it. */
export function migrateSharingGroup(groupId: string): Promise<string | null> {
  return kvCollectionMigrate(groupId)
}

// The old sharing group, until it has moved to its collection
export function leaveSharingGroup(groupId: string): Promise<'ok' | 'error'> {
  return kvGroupLeave(groupId)
}

export function getSharingGroupMembers(groupId: string): Promise<string[] | null> {
  return kvGroupGetMembers(groupId)
}

/** The group id the server holds for this user, or null. */
export function getCloudGroupId(): Promise<string | null> {
  return kvGet<string>('share:groupId')
}

// Guest citation inbox
export async function listLatestGuestCitations(limit?: number): Promise<GuestCitationSubmission[]> {
  // Before the read, as the deletion may be sent and leave the queue during it
  const answered = answeredGuestCitations()
  return (await kvListGuestCitationsLatest(limit)).filter((s) => !answered.has(s.id))
}

export function deleteGuestCitation(id: string): void {
  removeGuestCitation(id)
}
