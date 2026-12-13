import type { SharingLoadingAction } from '../hooks/useSharingCenter'
import SharingInviteForm from './SharingInviteForm'

interface Props {
  loadingAction: SharingLoadingAction
  showInviteInput: boolean
  onToggleInviteInput: () => void
  inviteTarget: string
  onInviteTargetChange: (value: string) => void
  onSendInvite: () => void
}

export default function SharingNoGroupCard({
  loadingAction,
  showInviteInput,
  onToggleInviteInput,
  inviteTarget,
  onInviteTargetChange,
  onSendInvite,
}: Props) {
  return (
    <div className="rounded-2xl bg-white px-4 py-4 dark:bg-gray-800">
      <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">אינך חלק מקבוצת שיתוף ציטוטים</p>

      <button
        onClick={onToggleInviteInput}
        className="min-h-[44px] w-full rounded-2xl bg-blue-600 text-sm font-semibold text-white active:bg-blue-700"
      >
        הזמן חבר לשיתוף אוסף ציטוטים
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
  )
}
