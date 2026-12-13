import { notificationMessage, type SharingNotification } from '../logic/sharingCenter'

interface Props {
  notification: SharingNotification
  onDismiss: () => void
}

export default function SharingNotificationBanner({ notification, onDismiss }: Props) {
  return (
    <div className="mb-4 flex items-center justify-between rounded-2xl bg-blue-50 px-4 py-3 dark:bg-blue-900/30">
      <p className="text-sm text-blue-800 dark:text-blue-200">
        {notificationMessage(notification)}
      </p>
      <button onClick={onDismiss} className="min-h-[44px] px-2 text-blue-600 dark:text-blue-400">
        ✕
      </button>
    </div>
  )
}
