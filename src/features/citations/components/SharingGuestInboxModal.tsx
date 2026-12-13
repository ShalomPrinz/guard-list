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
        <p className="py-4 text-center text-sm text-gray-500 dark:text-gray-400">טוען...</p>
      ) : pendingGuest === null || pendingGuest.length === 0 ? (
        <p className="py-4 text-center text-sm text-gray-500 dark:text-gray-400">
          אין ציטוטים ממתינים
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {pendingGuest.length > 1 && (
            <button
              onClick={onAcceptAll}
              className="min-h-[44px] w-full rounded-2xl bg-green-600 text-sm font-semibold text-white active:bg-green-700"
            >
              קבל הכל
            </button>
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
