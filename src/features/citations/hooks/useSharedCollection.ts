import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { getUsername } from '../../../services/userStorage'
import { subscribeStorage } from '../../../shared/store/store'
import { useStoredValue } from '../../../shared/store/useStoredValue'
import { hasChanges, pendingChanges } from '../logic/collection'
import { COLLECTION_DELETES_KEY, parseCollectionDeletes } from '../storage/collection'
import {
  createCollection,
  getCollectionSyncStatus,
  joinCollection,
  leaveCollection,
  syncCollection,
} from '../storage/collectionSync'
import {
  useCitations,
  useCollection,
  useCollectionCitations,
  useLocalGroup,
} from './useCitationsStore'

export type CollectionAction = 'create' | 'join' | 'leave' | null

/** The shared collection for a screen: what is saved, how the last sync went, and the actions on it. */
export function useSharedCollection() {
  const collection = useCollection()
  const oldGroup = useLocalGroup()
  const syncStatus = useSyncExternalStore(subscribeStorage, getCollectionSyncStatus)
  const [loadingAction, setLoadingAction] = useState<CollectionAction>(null)

  async function run<T>(name: CollectionAction, action: () => Promise<T>): Promise<T> {
    setLoadingAction(name)
    try {
      return await action()
    } finally {
      setLoadingAction(null)
    }
  }

  return {
    collection,
    /** In an old sharing group that hasn't moved to its collection yet; a sync moves it. */
    awaitingMove: collection === null && oldGroup !== null,
    syncStatus,
    loadingAction,
    sync: () => syncCollection(),
    create: () =>
      run('create', async () => {
        const result = await createCollection()
        if (result === 'created') void syncCollection()
        return result
      }),
    join: (token: string, options?: { switchOver?: boolean }) =>
      run('join', async () => {
        const result = await joinCollection(token, options)
        if (result === 'joined' || result === 'alreadyHere') void syncCollection()
        return result
      }),
    leave: () => run('leave', () => leaveCollection()),
  }
}

/**
 * Keeps the collection synced while the app is open: at start, on entering one, and whenever the
 * user's own citations change. A failed sync is tried again at the next of these, never in a loop.
 */
export function useCollectionAutoSync(): void {
  const token = useCollection()?.token
  const oldGroupId = useLocalGroup()?.groupId
  const citations = useCitations()
  const shared = useCollectionCitations()
  const deletedIds = useStoredValue(COLLECTION_DELETES_KEY, parseCollectionDeletes)
  const username = getUsername()

  const changes = useMemo(
    () => pendingChanges(citations, shared, deletedIds, username),
    [citations, shared, deletedIds, username],
  )

  useEffect(() => {
    if (token || oldGroupId) void syncCollection()
  }, [token, oldGroupId])

  useEffect(() => {
    if (token && hasChanges(changes)) void syncCollection()
  }, [token, changes])
}
