import { UserPlus } from 'lucide-react'
import Button from '../../../shared/ui/Button'
import Card from '../../../shared/ui/Card'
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
    <Card>
      <p className="mb-4 text-sm text-fg-muted">אינך חלק מקבוצת שיתוף ציטוטים</p>

      <Button
        icon={UserPlus}
        fullWidth
        onClick={onToggleInviteInput}
        aria-expanded={showInviteInput}
      >
        הזמן חבר לשיתוף אוסף ציטוטים
      </Button>

      {showInviteInput && (
        <SharingInviteForm
          inviteTarget={inviteTarget}
          onInviteTargetChange={onInviteTargetChange}
          loadingAction={loadingAction}
          onSend={onSendInvite}
        />
      )}
    </Card>
  )
}
