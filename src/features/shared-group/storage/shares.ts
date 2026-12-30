import type { Group, GroupShare, Schedule } from '../../../shared/types'
import { getSchedules } from '../../schedule/storage/savedSchedules'
import { givePlace, groupChanges, listTime, type ItemChange } from '../logic/items'

// What this phone keeps about the groups it shares. None of it goes to the cloud backup: whoever types
// a username can read that, and the phone's key alone opens every group it is in.
export const SHARES_KEY = 'share:groups'
const PHONE_KEY = 'share:phoneKey'

type Shares = Record<string, GroupShare>

export function parseShares(raw: string | null): Shares {
  if (!raw) return {}
  try {
    return (JSON.parse(raw) as Shares | null) ?? {}
  } catch {
    return {}
  }
}

export function getShares(storage: Storage = window.localStorage): Shares {
  return parseShares(storage.getItem(SHARES_KEY))
}

/** The share of a group that is still shared here, or undefined. */
export function getShare(
  groupId: string,
  storage: Storage = window.localStorage,
): GroupShare | undefined {
  const share = getShares(storage)[groupId]
  return share?.left ? undefined : share
}

/** Saves without notifying; the caller notifies once all that belongs to the change is saved. */
export function putShare(groupId: string, share: GroupShare | null, storage: Storage): void {
  const { [groupId]: _old, ...others } = getShares(storage)
  storage.setItem(SHARES_KEY, JSON.stringify(share ? { ...others, [groupId]: share } : others))
}

/** 256 random bits as base64url, the form the server takes. */
export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

/** This phone's one secret, saved before its first use so that a call whose answer was lost can be repeated. */
export function getPhoneKey(storage: Storage = window.localStorage): string {
  let key = storage.getItem(PHONE_KEY)
  if (!key) {
    key = newToken()
    storage.setItem(PHONE_KEY, key)
  }
  return key
}

/** Puts the installed app in the groups its Safari shares, under the same key; the first sync reads each whole. */
export function putHandedShares(
  phoneKey: string,
  groups: [groupId: string, shareId: string, joined: boolean][],
  storage: Storage = window.localStorage,
): void {
  storage.setItem(PHONE_KEY, phoneKey)
  for (const [groupId, shareId, joined] of groups) {
    const nothing = { rev: 0, people: [], pending: {}, places: {}, uncounted: [] }
    putShare(groupId, { shareId, joined: joined !== false, ...nothing }, storage)
  }
}

/** Whether the group came to this phone by a link, so nothing of it may be backed up; also after it was deleted here. */
export function isJoinedGroup(groupId: string, storage: Storage = window.localStorage): boolean {
  return getShares(storage)[groupId]?.joined === true
}

/** The lists of the groups that came by a link. */
export function joinedListIds(storage: Storage = window.localStorage): Set<string> {
  const shares = getShares(storage)
  if (!Object.values(shares).some((s) => s.joined)) return new Set()
  const joined = getSchedules(storage).filter((l) => shares[l.groupId]?.joined)
  return new Set(joined.map((l) => l.id))
}

// ── Marking ───────────────────────────────────────────────────────────────────
// Every edit marks what it changed before saving it, and only what is marked is sent. So an older version
// of the app in another tab, which marks nothing, can't overwrite the group with the copy it holds.

function mark(
  groupId: string,
  changes: ItemChange[],
  storage: Storage,
  adjust: (share: GroupShare) => void = () => {},
): void {
  const share = getShare(groupId, storage)
  if (!share || changes.length === 0) return
  const pending = { ...share.pending }
  for (const { key, deleted } of changes) {
    // Always later than the change it replaces, which may be on its way to the server right now
    const at = Math.max(Date.now(), (pending[key]?.at ?? 0) + 1)
    pending[key] = deleted ? { at, deleted } : { at }
  }
  const next = { ...share, pending, places: { ...share.places } }
  adjust(next)
  putShare(groupId, next, storage)
}

export function markGroupEdit(before: Group, after: Group, storage: Storage): void {
  if (!getShare(after.id, storage)) return
  mark(after.id, groupChanges(before, after), storage, (share) => {
    const ids = new Set(after.members.map((m) => m.id))
    for (const { id } of before.members) if (!ids.has(id)) delete share.places[`member:${id}`]
    for (const { id } of after.members) givePlace(share.places, `member:${id}`)
  })
}

export function markListSaved(list: Schedule, storage: Storage): void {
  const key = `list:${list.id}`
  mark(list.groupId, [{ key }], storage, (share) => givePlace(share.places, key, listTime(list)))
}

export function markListDeleted({ groupId, id }: Schedule, storage: Storage): void {
  const changes: ItemChange[] = [`list:${id}`, `hours:${id}`].map((key) => ({ key, deleted: true }))
  mark(groupId, changes, storage, (share) => {
    delete share.places[`list:${id}`]
    share.uncounted = share.uncounted.filter((other) => other !== id)
  })
}

/** The hours of a list that was just saved count, also after a reset. */
export function markHoursCounted({ groupId, id }: Schedule, storage: Storage): void {
  mark(groupId, [{ key: `hours:${id}` }], storage, (share) => {
    share.uncounted = share.uncounted.filter((other) => other !== id)
  })
}

/** A statistics reset clears the hours of every list, for everyone who shares the group. */
export function markHoursReset(storage: Storage): void {
  const lists = getSchedules(storage)
  for (const groupId of Object.keys(getShares(storage))) {
    const ids = lists.filter((l) => l.groupId === groupId).map((l) => l.id)
    const changes = ids.map((id) => ({ key: `hours:${id}` }))
    mark(groupId, changes, storage, (share) => {
      share.uncounted = ids
    })
  }
}
