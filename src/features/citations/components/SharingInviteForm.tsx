import type { SharingLoadingAction } from '../hooks/useSharingCenter'
import SharingButtonSpinner from './SharingButtonSpinner'

interface Props {
  inviteTarget: string
  onInviteTargetChange: (value: string) => void
  loadingAction: SharingLoadingAction
  onSend: () => void
}

export default function SharingInviteForm({
  inviteTarget,
  onInviteTargetChange,
  loadingAction,
  onSend,
}: Props) {
  return (
    <div className="mt-3 flex flex-col gap-2">
      <input
        dir="rtl"
        value={inviteTarget}
        onChange={(e) => onInviteTargetChange(e.target.value)}
        placeholder="שם משתמש..."
        className="w-full rounded-xl bg-gray-100 px-4 py-2.5 text-sm text-gray-900 outline-none ring-1 ring-gray-300 focus:ring-blue-500 dark:bg-gray-700 dark:text-gray-100 dark:placeholder-gray-500 dark:ring-gray-600"
      />
      <button
        onClick={onSend}
        disabled={loadingAction !== null || !inviteTarget.trim()}
        className="min-h-[44px] w-full rounded-2xl bg-blue-600 text-sm font-semibold text-white active:bg-blue-700 disabled:opacity-50"
      >
        {loadingAction === 'sendInvite' ? <SharingButtonSpinner /> : 'שלח הזמנה'}
      </button>
    </div>
  )
}
