import { LogOut, UserPlus, UserRound } from 'lucide-react'
import type { SharingGroup } from '../../../shared/types'
import Button from '../../../shared/ui/Button'
import Card from '../../../shared/ui/Card'
import type { SharingLoadingAction } from '../hooks/useSharingCenter'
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
      <Card>
        <h2 className="mb-2 text-base font-semibold text-fg">קבוצת שיתוף ציטוטים</h2>
        <ul className="mb-3 divide-y divide-line">
          {group.members.map((member) => (
            <li key={member} className="flex min-h-11 items-center gap-3 text-base text-fg">
              <UserRound aria-hidden className="h-5 w-5 shrink-0 text-fg-muted" />
              <span className="truncate">{member}</span>
              {member === currentUser && <span className="text-sm text-fg-muted">(אתה)</span>}
            </li>
          ))}
        </ul>

        {outgoing !== null && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-xl bg-surface-muted py-1 pe-1 ps-3">
            <p className="text-sm text-fg-muted">
              הזמנה נשלחה ל-<span className="font-semibold text-fg">{outgoing.toUsername}</span>
            </p>
            <Button
              variant="danger-soft"
              onClick={onCancelInvite}
              disabled={loadingAction !== null}
              loading={loadingAction === 'cancelInvite'}
            >
              בטל
            </Button>
          </div>
        )}

        <Button
          variant="secondary"
          icon={UserPlus}
          fullWidth
          onClick={onToggleInviteInput}
          aria-expanded={showInviteInput}
        >
          הזמן משתמש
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

      <Button
        variant="ghost"
        icon={LogOut}
        fullWidth
        className="!text-danger-text"
        onClick={onLeaveClick}
        disabled={loadingAction !== null}
        loading={loadingAction === 'leave'}
      >
        עזוב קבוצה
      </Button>
    </div>
  )
}
