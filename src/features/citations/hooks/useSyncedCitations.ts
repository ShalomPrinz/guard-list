import { useState, useEffect } from 'react'
import { getCitations, upsertCitation, deleteCitationSilent } from '../storage/citations'
import { getUsername } from '../../../services/userStorage'
import { getLocalGroup } from '../storage/citationShare'
import { kvCrossReadGroupMember } from '../../../services/cloudStorage'
import type { Citation } from '../../../shared/types'

/** Local citations, plus a one-off pull of the sharing group members' citations on mount. */
export default function useSyncedCitations() {
  const [citations, setCitations] = useState<Citation[]>(() => getCitations())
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
          const result = await kvCrossReadGroupMember(member)
          if (result === null) continue
          const localIds = new Set(getCitations().map((c) => c.id))
          for (const citation of result.citations) {
            if (!localIds.has(citation.id)) upsertCitation(citation)
          }
          const updatedIds = new Set(getCitations().map((c) => c.id))
          for (const deletedId of result.deleteLog) {
            if (updatedIds.has(deletedId)) deleteCitationSilent(deletedId)
          }
        }
      } finally {
        setCitations(getCitations())
        setLoading(false)
      }
    }
    void syncGroupCitations()
  }, [])

  return { citations, setCitations, loading }
}
