import type { Citation, SharedCollection } from '../../../shared/types'
import { getUsername } from '../../../services/userStorage'
import { notifyStorageChange } from '../../../shared/store/store'
import { isCollectionToken, withOthersCitations, type CollectionData } from '../logic/collection'
import { CITATIONS_KEY, getCitations } from './citations'

// The shared collection as saved on this phone. None of it goes to the cloud backup: anyone who
// declares the username can read that, and the token alone opens the collection.
export const COLLECTION_KEY = 'share:collection'
export const COLLECTION_CITATIONS_KEY = 'share:collectionCitations'
export const COLLECTION_DELETES_KEY = 'share:collectionDeletes'

function parseList<T>(raw: string | null): T[] {
  if (!raw) return []
  try {
    return JSON.parse(raw) as T[]
  } catch {
    return []
  }
}

export function parseCollection(raw: string | null): SharedCollection | null {
  if (!raw) return null
  try {
    const collection = JSON.parse(raw) as SharedCollection | null
    return isCollectionToken(collection?.token) ? collection : null
  } catch {
    return null
  }
}

export function getCollection(storage: Storage = window.localStorage): SharedCollection | null {
  return parseCollection(storage.getItem(COLLECTION_KEY))
}

export const parseCollectionCitations = (raw: string | null) => parseList<Citation>(raw)
export const parseCollectionDeletes = (raw: string | null) => parseList<string>(raw)

/** The server's last answer, the user's own citations included, with this phone's usedInListIds. */
export function getCollectionCitations(storage: Storage = window.localStorage): Citation[] {
  return parseCollectionCitations(storage.getItem(COLLECTION_CITATIONS_KEY))
}

export function getCollectionData(storage: Storage = window.localStorage): CollectionData {
  return {
    citations: getCitations(storage),
    shared: getCollectionCitations(storage),
    deletedIds: parseCollectionDeletes(storage.getItem(COLLECTION_DELETES_KEY)),
  }
}

/** Saves the collection and all it holds, then notifies once, so no screen sees half of it. */
export function saveCollection(
  collection: SharedCollection,
  data: CollectionData,
  storage: Storage = window.localStorage,
): void {
  storage.setItem(CITATIONS_KEY, JSON.stringify(data.citations))
  storage.setItem(COLLECTION_CITATIONS_KEY, JSON.stringify(data.shared))
  storage.setItem(COLLECTION_DELETES_KEY, JSON.stringify(data.deletedIds))
  storage.setItem(COLLECTION_KEY, JSON.stringify(collection))
  notifyStorageChange()
}

/** Forgets the collection and everything in it; the user's own list is not touched. */
export function clearCollection(storage: Storage = window.localStorage): void {
  storage.removeItem(COLLECTION_KEY)
  storage.removeItem(COLLECTION_CITATIONS_KEY)
  storage.removeItem(COLLECTION_DELETES_KEY)
  notifyStorageChange()
}

/** Remembers a deleted own citation until the server has deleted it too; does nothing outside a collection. */
export function logCollectionDelete(id: string, storage: Storage = window.localStorage): void {
  if (getCollection(storage) === null) return
  const { deletedIds } = getCollectionData(storage)
  if (deletedIds.includes(id)) return
  storage.setItem(COLLECTION_DELETES_KEY, JSON.stringify([...deletedIds, id]))
  notifyStorageChange()
}

/** Marks someone else's shared citation as used in a list, on this phone only. */
export function markSharedCitationUsed(
  id: string,
  scheduleId: string,
  storage: Storage = window.localStorage,
): void {
  const shared = getCollectionCitations(storage)
  const citation = shared.find((c) => c.id === id)
  if (!citation || citation.usedInListIds.includes(scheduleId)) return
  citation.usedInListIds.push(scheduleId)
  storage.setItem(COLLECTION_CITATIONS_KEY, JSON.stringify(shared))
  notifyStorageChange()
}

/** Everything the user can pick from: their own list and the others' shared citations. */
export function getAllCitations(storage: Storage = window.localStorage): Citation[] {
  return withOthersCitations(getCitations(storage), getCollectionCitations(storage), getUsername())
}
