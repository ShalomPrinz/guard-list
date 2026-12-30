import type { Group, Member } from '../../../shared/types'
import { backupGroup, removeGroupBackup } from '../../../services/backup'
import { notifyStorageChange } from '../../../shared/store/store'
import { markGroupEdit } from '../../shared-group/storage/shares'
import { keepMessagesOf } from './birthdayMessages'

export const GROUPS_KEY = 'groups'

export function parseGroups(raw: string | null): Group[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as Group[]
    // Backfill: apply default role: 'warrior' for any member missing the field
    return parsed.map((g) => ({
      ...g,
      members: g.members.map((m) => ({ ...m, role: m.role ?? 'warrior' })),
    }))
  } catch {
    return []
  }
}

export function getGroups(storage: Storage = window.localStorage): Group[] {
  return parseGroups(storage.getItem(GROUPS_KEY))
}

export function saveGroups(groups: Group[], storage: Storage = window.localStorage): void {
  storage.setItem(GROUPS_KEY, JSON.stringify(groups))
  keepMessagesOf(groups, storage)
  notifyStorageChange()
}

export function getGroupById(
  id: string,
  storage: Storage = window.localStorage,
): Group | undefined {
  return getGroups(storage).find((g) => g.id === id)
}

export function upsertGroup(group: Group, storage: Storage = window.localStorage): void {
  const groups = getGroups(storage)
  const idx = groups.findIndex((g) => g.id === group.id)
  if (idx >= 0) {
    markGroupEdit(groups[idx], group, storage)
    groups[idx] = group
  } else {
    groups.push(group)
  }
  saveGroups(groups, storage)
  void backupGroup(group)
}

/**
 * Edits the group as it is saved now, never a copy a screen holds: someone who shares it may have
 * changed it meanwhile. Returns whether anything changed.
 */
export function updateGroup(
  id: string,
  edit: (group: Group) => Group,
  storage: Storage = window.localStorage,
): boolean {
  const group = getGroupById(id, storage)
  if (!group) return false
  const edited = edit(group)
  if (JSON.stringify(edited) === JSON.stringify(group)) return false
  upsertGroup(edited, storage)
  return true
}

/** Edits one member of a saved group; one who is no longer there stays out. */
export function updateMember(
  groupId: string,
  memberId: string,
  edit: (member: Member) => Member,
  storage: Storage = window.localStorage,
): boolean {
  return updateGroup(
    groupId,
    (g) => ({ ...g, members: g.members.map((m) => (m.id === memberId ? edit(m) : m)) }),
    storage,
  )
}

/** Deletes it on this phone; leaving a shared group is leaveSharedGroup(). */
export function deleteGroup(id: string, storage: Storage = window.localStorage): void {
  saveGroups(
    getGroups(storage).filter((g) => g.id !== id),
    storage,
  )
  void removeGroupBackup(id)
}
