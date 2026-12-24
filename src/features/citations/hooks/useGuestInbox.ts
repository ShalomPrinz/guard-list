import { useState } from 'react'
import { listLatestGuestCitations, deleteGuestCitation } from '../../../services/sharing'
import { upsertCitation } from '../storage/citations'
import { saveCitationAuthorLink } from '../storage/citationAuthorLinks'
import { citationFromGuestSubmission, withoutSubmission } from '../logic/sharingCenter'
import type { GuestCitationSubmission } from '../../../shared/types'

// Guest-submission inbox: fetched only when opened, then accepted or rejected one by one or all at once.
export function useGuestInbox(currentUser: string) {
  const [pendingGuest, setPendingGuest] = useState<GuestCitationSubmission[] | null>(null)
  const [inboxOpen, setInboxOpen] = useState(false)
  const [inboxLoading, setInboxLoading] = useState(false)
  const [inboxFailed, setInboxFailed] = useState(false)
  const [acceptingId, setAcceptingId] = useState<string | null>(null)
  const [acceptMemberIds, setAcceptMemberIds] = useState<Record<string, string>>({})

  async function openInbox() {
    setInboxOpen(true)
    setInboxLoading(true)
    setAcceptingId(null)
    setAcceptMemberIds({})
    setInboxFailed(false)
    try {
      setPendingGuest(await listLatestGuestCitations(5))
    } catch {
      // An empty inbox would say nobody sent anything.
      setInboxFailed(true)
    } finally {
      setInboxLoading(false)
    }
  }

  function handleReject(submissionId: string) {
    deleteGuestCitation(submissionId)
    setPendingGuest((prev) => withoutSubmission(prev, submissionId))
    if (acceptingId === submissionId) setAcceptingId(null)
  }

  function handleAcceptOne(submission: GuestCitationSubmission, memberId: string) {
    const citation = citationFromGuestSubmission(submission, crypto.randomUUID(), currentUser)
    upsertCitation(citation)
    if (memberId) saveCitationAuthorLink(citation.author, memberId)
    deleteGuestCitation(submission.id)
    setPendingGuest((prev) => withoutSubmission(prev, submission.id))
    setAcceptingId(null)
  }

  function handleAcceptAll() {
    const list = pendingGuest ?? []
    for (const submission of list) {
      upsertCitation(citationFromGuestSubmission(submission, crypto.randomUUID(), currentUser))
      deleteGuestCitation(submission.id)
    }
    setPendingGuest([])
    setAcceptingId(null)
  }

  function setAcceptMemberId(submissionId: string, memberId: string) {
    setAcceptMemberIds((prev) => ({ ...prev, [submissionId]: memberId }))
  }

  return {
    pendingGuest,
    inboxOpen,
    inboxLoading,
    inboxFailed,
    acceptingId,
    acceptMemberIds,
    openInbox,
    closeInbox: () => setInboxOpen(false),
    setAcceptingId,
    setAcceptMemberId,
    handleReject,
    handleAcceptOne,
    handleAcceptAll,
  }
}
