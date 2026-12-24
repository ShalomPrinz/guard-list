import { useCallback, useEffect, useState } from 'react'
import { getUsername } from '../../../services/userStorage'
import { getLocalGroup, mergeMemberCitations } from '../storage/citationShare'
import { readGroupMemberCitations } from '../../../services/sharing'
import { useCitations } from './useCitationsStore'
import type { SyncStatus } from './useSharingCenter'

/** Local citations, plus a pull of the sharing group members' citations on mount and on retry. */
export default function useSyncedCitations() {
  const citations = useCitations()
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('done')

  const sync = useCallback(async () => {
    const group = getLocalGroup()
    if (!group) return
    setSyncStatus('syncing')
    const others = group.members.filter((m) => m !== getUsername())
    const pulls = await Promise.allSettled(
      others.map(async (member) => {
        const pulled = await readGroupMemberCitations(member)
        // The user may have left the group during the pull.
        if (pulled !== null && getLocalGroup()?.groupId === group.groupId) {
          mergeMemberCitations(pulled)
        }
      }),
    )
    setSyncStatus(pulls.some((p) => p.status === 'rejected') ? 'failed' : 'done')
  }, [])

  useEffect(() => {
    void sync()
  }, [sync])

  return { citations, syncStatus, retrySync: () => void sync() }
}
