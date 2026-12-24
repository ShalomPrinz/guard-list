import { getUsername } from '../../../services/userStorage'
import { useGroups } from '../../groups/hooks/useGroups'
import type { Member } from '../../../shared/types'
import { ChevronLeft, Inbox, Info } from 'lucide-react'
import { focusRing } from '../../../shared/ui/Button'
import Card from '../../../shared/ui/Card'
import ConfirmDialog from '../../../shared/ui/ConfirmDialog'
import { cn } from '../../../shared/ui/cn'
import Screen from '../../../shared/ui/Screen'
import { useSharingCenter } from '../hooks/useSharingCenter'
import { useGuestInbox } from '../hooks/useGuestInbox'
import ServerUnreachableNotice from '../components/ServerUnreachableNotice'
import SharingCenterHeader from '../components/SharingCenterHeader'
import SharingNotificationBanner from '../components/SharingNotificationBanner'
import SharingGuestLinkCard from '../components/SharingGuestLinkCard'
import SharingInvitationCard from '../components/SharingInvitationCard'
import SharingGroupCard from '../components/SharingGroupCard'
import SharingNoGroupCard from '../components/SharingNoGroupCard'
import SharingGuestInboxModal from '../components/SharingGuestInboxModal'

export default function SharingCenterScreen() {
  const currentUser = getUsername() ?? ''
  const sharing = useSharingCenter()
  const inbox = useGuestInbox(currentUser)

  const allMembers: Member[] = useGroups().flatMap((g) => g.members)

  const { group, invitation } = sharing
  const { pendingGuest } = inbox

  return (
    <Screen>
      <SharingCenterHeader syncing={sharing.syncStatus === 'syncing'} />

      {sharing.syncStatus === 'failed' && (
        <ServerUnreachableNotice onRetry={sharing.retrySync}>
          אין כרגע חיבור לשרת. מוצג המידע השמור במכשיר.
        </ServerUnreachableNotice>
      )}

      {/* Cancelled invitation banner */}
      {sharing.inviteCancelledBy && (
        <div className="animate-fadein mb-4 rounded-2xl bg-danger-soft px-4 py-3">
          <p className="text-sm text-danger-text">
            המשתמש &quot;{sharing.inviteCancelledBy}&quot; ביטל את ההזמנה לקבוצה שלו
          </p>
        </div>
      )}

      {sharing.notification !== null && (
        <SharingNotificationBanner
          notification={sharing.notification}
          onDismiss={sharing.dismissNotification}
        />
      )}

      {/* First: it waits for an answer */}
      {invitation !== null && (
        <SharingInvitationCard
          fromUsername={invitation.fromUsername}
          loadingAction={sharing.loadingAction}
          onAccept={sharing.handleAccept}
          onDecline={sharing.handleDecline}
        />
      )}

      <SharingGuestLinkCard />

      {/* Guest citations inbox */}
      <button
        type="button"
        onClick={inbox.openInbox}
        className={cn(
          'mb-4 flex min-h-[60px] w-full items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-2.5 text-start shadow-sm transition-colors duration-150 hover:bg-surface-muted/60 active:bg-surface-muted',
          focusRing,
        )}
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
          <Inbox aria-hidden className="h-5 w-5" />
        </span>
        <span className="flex-1 font-medium text-fg">לבחירת ציטוטים שהתקבלו מהטופס</span>
        {pendingGuest !== null && pendingGuest.length > 0 && (
          <span className="flex h-6 min-w-[1.5rem] items-center justify-center rounded-full bg-accent px-1.5 text-sm font-semibold text-white">
            {pendingGuest.length}
          </span>
        )}
        <ChevronLeft aria-hidden className="h-5 w-5 shrink-0 text-fg-muted" />
      </button>

      {/* Auto-left lone group message */}
      {sharing.autoLeftMsg && group === null && (
        <Card className="mb-4">
          <p className="flex items-start gap-2 text-sm text-fg-muted">
            <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" />
            <span>מצטערים, נשארת לבד בקבוצת השיתוף ולכן סגרנו אותה עבורך</span>
          </p>
        </Card>
      )}

      {group !== null && invitation === null && (
        <SharingGroupCard
          group={group}
          currentUser={currentUser}
          outgoing={sharing.outgoing}
          loadingAction={sharing.loadingAction}
          onCancelInvite={sharing.handleCancelInvite}
          showInviteInput={sharing.showInviteInput}
          onToggleInviteInput={sharing.toggleInviteInput}
          inviteTarget={sharing.inviteTarget}
          onInviteTargetChange={sharing.setInviteTarget}
          onSendInvite={sharing.handleSendInvite}
          onLeaveClick={sharing.openLeaveConfirm}
        />
      )}

      {group === null && invitation === null && (
        <SharingNoGroupCard
          loadingAction={sharing.loadingAction}
          showInviteInput={sharing.showInviteInput}
          onToggleInviteInput={sharing.toggleInviteInput}
          inviteTarget={sharing.inviteTarget}
          onInviteTargetChange={sharing.setInviteTarget}
          onSendInvite={sharing.handleSendInvite}
        />
      )}

      {sharing.showLeaveConfirm && (
        <ConfirmDialog
          message="לעזוב את קבוצת השיתוף? הציטוטים של שאר חברי הקבוצה יימחקו מהמכשיר שלך."
          confirmLabel="עזיבה"
          onConfirm={sharing.handleLeave}
          onCancel={sharing.closeLeaveConfirm}
        />
      )}

      {inbox.inboxOpen && (
        <SharingGuestInboxModal
          onClose={inbox.closeInbox}
          loading={inbox.inboxLoading}
          failed={inbox.inboxFailed}
          onRetry={inbox.openInbox}
          pendingGuest={pendingGuest}
          acceptingId={inbox.acceptingId}
          acceptMemberIds={inbox.acceptMemberIds}
          allMembers={allMembers}
          onMemberIdChange={inbox.setAcceptMemberId}
          onSetAcceptingId={inbox.setAcceptingId}
          onAcceptOne={inbox.handleAcceptOne}
          onAcceptAll={inbox.handleAcceptAll}
          onReject={inbox.handleReject}
        />
      )}
    </Screen>
  )
}
