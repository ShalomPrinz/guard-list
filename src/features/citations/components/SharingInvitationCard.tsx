import type { SharingLoadingAction } from '../hooks/useSharingCenter'
import SharingButtonSpinner from './SharingButtonSpinner'

interface Props {
  fromUsername: string
  loadingAction: SharingLoadingAction
  onAccept: () => void
  onDecline: () => void
}

export default function SharingInvitationCard({
  fromUsername,
  loadingAction,
  onAccept,
  onDecline,
}: Props) {
  return (
    <div className="mb-4 rounded-2xl bg-white px-4 py-4 dark:bg-gray-800">
      <p className="mb-4 text-sm text-gray-800 dark:text-gray-200">
        קיבלת הזמנה לקבוצת שיתוף מאת <span className="font-semibold">{fromUsername}</span>
      </p>
      <div className="flex gap-3">
        <button
          onClick={onAccept}
          disabled={loadingAction !== null}
          className="min-h-[44px] flex-1 rounded-2xl bg-green-600 text-sm font-semibold text-white active:bg-green-700 disabled:opacity-50 dark:bg-green-700 dark:active:bg-green-800"
        >
          {loadingAction === 'accept' ? <SharingButtonSpinner /> : 'אשר'}
        </button>
        <button
          onClick={onDecline}
          disabled={loadingAction !== null}
          className="min-h-[44px] flex-1 rounded-2xl bg-red-600 text-sm font-semibold text-white active:bg-red-700 disabled:opacity-50 dark:bg-red-700 dark:active:bg-red-800"
        >
          {loadingAction === 'decline' ? <SharingButtonSpinner /> : 'דחה'}
        </button>
      </div>
    </div>
  )
}
