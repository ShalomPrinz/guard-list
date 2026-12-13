import { useState } from 'react'
import { kvListGuestCitationsLatest, kvDeleteGuestCitation } from '../../../services/cloudStorage'
import { upsertCitation } from '../storage/citations'
import { saveCitationAuthorLink } from '../storage/citationAuthorLinks'
import { citationFromGuestSubmission, withoutSubmission } from '../logic/sharingCenter'
import type { GuestCitationSubmission } from '../../../shared/types'

// Guest-submission inbox: fetched only when opened, then accepted or rejected one by one or all at once.
export function useGuestInbox(currentUser: string) {
  const [pendingGuest, setPendingGuest] = useState<GuestCitationSubmission[] | null>(null)
  const [inboxOpen, setInboxOpen] = useState(false)
  const [inboxLoading, setInboxLoading] = useState(false)
  const [acceptingId, setAcceptingId] = useState<string | null>(null)
  const [acceptMemberIds, setAcceptMemberIds] = useState<Record<string, string>>({})

  async function openInbox() {
    setInboxOpen(true)
    setInboxLoading(true)
    setAcceptingId(null)
    setAcceptMemberIds({})
    const submissions = await kvListGuestCitationsLatest(5)
    setPendingGuest(submissions)
    setInboxLoading(false)
  }

  function handleReject(submissionId: string) {
    kvDeleteGuestCitation(submissionId)
    setPendingGuest((prev) => withoutSubmission(prev, submissionId))
    if (acceptingId === submissionId) setAcceptingId(null)
  }

  function handleAcceptOne(submission: GuestCitationSubmission, memberId: string) {
    upsertCitation(citationFromGuestSubmission(submission, crypto.randomUUID(), currentUser))
    if (memberId) saveCitationAuthorLink(submission.author, memberId)
    kvDeleteGuestCitation(submission.id)
    setPendingGuest((prev) => withoutSubmission(prev, submission.id))
    setAcceptingId(null)
  }

  function handleAcceptAll() {
    const list = pendingGuest ?? []
    for (const submission of list) {
      upsertCitation(citationFromGuestSubmission(submission, crypto.randomUUID(), currentUser))
      kvDeleteGuestCitation(submission.id)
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
