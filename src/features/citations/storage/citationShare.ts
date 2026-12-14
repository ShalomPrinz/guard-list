import type { SharingGroup, GroupInvitation, Citation } from '../../../shared/types'
import {
  backupDeleteLog,
  clearAcceptNotification,
  clearRejectionNotification,
  createSharingGroup,
  declineOwnGroupInvitation,
  getSharingGroupMembers,
  joinSharingGroup,
  leaveSharingGroup,
  notifyInvitationAccepted,
  notifyInvitationRejected,
  readAcceptNotification,
  readGroupMemberCitations,
  readOwnGroupInvitation,
  readRejectionNotification,
  removeDeleteLogBackup,
  inviteToSharingGroup,
} from '../../../services/sharing'
import { getUsername } from '../../../services/userStorage'
import { getCitations, upsertCitation, deleteCitationSilent } from './citations'
import { notifyStorageChange } from '../../../shared/store/store'

export const SHARE_GROUP_KEY = 'share:group'
export const SHARE_GROUP_INVITATION_KEY = 'share:groupInvitation'
export const SHARE_OUTGOING_INVITATION_KEY = 'share:outgoingInvitation'
const KEY_DELETE_LOG = 'share:deleteLog'

// ─── share:group ─────────────────────────────────────────────────────────────

export function parseLocalGroup(raw: string | null): SharingGroup | null {
  if (!raw) return null
  try {
    return JSON.parse(raw) as SharingGroup
  } catch {
    return null
  }
}

export function getLocalGroup(storage: Storage = window.localStorage): SharingGroup | null {
  return parseLocalGroup(storage.getItem(SHARE_GROUP_KEY))
}

export function setLocalGroup(group: SharingGroup, storage: Storage = window.localStorage): void {
  storage.setItem(SHARE_GROUP_KEY, JSON.stringify(group))
  notifyStorageChange()
}

/** Clears local group state only — does NOT call KV. Group leave is done via leaveSharingGroup(). */
export function clearLocalGroup(storage: Storage = window.localStorage): void {
  storage.removeItem(SHARE_GROUP_KEY)
  notifyStorageChange()
}

// ─── share:groupInvitation ───────────────────────────────────────────────────

export function parseLocalGroupInvitation(raw: string | null): GroupInvitation | null {
  if (!raw) return null
  try {
    return JSON.parse(raw) as GroupInvitation
  } catch {
    return null
  }
}

export function getLocalGroupInvitation(
  storage: Storage = window.localStorage,
): GroupInvitation | null {
  return parseLocalGroupInvitation(storage.getItem(SHARE_GROUP_INVITATION_KEY))
}

export function setLocalGroupInvitation(
  inv: GroupInvitation,
  storage: Storage = window.localStorage,
): void {
  storage.setItem(SHARE_GROUP_INVITATION_KEY, JSON.stringify(inv))
  notifyStorageChange()
}

export function clearLocalGroupInvitation(storage: Storage = window.localStorage): void {
  storage.removeItem(SHARE_GROUP_INVITATION_KEY)
  notifyStorageChange()
}

// ─── share:outgoingInvitation ─────────────────────────────────────────────────

export function parseOutgoingInvitation(
  raw: string | null,
): { toUsername: string; groupId: string; sentAt: number } | null {
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function getOutgoingInvitation(
  storage: Storage = window.localStorage,
): { toUsername: string; groupId: string; sentAt: number } | null {
  return parseOutgoingInvitation(storage.getItem(SHARE_OUTGOING_INVITATION_KEY))
}

export function setOutgoingInvitation(
  inv: { toUsername: string; groupId: string; sentAt: number },
  storage: Storage = window.localStorage,
): void {
  storage.setItem(SHARE_OUTGOING_INVITATION_KEY, JSON.stringify(inv))
  notifyStorageChange()
}

export function clearOutgoingInvitation(storage: Storage = window.localStorage): void {
  storage.removeItem(SHARE_OUTGOING_INVITATION_KEY)
  notifyStorageChange()
}

// ─── share:deleteLog ──────────────────────────────────────────────────────────

export function getDeleteLog(storage: Storage = window.localStorage): string[] {
  const raw = storage.getItem(KEY_DELETE_LOG)
  if (!raw) return []
  try {
    return JSON.parse(raw) as string[]
  } catch {
    return []
  }
}

export function appendToDeleteLog(
  citationId: string,
  storage: Storage = window.localStorage,
): void {
  const log = getDeleteLog(storage)
  const updated = [...log, citationId]
  storage.setItem(KEY_DELETE_LOG, JSON.stringify(updated))
  notifyStorageChange()
  void backupDeleteLog(updated)
}

export function clearDeleteLog(storage: Storage = window.localStorage): void {
  storage.removeItem(KEY_DELETE_LOG)
  notifyStorageChange()
  void removeDeleteLogBackup()
}

// ─── Member citation merge ────────────────────────────────────────────────────

/** Adds a group member's new citations and applies their delete log; a member's stale copy of a citation this user deleted is never pulled back. */
export function mergeMemberCitations(
  member: { citations: Citation[]; deleteLog: string[] },
  storage: Storage = window.localStorage,
): void {
  const deletedHere = new Set(getDeleteLog(storage))
  const localIds = new Set(getCitations(storage).map((c) => c.id))
  for (const citation of member.citations) {
    if (!localIds.has(citation.id) && !deletedHere.has(citation.id)) {
      upsertCitation(citation, storage)
    }
  }
  const updatedIds = new Set(getCitations(storage).map((c) => c.id))
  for (const deletedId of member.deleteLog) {
    if (updatedIds.has(deletedId)) deleteCitationSilent(deletedId, storage)
  }
}

// ─── Group operations ─────────────────────────────────────────────────────────

export async function sendGroupInvitation(
  targetUsername: string,
  storage: Storage = window.localStorage,
): Promise<
  | 'sent'
  | 'already_have_outgoing'
  | 'target_has_pending'
  | 'own_namespace'
  | 'target_not_found'
  | 'target_in_group'
  | 'error'
> {
  if (getOutgoingInvitation(storage) !== null) return 'already_have_outgoing'

  const currentUser = getUsername()
  if (!currentUser) return 'error'

  const normalized = targetUsername.toLowerCase()
  if (normalized === currentUser.toLowerCase()) return 'own_namespace'

  // If no group yet, create one — track whether it was freshly created so we can
  // roll it back if the invite fails (avoids leaving a dangling solo group in KV).
  let groupId: string
  const existing = getLocalGroup(storage)
  const freshlyCreated = existing === null
  if (existing !== null) {
    groupId = existing.groupId
  } else {
    const created = await createSharingGroup()
    if (!created) return 'error'
    groupId = created.groupId
    setLocalGroup({ groupId, members: [currentUser], joinedAt: Date.now() }, storage)
  }

  const sentAt = Date.now()
  const result = await inviteToSharingGroup(normalized, {
    groupId,
    fromUsername: currentUser,
    sentAt,
  })

  if (result !== 'ok') {
    // Invite failed — roll back the group creation so we don't leave a solo group
    // dangling in KV. Only roll back if we created it in this call; if a group
    // already existed before, leave it untouched.
    if (freshlyCreated) {
      clearLocalGroup(storage)
      void leaveSharingGroup(groupId)
    }
    if (result === 'target_not_found') return 'target_not_found'
    if (result === 'target_in_group') return 'target_in_group'
    if (result === 'already_pending') return 'target_has_pending'
    return 'error'
  }

  setOutgoingInvitation({ toUsername: normalized, groupId, sentAt }, storage)
  return 'sent'
}

export async function acceptGroupInvitation(
  invitation: GroupInvitation,
  storage: Storage = window.localStorage,
): Promise<'ok' | 'cancelled' | 'error'> {
  const currentUser = getUsername()
  if (!currentUser) return 'error'

  const kvInvitation = await readOwnGroupInvitation()
  if (kvInvitation === null) {
    clearLocalGroupInvitation(storage)
    return 'cancelled'
  }

  const joinResult = await joinSharingGroup(invitation.groupId)
  if (joinResult !== 'ok') return 'error'

  const members = await getSharingGroupMembers(invitation.groupId)
  if (members !== null) {
    setLocalGroup({ groupId: invitation.groupId, members, joinedAt: Date.now() }, storage)
  }

  clearLocalGroupInvitation(storage)
  // Delete the KV invitation key so loadSharingCenterUpdates doesn't re-add it
  await declineOwnGroupInvitation()

  void notifyInvitationAccepted(invitation.fromUsername, {
    byUsername: currentUser,
    groupId: invitation.groupId,
    at: Date.now(),
  })

  // Initial citation pull from all other group members
  const otherMembers = (members ?? []).filter((m) => m !== currentUser)
  for (const member of otherMembers) {
    try {
      const result = await readGroupMemberCitations(member)
      if (result !== null) mergeMemberCitations(result, storage)
    } catch {
      /* silent */
    }
  }

  return 'ok'
}

export async function declineGroupInvitation(
  invitation: GroupInvitation,
  storage: Storage = window.localStorage,
): Promise<void> {
  const currentUser = getUsername()
  clearLocalGroupInvitation(storage)
  if (!currentUser) return
  try {
    // Delete the invitation key server-side to prevent re-appearance on next load
    await declineOwnGroupInvitation()
    // Notify the inviter of the rejection
    void notifyInvitationRejected(invitation.fromUsername, {
      byUsername: currentUser,
      groupId: invitation.groupId,
      at: Date.now(),
    })
  } catch {
    /* silent */
  }
}

// ─── Sharing Center on-demand refresh ────────────────────────────────────────

export async function loadSharingCenterUpdates(storage: Storage = window.localStorage): Promise<{
  acceptedBy?: string
  rejectedBy?: string
  freshMembers?: string[]
  invitationCancelledBy?: string
  autoLeftLoneGroup?: true
}> {
  const result: {
    acceptedBy?: string
    rejectedBy?: string
    freshMembers?: string[]
    invitationCancelledBy?: string
    autoLeftLoneGroup?: true
  } = {}

  try {
    const acceptNotif = await readAcceptNotification()
    if (acceptNotif !== null) {
      const freshMembers = await getSharingGroupMembers(acceptNotif.groupId)
      const existing = getLocalGroup(storage)
      if (freshMembers !== null) {
        setLocalGroup(
          {
            groupId: acceptNotif.groupId,
            members: freshMembers,
            joinedAt: existing?.joinedAt ?? Date.now(),
          },
          storage,
        )
        result.freshMembers = freshMembers
      }
      clearOutgoingInvitation(storage)
      await clearAcceptNotification()
      result.acceptedBy = acceptNotif.byUsername
    }
  } catch {
    /* silent */
  }

  try {
    const rejectNotif = await readRejectionNotification()
    if (rejectNotif !== null) {
      clearOutgoingInvitation(storage)
      await clearRejectionNotification()
      result.rejectedBy = rejectNotif.byUsername
    }
  } catch {
    /* silent */
  }

  try {
    const existingLocal = getLocalGroupInvitation(storage)
    const remoteInvitation = await readOwnGroupInvitation()
    if (existingLocal === null && remoteInvitation !== null) {
      // Invitation arrived — save locally so the UI can render it
      setLocalGroupInvitation(remoteInvitation, storage)
    } else if (existingLocal !== null && remoteInvitation === null) {
      // Invitation was cancelled by the inviter while we weren't looking
      const cancelledBy = existingLocal.fromUsername
      clearLocalGroupInvitation(storage)
      result.invitationCancelledBy = cancelledBy
    }
  } catch {
    /* silent */
  }

  try {
    const group = getLocalGroup(storage)
    if (group !== null) {
      const freshMembers = await getSharingGroupMembers(group.groupId)
      if (freshMembers !== null) {
        const currentUser = getUsername() ?? ''
        const othersExist = freshMembers.some((m) => m !== currentUser)
        // An inviter waits alone in the group they made until the invitee answers.
        const awaitingInvitee = getOutgoingInvitation(storage)?.groupId === group.groupId
        if (!othersExist && !awaitingInvitee) {
          await leaveGroup(storage)
          result.autoLeftLoneGroup = true
          return result
        }
        setLocalGroup({ ...group, members: freshMembers }, storage)
        result.freshMembers = freshMembers
      }
    }
  } catch {
    /* silent */
  }

  return result
}

export async function leaveGroup(storage: Storage = window.localStorage): Promise<void> {
  const group = getLocalGroup(storage)
  if (!group) return

  await leaveSharingGroup(group.groupId)

  // Remove citations owned by other group members
  const currentUser = getUsername()
  const citations = getCitations(storage)
  for (const citation of citations) {
    if (citation.createdByUsername !== undefined && citation.createdByUsername !== currentUser) {
      deleteCitationSilent(citation.id, storage)
    }
  }

  clearLocalGroup(storage)
  clearDeleteLog(storage)
  clearOutgoingInvitation(storage)
}
