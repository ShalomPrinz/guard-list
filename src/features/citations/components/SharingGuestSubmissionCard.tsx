import { Check, X } from 'lucide-react'
import { formatDate } from '../../../shared/logic/formatting'
import type { GuestCitationSubmission, Member } from '../../../shared/types'
import Button from '../../../shared/ui/Button'
import Select from '../../../shared/ui/Select'

interface Props {
  submission: GuestCitationSubmission
  accepting: boolean
  allMembers: Member[]
  memberId: string
  onMemberIdChange: (memberId: string) => void
  onStartAccept: () => void
  onCancelAccept: () => void
  onConfirmAccept: () => void
  onReject: () => void
}

export default function SharingGuestSubmissionCard({
  submission,
  accepting,
  allMembers,
  memberId,
  onMemberIdChange,
  onStartAccept,
  onCancelAccept,
  onConfirmAccept,
  onReject,
}: Props) {
  return (
    <div className="rounded-2xl border border-line bg-surface-muted/50 p-3">
      <p className="mb-1 text-base text-fg">{submission.text}</p>
      <p className="mb-1 text-sm text-fg-muted">
        {submission.author ? `— ${submission.author}` : ''}
      </p>
      <p className="mb-3 text-sm text-fg-muted">{formatDate(new Date(submission.submittedAt))}</p>

      {accepting ? (
        <div className="animate-fadein flex flex-col gap-3">
          {allMembers.length > 0 && (
            <Select
              label="לוחם מקושר"
              hideLabel
              value={memberId}
              onChange={(e) => onMemberIdChange(e.target.value)}
            >
              <option value="">ללא שיוך</option>
              {allMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          )}
          <div className="flex gap-3">
            <Button variant="secondary" onClick={onCancelAccept} className="flex-1">
              ביטול
            </Button>
            <Button icon={Check} onClick={onConfirmAccept} className="flex-1">
              אשר
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex gap-3">
          <Button variant="danger-soft" icon={X} onClick={onReject} className="flex-1">
            דחה
          </Button>
          <Button icon={Check} onClick={onStartAccept} className="flex-1">
            קבל
          </Button>
        </div>
      )}
    </div>
  )
}
