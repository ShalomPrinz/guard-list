import { getUsername } from '../../../services/userStorage'
import { useGroups } from '../../groups/hooks/useGroups'
import type { Member } from '../../../shared/types'
import ConfirmDialog from '../../../shared/ui/ConfirmDialog'
import { useSharingCenter } from '../hooks/useSharingCenter'
import { useGuestInbox } from '../hooks/useGuestInbox'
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

  if (sharing.loading) {
    return (
      <div className="animate-fadein mx-auto max-w-lg px-4 py-6" dir="rtl">
        <SharingCenterHeader />
        <p className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">טוען...</p>
      </div>
    )
  }

  return (
    <div className="animate-fadein mx-auto max-w-lg px-4 py-6" dir="rtl">
      <SharingCenterHeader />

      {/* Cancelled invitation banner */}
      {sharing.inviteCancelledBy && (
        <div className="mb-4 rounded-2xl bg-red-50 px-4 py-3 dark:bg-red-900/20">
          <p className="text-sm text-red-700 dark:text-red-300">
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

      <SharingGuestLinkCard />

      {/* Guest citations inbox */}
      <div className="mb-4">
        <button
          onClick={inbox.openInbox}
          className="relative min-h-[44px] w-full rounded-2xl border border-gray-300 py-3 text-sm font-medium text-gray-700 active:bg-gray-50 dark:border-gray-600 dark:text-gray-300 dark:active:bg-gray-700"
        >
          לבחירת ציטוטים שהתקבלו מהטופס
          {pendingGuest !== null && pendingGuest.length > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs font-bold text-white">
              {pendingGuest.length}
            </span>
          )}
        </button>
      </div>

      {invitation !== null && (
        <SharingInvitationCard
          fromUsername={invitation.fromUsername}
          loadingAction={sharing.loadingAction}
          onAccept={sharing.handleAccept}
          onDecline={sharing.handleDecline}
        />
      )}

      {/* Auto-left lone group message */}
      {sharing.autoLeftMsg && group === null && (
        <div className="mb-4 rounded-2xl bg-white px-4 py-4 dark:bg-gray-800">
          <p className="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-400">
            <span className="mt-0.5 shrink-0">💡</span>
            <span>מצטערים, נשארת לבד בקבוצת השיתוף ולכן סגרנו אותה עבורך</span>
          </p>
        </div>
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
    </div>
  )
}
