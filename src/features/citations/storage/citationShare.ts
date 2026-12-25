import type { SharingGroup } from '../../../shared/types'
import { notifyStorageChange } from '../../../shared/store/store'

// The sharing group of before the shared collection, kept until it has moved to one (collectionSync.ts).
export const SHARE_GROUP_KEY = 'share:group'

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

/** Removes what the old groups left on the phone and nothing reads: invitations and the log of deletes. */
export function removeOldSharingKeys(storage: Storage = window.localStorage): void {
  for (const key of ['share:groupInvitation', 'share:outgoingInvitation', 'share:deleteLog']) {
    storage.removeItem(key)
  }
}
