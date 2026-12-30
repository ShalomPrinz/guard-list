import { useEffect, useState, useSyncExternalStore } from 'react'
import { subscribeStorage } from '../../../shared/store/store'
import { useStoredValue } from '../../../shared/store/useStoredValue'
import { parseShares, SHARES_KEY } from '../storage/shares'
import { getShareState, inviteToGroup, leaveSharedGroup, syncShare } from '../storage/shareSync'
import { watchSharedGroups } from './watchSharedGroups'

export type ShareAction = 'invite' | 'leave' | null

/** A group's sharing for a screen: what is saved, how the last sync went, and the actions on it. */
export function useSharedGroup(groupId: string) {
  const saved = useStoredValue(SHARES_KEY, parseShares)[groupId]
  const share = saved?.left ? undefined : saved
  const { status, unansweredSince } = useSyncExternalStore(subscribeStorage, () =>
    getShareState(groupId),
  )
  const [loadingAction, setLoadingAction] = useState<ShareAction>(null)

  async function run<T>(name: ShareAction, action: () => Promise<T>): Promise<T> {
    setLoadingAction(name)
    try {
      return await action()
    } finally {
      setLoadingAction(null)
    }
  }

  return {
    isShared: share !== undefined,
    /** Usernames in join order, this phone's own included. */
    people: share?.people ?? [],
    /** The link already made, until someone uses it. */
    invite: share?.invite,
    /** The server no longer knows this phone; the group here is a private copy until a new link is opened. */
    isOut: share?.out === true,
    /** How many changes haven't reached the server. */
    waiting: Object.keys(share?.pending ?? {}).length,
    status,
    /** Since when the server hasn't answered; null while it does. */
    unansweredSince,
    loadingAction,
    sync: () => syncShare(groupId),
    makeInvite: (options?: { renew?: boolean }) =>
      run('invite', () => inviteToGroup(groupId, options)),
    leave: () => run('leave', () => leaveSharedGroup(groupId)),
  }
}

/** Keeps every shared group in sync while the app is open; does nothing on a phone that shares none. */
export function useSharedGroupSync(): void {
  const shares = useStoredValue(SHARES_KEY, parseShares)
  const isSharing = Object.values(shares).some((share) => !share.left)
  useEffect(() => (isSharing ? watchSharedGroups() : undefined), [isSharing])
}
