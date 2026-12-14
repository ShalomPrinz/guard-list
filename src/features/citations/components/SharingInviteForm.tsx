import { Send } from 'lucide-react'
import Button from '../../../shared/ui/Button'
import { inputClass } from '../../../shared/ui/Field'
import type { SharingLoadingAction } from '../hooks/useSharingCenter'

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
    <div className="animate-fadein mt-3 flex flex-col gap-3">
      <input
        dir="rtl"
        aria-label="שם המשתמש להזמנה"
        value={inviteTarget}
        onChange={(e) => onInviteTargetChange(e.target.value)}
        placeholder="שם משתמש..."
        className={inputClass}
      />
      <Button
        icon={Send}
        fullWidth
        onClick={onSend}
        disabled={loadingAction !== null || !inviteTarget.trim()}
        loading={loadingAction === 'sendInvite'}
      >
        שלח הזמנה
      </Button>
    </div>
  )
}
