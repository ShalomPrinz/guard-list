import { useEffect, useState, useSyncExternalStore } from 'react'
import { getUsername } from '../../../services/userStorage'
import { subscribeStorage } from '../../../shared/store/store'
import { useStoredValue } from '../../../shared/store/useStoredValue'
import { getShare, parseShares, SHARES_KEY } from '../storage/shares'
import { getShareState, inviteToGroup, syncShare } from '../storage/shareSync'
import { watchSharedGroups } from './watchSharedGroups'

export type ShareAction = 'invite' | null

/** Shorter silences are a call that got lost, which the next one makes up for. */
const STUCK_AFTER_MS = 10_000

/** Whether the server hasn't answered for a while. */
function useLongSince(since: number | null): boolean {
  const [isLong, setIsLong] = useState(() => since !== null && Date.now() - since >= STUCK_AFTER_MS)
  useEffect(() => {
    if (since === null) return
    const timer = setTimeout(() => setIsLong(true), since + STUCK_AFTER_MS - Date.now())
    return () => {
      clearTimeout(timer)
      setIsLong(false)
    }
  }, [since])
  return isLong
}

/** A group's sharing for a screen: what is saved, how the last sync went, and the actions on it. */
export function useSharedGroup(groupId: string) {
  const saved = useStoredValue(SHARES_KEY, parseShares)[groupId]
  const share = saved?.left ? undefined : saved
  const { status, unansweredSince } = useSyncExternalStore(subscribeStorage, () =>
    getShareState(groupId),
  )
  const [loadingAction, setLoadingAction] = useState<ShareAction>(null)

  const waiting = Object.keys(share?.pending ?? {}).length
  const isSilent = useLongSince(unansweredSince)
  const people = share?.people ?? []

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
    people,
    /** Everyone but this phone's user; empty until someone opens the link. */
    others: people.filter((name) => name !== getUsername()),
    /** The link already made, until someone uses it. */
    invite: share?.invite,
    /** The server no longer knows this phone; the group here is a private copy until a new link is opened. */
    isOut: share?.out === true,
    /** How many changes haven't reached the server. */
    waiting,
    /** Changes made here have been waiting for a connection for a while. */
    isStuck: waiting > 0 && isSilent && share?.out !== true,
    status,
    /** Since when the changes made here get no answer; null while they do, or with none to send. */
    unansweredSince,
    loadingAction,
    sync: () => syncShare(groupId),
    makeInvite: (options?: { renew?: boolean }) =>
      run('invite', () => inviteToGroup(groupId, options)),
  }
}

/** Asks for what the others did when a page of the group opens, so that an edit there starts from it. */
export function useNewsOnOpening(groupId: string | undefined): void {
  useEffect(() => {
    const share = groupId && getShare(groupId)
    if (share && !share.out) void syncShare(groupId)
  }, [groupId])
}

/** Keeps every shared group in sync while the app is open; does nothing on a phone that shares none. */
export function useSharedGroupSync(): void {
  const shares = useStoredValue(SHARES_KEY, parseShares)
  const isSharing = Object.values(shares).some((share) => !share.left || share.leaving)
  useEffect(() => (isSharing ? watchSharedGroups() : undefined), [isSharing])
}
