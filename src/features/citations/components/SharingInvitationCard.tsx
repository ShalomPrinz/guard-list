import { Check, X } from 'lucide-react'
import Button from '../../../shared/ui/Button'
import Card from '../../../shared/ui/Card'
import type { SharingLoadingAction } from '../hooks/useSharingCenter'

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
  const busy = loadingAction !== null
  return (
    <Card className="mb-4">
      <p className="mb-4 text-base text-fg">
        קיבלת הזמנה לקבוצת שיתוף מאת <span className="font-semibold">{fromUsername}</span>
      </p>
      <div className="flex gap-3">
        <Button
          icon={Check}
          onClick={onAccept}
          disabled={busy}
          loading={loadingAction === 'accept'}
          className="flex-1"
        >
          אשר
        </Button>
        <Button
          variant="danger-soft"
          icon={X}
          onClick={onDecline}
          disabled={busy}
          loading={loadingAction === 'decline'}
          className="flex-1"
        >
          דחה
        </Button>
      </div>
    </Card>
  )
}
