import { useCallback, useEffect, useState } from 'react'
import { listLatestGuestCitations, deleteGuestCitation } from '../../../services/sharing'
import { upsertCitation } from '../storage/citations'
import { saveCitationAuthorLink } from '../storage/citationAuthorLinks'
import { citationFromGuestSubmission } from '../logic/sharing'
import type { GuestCitationSubmission } from '../../../shared/types'

const MAX_SHOWN = 20

// Answered in this session. Their deletion on the server isn't awaited, so a read may still list them.
const answeredIds = new Set<string>()

/** What guests sent through the form, read when the screen opens, to accept or reject one by one or all at once. */
export function useGuestInbox(currentUser: string, enabled: boolean) {
  const [waiting, setWaiting] = useState<GuestCitationSubmission[]>([])
  const [failed, setFailed] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const latest = await listLatestGuestCitations(MAX_SHOWN)
      setWaiting(latest.filter((s) => !answeredIds.has(s.id)))
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [])

  useEffect(() => {
    if (enabled) void refresh()
  }, [enabled, refresh])

  function answered(submissions: GuestCitationSubmission[]) {
    for (const { id } of submissions) {
      answeredIds.add(id)
      void deleteGuestCitation(id)
    }
    const left = waiting.filter((s) => !answeredIds.has(s.id))
    setWaiting(left)
    // There may be more than one read shows.
    if (left.length === 0) void refresh()
  }

  function accept(submission: GuestCitationSubmission, memberId: string) {
    const citation = citationFromGuestSubmission(submission, crypto.randomUUID(), currentUser)
    upsertCitation(citation)
    if (memberId) saveCitationAuthorLink(citation.author, memberId)
    answered([submission])
  }

  function acceptAll() {
    for (const submission of waiting) {
      upsertCitation(citationFromGuestSubmission(submission, crypto.randomUUID(), currentUser))
    }
    answered(waiting)
  }

  return {
    waiting,
    /** The server gave no answer, so there may be submissions this doesn't show. */
    failed,
    refresh,
    accept,
    acceptAll,
    reject: (submission: GuestCitationSubmission) => answered([submission]),
  }
}

export type GuestInbox = ReturnType<typeof useGuestInbox>
