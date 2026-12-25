import type { Citation } from '../../../shared/types'
import type { CollectionChanges, CollectionReply } from '../../../services/sharing'

// The server's limits (docs/API.md). The byte limit stays under its 64 KB body, leaving room for the envelope.
const MAX_CHANGES = 500
const MAX_BATCH_BYTES = 60_000
const MAX_ID = 128
const MAX_TEXT = 2000
const MAX_AUTHOR = 120

const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/

export function isCollectionToken(value: unknown): value is string {
  return typeof value === 'string' && TOKEN_RE.test(value)
}

/** The token sits after the `#`, which browsers never send, so it stays out of server logs. */
export function joinLinkUrl(origin: string, token: string): string {
  return `${origin}/join#${token}`
}

export function tokenFromJoinHash(hash: string): string | null {
  const token = hash.replace(/^#/, '')
  return isCollectionToken(token) ? token : null
}

/** The server lowercases usernames, so compare them that way. */
export function isSameUser(a: string, b: string): boolean {
  const normalize = (name: string) => name.trim().toLowerCase()
  return normalize(a) === normalize(b)
}

/** A citation with no creator is the user's own. */
export function isMine(citation: { createdByUsername?: string }, username: string | null): boolean {
  return !citation.createdByUsername || isSameUser(citation.createdByUsername, username ?? '')
}

/** Whether the server would take it: one it refuses fails the whole batch, so such a citation stays on the phone. */
export function isShareable({ id, text, author }: Citation): boolean {
  return (
    !!id &&
    id.length <= MAX_ID &&
    !!text &&
    text.length <= MAX_TEXT &&
    typeof author === 'string' &&
    author.length <= MAX_AUTHOR
  )
}

interface Content {
  text: string
  author: string
}

const sameContent = (a: Content, b: Content) => a.text === b.text && a.author === b.author

/**
 * What the server doesn't have yet, given its last answer (`shared`). A citation the server holds
 * under someone else's name is left out: it would be refused every time.
 */
export function pendingChanges(
  citations: Citation[],
  shared: Citation[],
  deletedIds: string[],
  username: string | null,
): CollectionChanges {
  const held = new Map(shared.map((c) => [c.id, c]))
  const localIds = new Set(citations.map((c) => c.id))
  return {
    upserts: citations
      .filter((c) => {
        if (!isMine(c, username) || !isShareable(c)) return false
        const onServer = held.get(c.id)
        return !onServer || (isMine(onServer, username) && !sameContent(onServer, c))
      })
      .map(({ id, text, author }) => ({ id, text, author })),
    deletes: deletedIds.filter((id) => !localIds.has(id)),
  }
}

export function hasChanges({ upserts, deletes }: CollectionChanges): boolean {
  return upserts.length > 0 || deletes.length > 0
}

/** The first changes that fit one call; deletes go first. */
export function firstBatch({ upserts, deletes }: CollectionChanges): CollectionChanges {
  const batch: CollectionChanges = { upserts: [], deletes: [] }
  const encoder = new TextEncoder()
  let bytes = 0
  const fits = (item: unknown) => {
    bytes += encoder.encode(JSON.stringify(item)).length + 1
    return bytes <= MAX_BATCH_BYTES && batch.upserts.length + batch.deletes.length < MAX_CHANGES
  }
  for (const id of deletes) {
    if (!fits(id)) return batch
    batch.deletes.push(id)
  }
  for (const upsert of upserts) {
    if (!fits(upsert)) return batch
    batch.upserts.push(upsert)
  }
  return batch
}

export interface CollectionData {
  citations: Citation[] // the user's own list
  shared: Citation[] // the server's last answer, with this phone's usedInListIds
  deletedIds: string[] // own citations deleted here and not yet on the server
}

/**
 * Takes in a server answer. The user's own citations are only ever added or updated, never removed:
 * one missing from the answer stays and is sent again.
 */
export function applyCollectionReply(
  { citations, shared, deletedIds }: CollectionData,
  sent: CollectionChanges,
  { citations: reply, members }: CollectionReply,
  username: string | null,
): CollectionData {
  const remote = new Map(reply.map((c) => [c.id, c]))
  // What the server had from this phone before the reply; a citation that differs was edited since.
  const known = new Map<string, Content>(shared.map((c) => [c.id, c]))
  for (const upsert of sent.upserts) known.set(upsert.id, upsert)
  const usage = new Map([...citations, ...shared].map((c) => [c.id, c.usedInListIds ?? []]))
  // Copies left by an old sharing group go once their creator's own phone has sent its list; citations
  // alone don't show that, as the server can hold some of a creator's from their backup.
  const movedCreators = new Set(
    reply.map((c) => c.createdByUsername).filter((name) => members.includes(name)),
  )

  const nextDeleted = deletedIds.filter((id) => !sent.deletes.includes(id))
  const nextCitations = citations
    .filter(
      (c) =>
        isMine(c, username) ||
        !(remote.has(c.id) || movedCreators.has(c.createdByUsername!.trim().toLowerCase())),
    )
    .map((c) => {
      const onServer = remote.get(c.id)
      const base = known.get(c.id)
      const editedElsewhere =
        isMine(c, username) &&
        onServer &&
        isMine(onServer, username) &&
        base &&
        sameContent(base, c) &&
        !sameContent(onServer, c)
      return editedElsewhere ? { ...c, text: onServer.text, author: onServer.author } : c
    })

  const localIds = new Set(citations.map((c) => c.id))
  for (const c of reply) {
    if (isMine(c, username) && !localIds.has(c.id) && !nextDeleted.includes(c.id)) {
      nextCitations.push({
        ...c,
        usedInListIds: usage.get(c.id) ?? [],
        createdByUsername: username ?? undefined,
      })
    }
  }

  return {
    citations: nextCitations,
    shared: reply.map((c) => ({ ...c, usedInListIds: usage.get(c.id) ?? [] })),
    deletedIds: nextDeleted,
  }
}

/** The user's own list plus the others' shared citations; one the user also holds appears once, as theirs. */
export function withOthersCitations(
  citations: Citation[],
  shared: Citation[],
  username: string | null,
): Citation[] {
  const localIds = new Set(citations.map((c) => c.id))
  return [...citations, ...shared.filter((c) => !isMine(c, username) && !localIds.has(c.id))]
}
