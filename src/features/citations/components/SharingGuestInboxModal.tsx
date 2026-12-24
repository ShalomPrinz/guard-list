import { CheckCheck, Inbox } from 'lucide-react'
import Button from '../../../shared/ui/Button'
import EmptyState from '../../../shared/ui/EmptyState'
import Modal from '../../../shared/ui/Modal'
import Spinner from '../../../shared/ui/Spinner'
import type { GuestCitationSubmission, Member } from '../../../shared/types'
import ServerUnreachableNotice from './ServerUnreachableNotice'
import SharingGuestSubmissionCard from './SharingGuestSubmissionCard'

interface Props {
  onClose: () => void
  loading: boolean
  failed: boolean
  onRetry: () => void
  pendingGuest: GuestCitationSubmission[] | null
  acceptingId: string | null
  acceptMemberIds: Record<string, string>
  allMembers: Member[]
  onMemberIdChange: (submissionId: string, memberId: string) => void
  onSetAcceptingId: (submissionId: string | null) => void
  onAcceptOne: (submission: GuestCitationSubmission, memberId: string) => void
  onAcceptAll: () => void
  onReject: (submissionId: string) => void
}

export default function SharingGuestInboxModal({
  onClose,
  loading,
  failed,
  onRetry,
  pendingGuest,
  acceptingId,
  acceptMemberIds,
  allMembers,
  onMemberIdChange,
  onSetAcceptingId,
  onAcceptOne,
  onAcceptAll,
  onReject,
}: Props) {
  return (
    <Modal
      size="full"
      onClose={onClose}
      title="ציטוטים ממבקרים"
      footer={
        !loading &&
        pendingGuest !== null &&
        pendingGuest.length > 1 && (
          <Button size="lg" icon={CheckCheck} fullWidth onClick={onAcceptAll}>
            קבל הכל
          </Button>
        )
      }
    >
      {loading ? (
        <p className="flex grow items-center justify-center gap-2 text-sm text-fg-muted">
          <Spinner className="h-5 w-5" />
          טוען...
        </p>
      ) : failed ? (
        <ServerUnreachableNotice onRetry={onRetry}>
          אין כרגע חיבור לשרת, ולכן אי אפשר להציג את הציטוטים שהתקבלו.
        </ServerUnreachableNotice>
      ) : pendingGuest === null || pendingGuest.length === 0 ? (
        <EmptyState icon={Inbox}>אין ציטוטים ממתינים</EmptyState>
      ) : (
        <div className="flex flex-col gap-3">
          {pendingGuest.map((submission) => (
            <SharingGuestSubmissionCard
              key={submission.id}
              submission={submission}
              accepting={acceptingId === submission.id}
              allMembers={allMembers}
              memberId={acceptMemberIds[submission.id] ?? ''}
              onMemberIdChange={(memberId) => onMemberIdChange(submission.id, memberId)}
              onStartAccept={() => onSetAcceptingId(submission.id)}
              onCancelAccept={() => onSetAcceptingId(null)}
              onConfirmAccept={() => onAcceptOne(submission, acceptMemberIds[submission.id] ?? '')}
              onReject={() => onReject(submission.id)}
            />
          ))}
        </div>
      )}
    </Modal>
  )
}
