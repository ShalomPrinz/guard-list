import type { SharingGroup } from '../../../shared/types'
import Spinner from '../../../shared/ui/Spinner'
import type { SharingLoadingAction } from '../hooks/useSharingCenter'
import SharingButtonSpinner from './SharingButtonSpinner'
import SharingInviteForm from './SharingInviteForm'

interface Props {
  group: SharingGroup
  currentUser: string
  outgoing: { toUsername: string } | null
  loadingAction: SharingLoadingAction
  onCancelInvite: () => void
  showInviteInput: boolean
  onToggleInviteInput: () => void
  inviteTarget: string
  onInviteTargetChange: (value: string) => void
  onSendInvite: () => void
  onLeaveClick: () => void
}

export default function SharingGroupCard({
  group,
  currentUser,
  outgoing,
  loadingAction,
  onCancelInvite,
  showInviteInput,
  onToggleInviteInput,
  inviteTarget,
  onInviteTargetChange,
  onSendInvite,
  onLeaveClick,
}: Props) {
  return (
    <div className="mb-4 flex flex-col gap-3">
      <div className="rounded-2xl bg-white px-4 py-4 dark:bg-gray-800">
        <h2 className="mb-3 text-base font-semibold text-gray-900 dark:text-gray-100">
          קבוצת שיתוף ציטוטים
        </h2>
        <ul className="mb-3 flex flex-col gap-1">
          {group.members.map((member) => (
            <li
              key={member}
              className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200"
            >
              <span>{member}</span>
              {member === currentUser && (
                <span className="text-xs text-gray-400 dark:text-gray-500">(אתה)</span>
              )}
            </li>
          ))}
        </ul>

        {outgoing !== null && (
          <div className="mb-3 flex items-center justify-between rounded-xl bg-gray-50 px-3 py-2 dark:bg-gray-700/50">
            <p className="text-xs text-gray-600 dark:text-gray-300">
              הזמנה נשלחה ל-<span className="font-semibold">{outgoing.toUsername}</span>
            </p>
            <button
              onClick={onCancelInvite}
              disabled={loadingAction !== null}
              className="min-h-[44px] px-3 text-xs text-red-600 disabled:opacity-50 dark:text-red-400"
            >
              {loadingAction === 'cancelInvite' ? <Spinner className="mx-auto" /> : 'בטל'}
            </button>
          </div>
        )}

        <button
          onClick={onToggleInviteInput}
          className="min-h-[44px] w-full rounded-2xl border border-gray-300 text-sm font-medium text-gray-700 active:bg-gray-50 dark:border-gray-600 dark:text-gray-300 dark:active:bg-gray-700"
        >
          הזמן משתמש
        </button>

        {showInviteInput && (
          <SharingInviteForm
            inviteTarget={inviteTarget}
            onInviteTargetChange={onInviteTargetChange}
            loadingAction={loadingAction}
            onSend={onSendInvite}
          />
        )}
      </div>

      <button
        onClick={onLeaveClick}
        disabled={loadingAction !== null}
        className="min-h-[44px] w-full rounded-2xl border border-red-300 text-sm font-medium text-red-600 active:bg-red-50 disabled:opacity-50 dark:border-red-700 dark:text-red-400 dark:active:bg-red-900/20"
      >
        {loadingAction === 'leave' ? <SharingButtonSpinner /> : 'עזוב קבוצה'}
      </button>
    </div>
  )
}
