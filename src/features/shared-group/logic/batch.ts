import type { PendingChange } from '../../../shared/types'
import { itemValue, type GroupCopy, type ItemValue } from './items'

// The server's limits: 200 changes a call, and 64 KB for the whole request
const MAX_CHANGES = 200
const MAX_BYTES = 60_000
const ITEM_KEY = /^(group|[a-z]{1,16}:[\w.-]{1,128})$/

interface Change {
  key: string
  value?: ItemValue
  deleted?: true
  age: number
}

export interface Batch {
  changes: Change[]
  /** The marks this batch settles once it is answered, unless the item changes again meanwhile. */
  settles: { key: string; at: number }[]
}

const byteLength = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length

/** The part of a copy that its marks need, to send them once the group is gone from the phone. */
export function markedPart(
  pending: Record<string, PendingChange>,
  { group, lists }: GroupCopy,
): Pick<GroupCopy, 'group' | 'lists'> {
  const ids = Object.keys(pending).map((key) => /^(?:list|hours):(.*)$/.exec(key)?.[1])
  return {
    group: ids.includes(undefined) ? group : null,
    lists: lists.filter((l) => ids.includes(l.id)),
  }
}

/**
 * The next changes to send, oldest mark first, so a person always gets there before their details. Marks
 * made after `until` wait for the next sync. What the server would refuse is skipped, so that it can't
 * hold back the rest; it stays marked.
 */
export function nextBatch(
  pending: Record<string, PendingChange>,
  copy: GroupCopy,
  now: number,
  until: number,
): Batch {
  const batch: Batch = { changes: [], settles: [] }
  let bytes = 0
  for (const [key, { at, deleted }] of Object.entries(pending)) {
    if (at > until || !ITEM_KEY.test(key)) continue
    const value = deleted ? null : itemValue(key, copy)
    if (value || deleted) {
      const age = Math.max(0, now - at)
      const change: Change = value ? { key, value, age } : { key, deleted: true, age }
      const size = byteLength(change) + 1
      if (size > MAX_BYTES) continue
      if (batch.changes.length === MAX_CHANGES || bytes + size > MAX_BYTES) break
      bytes += size
      batch.changes.push(change)
    }
    // With neither, the person or list is gone from here, and the mark has nothing left to say
    batch.settles.push({ key, at })
  }
  return batch
}
