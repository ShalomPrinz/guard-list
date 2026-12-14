import { CheckCheck } from 'lucide-react'
import Button from '../../../shared/ui/Button'
import Modal from '../../../shared/ui/Modal'
import type { GuestCitationSubmission, Member } from '../../../shared/types'
import SharingGuestSubmissionCard from './SharingGuestSubmissionCard'

interface Props {
  onClose: () => void
  loading: boolean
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
    <Modal onClose={onClose} title="ציטוטים ממבקרים">
      {loading ? (
        <p className="py-4 text-center text-sm text-fg-muted">טוען...</p>
      ) : pendingGuest === null || pendingGuest.length === 0 ? (
        <p className="py-4 text-center text-sm text-fg-muted">אין ציטוטים ממתינים</p>
      ) : (
        <div className="flex flex-col gap-3">
          {pendingGuest.length > 1 && (
            <Button icon={CheckCheck} fullWidth onClick={onAcceptAll}>
              קבל הכל
            </Button>
          )}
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
