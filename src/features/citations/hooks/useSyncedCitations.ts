import { useState, useEffect } from 'react'
import { getUsername } from '../../../services/userStorage'
import { getLocalGroup, mergeMemberCitations } from '../storage/citationShare'
import { readGroupMemberCitations } from '../../../services/sharing'
import { useCitations } from './useCitationsStore'

/** Local citations, plus a one-off pull of the sharing group members' citations on mount. */
export default function useSyncedCitations() {
  const citations = useCitations()
  const [loading, setLoading] = useState(false)

  // Sync group members' citations on mount
  useEffect(() => {
    async function syncGroupCitations() {
      const group = getLocalGroup()
      if (!group) return
      setLoading(true)
      const currentUser = getUsername()
      const others = group.members.filter((m) => m !== currentUser)
      try {
        for (const member of others) {
          const result = await readGroupMemberCitations(member)
          if (result !== null) mergeMemberCitations(result)
        }
      } finally {
        setLoading(false)
      }
    }
    void syncGroupCitations()
  }, [])

  return { citations, loading }
}
