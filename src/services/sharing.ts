import type { GroupInvitation, GuestCitationSubmission } from '../shared/types'
import {
  type CollectionChanges,
  type CollectionReply,
  KV_SCREEN_TIMEOUT_MS,
  kvCollectionCreate,
  kvCollectionJoin,
  kvCollectionLeave,
  kvCollectionMigrate,
  kvCollectionSync,
  kvCrossReadGroupMember,
  kvCrossSet,
  kvDel,
  kvDeleteGuestCitation,
  kvGet,
  kvGroupCreate,
  kvGroupGetMembers,
  kvGroupJoin,
  kvGroupLeave,
  kvInvitationCancel,
  kvInvitationDecline,
  kvListGuestCitationsLatest,
  kvMGet,
  kvSet,
} from './cloudStorage'

/** Citation-sharing KV calls: shared collections, group membership, invitations, cross-user reads, guest inbox. */

export type { CollectionChanges, CollectionReply }

export type CrossSetResult = Awaited<ReturnType<typeof kvCrossSet>>

export interface AcceptNotification {
  byUsername: string
  groupId: string
  at: number
}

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

// Sharing group
export function createSharingGroup(): Promise<{ groupId: string } | null> {
  return kvGroupCreate()
}

export function joinSharingGroup(groupId: string): Promise<'ok' | 'error'> {
  return kvGroupJoin(groupId)
}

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

export function readGroupMemberCitations(partnerUsername: string) {
  return kvCrossReadGroupMember(partnerUsername)
}

// Invitations and their notifications
export function inviteToSharingGroup(
  targetUsername: string,
  invitation: GroupInvitation,
): Promise<CrossSetResult> {
  return kvCrossSet(targetUsername, 'share:groupInvitation', invitation)
}

export function notifyInvitationAccepted(
  targetUsername: string,
  notification: AcceptNotification,
): Promise<CrossSetResult> {
  return kvCrossSet(targetUsername, 'share:acceptNotification', notification)
}

export function notifyInvitationRejected(
  targetUsername: string,
  notification: AcceptNotification,
): Promise<CrossSetResult> {
  return kvCrossSet(targetUsername, 'share:rejectionNotification', notification)
}

export interface SharingInbox {
  invitation: GroupInvitation | null
  accepted: AcceptNotification | null
  rejected: AcceptNotification | null
}

/** Everything other users left for this one, in one request; throws KvUnreachableError with no answer. */
export async function readSharingInbox(): Promise<SharingInbox> {
  const [invitation, accepted, rejected] = await kvMGet<GroupInvitation | AcceptNotification>(
    ['share:groupInvitation', 'share:acceptNotification', 'share:rejectionNotification'],
    KV_SCREEN_TIMEOUT_MS,
  )
  return {
    invitation: invitation as GroupInvitation | null,
    accepted: accepted as AcceptNotification | null,
    rejected: rejected as AcceptNotification | null,
  }
}

export function clearAcceptNotification(): Promise<boolean> {
  return kvDel('share:acceptNotification')
}

export function clearRejectionNotification(): Promise<boolean> {
  return kvDel('share:rejectionNotification')
}

/** Deletes the caller's own pending invitation (decline, or consumed on accept). */
export function declineOwnGroupInvitation(): Promise<void> {
  return kvInvitationDecline()
}

/** Cancels an invitation the caller sent to targetUsername. */
export function cancelSentInvitation(targetUsername: string): Promise<void> {
  return kvInvitationCancel(targetUsername)
}

// Delete log (citation ids deleted while in a group)
export function backupDeleteLog(ids: string[]): Promise<boolean> {
  return kvSet('share:deleteLog', ids)
}

export function removeDeleteLogBackup(): Promise<boolean> {
  return kvDel('share:deleteLog')
}

// Guest citation inbox
export function listLatestGuestCitations(limit?: number): Promise<GuestCitationSubmission[]> {
  return kvListGuestCitationsLatest(limit)
}

export function deleteGuestCitation(id: string): Promise<void> {
  return kvDeleteGuestCitation(id)
}
