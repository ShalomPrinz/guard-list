import { useState } from 'react'
import { CheckCheck } from 'lucide-react'
import Button from '../../../shared/ui/Button'
import Modal from '../../../shared/ui/Modal'
import type { Member } from '../../../shared/types'
import type { GuestInbox } from '../hooks/useGuestInbox'
import GuestSubmissionCard from './GuestSubmissionCard'

interface Props {
  inbox: GuestInbox
  allMembers: Member[]
  onClose: () => void
}

/** What guests sent, to accept or reject. */
export default function GuestInboxModal({ inbox, allMembers, onClose }: Props) {
  const [acceptingId, setAcceptingId] = useState<string | null>(null)
  const [memberIds, setMemberIds] = useState<Record<string, string>>({})

  return (
    <Modal
      size="full"
      onClose={onClose}
      title="ציטוטים מאורחים"
      footer={
        inbox.waiting.length > 1 && (
          <Button size="lg" icon={CheckCheck} fullWidth onClick={inbox.acceptAll}>
            קבל הכל
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-3">
        {inbox.waiting.map((submission) => (
          <GuestSubmissionCard
            key={submission.id}
            submission={submission}
            accepting={acceptingId === submission.id}
            allMembers={allMembers}
            memberId={memberIds[submission.id] ?? ''}
            onMemberIdChange={(memberId) =>
              setMemberIds((prev) => ({ ...prev, [submission.id]: memberId }))
            }
            onStartAccept={() => setAcceptingId(submission.id)}
            onCancelAccept={() => setAcceptingId(null)}
            onConfirmAccept={() => inbox.accept(submission, memberIds[submission.id] ?? '')}
            onReject={() => inbox.reject(submission)}
          />
        ))}
      </div>
    </Modal>
  )
}
