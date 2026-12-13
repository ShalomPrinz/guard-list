import { formatDate } from '../../../shared/logic/formatting'
import type { GuestCitationSubmission, Member } from '../../../shared/types'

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
    <div className="rounded-2xl border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800/50">
      <p className="mb-1 text-sm text-gray-900 dark:text-gray-100">{submission.text}</p>
      <p className="mb-1 text-xs text-gray-500 dark:text-gray-400">
        {submission.author ? `— ${submission.author}` : ''}
      </p>
      <p className="mb-3 text-xs text-gray-400 dark:text-gray-500">
        {formatDate(new Date(submission.submittedAt))}
      </p>

      {accepting ? (
        <div className="flex flex-col gap-2">
          {allMembers.length > 0 && (
            <select
              value={memberId}
              onChange={(e) => onMemberIdChange(e.target.value)}
              className="w-full rounded-xl bg-white px-3 py-2 text-sm text-gray-900 outline-none ring-1 ring-gray-300 dark:bg-gray-700 dark:text-gray-100 dark:ring-gray-600"
            >
              <option value="">ללא שיוך</option>
              {allMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          )}
          <div className="flex gap-2">
            <button
              onClick={onCancelAccept}
              className="min-h-[44px] flex-1 rounded-2xl border border-gray-300 text-sm font-medium text-gray-700 active:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:active:bg-gray-800"
            >
              ביטול
            </button>
            <button
              onClick={onConfirmAccept}
              className="min-h-[44px] flex-1 rounded-2xl bg-green-600 text-sm font-semibold text-white active:bg-green-700"
            >
              אשר
            </button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <button
            onClick={onReject}
            className="min-h-[44px] flex-1 rounded-2xl border border-red-300 text-sm font-medium text-red-600 active:bg-red-50 dark:border-red-700 dark:text-red-400 dark:active:bg-red-900/20"
          >
            דחה
          </button>
          <button
            onClick={onStartAccept}
            className="min-h-[44px] flex-1 rounded-2xl bg-green-600 text-sm font-semibold text-white active:bg-green-700"
          >
            קבל
          </button>
        </div>
      )}
    </div>
  )
}
