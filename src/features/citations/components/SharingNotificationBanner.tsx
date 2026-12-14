import { Info, X } from 'lucide-react'
import IconButton from '../../../shared/ui/IconButton'
import { notificationMessage, type SharingNotification } from '../logic/sharingCenter'

interface Props {
  notification: SharingNotification
  onDismiss: () => void
}

export default function SharingNotificationBanner({ notification, onDismiss }: Props) {
  return (
    <div className="animate-fadein mb-4 flex items-center gap-3 rounded-2xl bg-accent-soft py-1 pe-1 ps-4">
      <Info aria-hidden className="h-5 w-5 shrink-0 text-accent-text" />
      <p className="flex-1 text-sm text-accent-text">{notificationMessage(notification)}</p>
      <IconButton icon={X} label="סגור הודעה" onClick={onDismiss} />
    </div>
  )
}
