import { kvSharedGroup } from './cloudStorage'

/** The shared-group calls (docs/API.md, "Shared groups"). Each throws KvUnreachableError with no answer. */

export interface SharedGroupAccess {
  shareId: string
  key: string // the phone's own
}

export interface SentChange {
  key: string
  value?: Record<string, unknown>
  deleted?: true
  age: number // ms since it was made
}

export interface SharedGroupReply {
  rev: number
  full: boolean
  items: { key: string; value?: Record<string, unknown>; deleted?: boolean }[]
  people?: string[] // when the answer is full or they changed
}

export type SharedGroupJoinReply =
  | ({ status: 'joined' | 'alreadyIn'; shareId: string; groupId: string } & SharedGroupReply)
  | { status: 'used' | 'cancelled' | 'notFound' }

export async function createSharedGroup(access: SharedGroupAccess, groupId: string): Promise<void> {
  await kvSharedGroup('sharedGroupCreate', { ...access, groupId })
}

/** Null when this phone is not in the group. */
export async function newSharedGroupInvite(access: SharedGroupAccess): Promise<string | null> {
  const reply = await kvSharedGroup<{ invite: string }>('sharedGroupInvite', { ...access })
  return reply?.invite ?? null
}

export async function joinSharedGroupByInvite(
  key: string,
  invite: string,
): Promise<SharedGroupJoinReply> {
  return (await kvSharedGroup<SharedGroupJoinReply>('sharedGroupJoin', { key, invite }))!
}

/** Sends changes and reads what is new since a revision, or everything without one; null when this phone is not in the group. */
export function syncSharedGroup(
  access: SharedGroupAccess,
  since: number | undefined,
  changes: SentChange[],
): Promise<SharedGroupReply | null> {
  // An empty list is left out, so that asking for news costs the server one Redis command
  const hasChanges = changes.length > 0
  const body = { ...access, since, ...(hasChanges && { changes }) }
  return kvSharedGroup('sharedGroupSync', body, hasChanges)
}

/** Outlives the page, as the app may be closed right after the group was deleted. */
export async function leaveSharedGroupOnServer(access: SharedGroupAccess): Promise<void> {
  await kvSharedGroup('sharedGroupLeave', { ...access }, true)
}
