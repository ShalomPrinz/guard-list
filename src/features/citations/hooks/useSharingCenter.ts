import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'react-toastify'
import {
  clearOutgoingInvitation,
  getLocalGroupInvitation,
  getOutgoingInvitation,
  sendGroupInvitation,
  acceptGroupInvitation,
  declineGroupInvitation,
  leaveGroup,
  loadSharingCenterUpdates,
} from '../storage/citationShare'
import { cancelSentInvitation } from '../../../services/sharing'
import {
  SERVER_UNREACHABLE_MESSAGE,
  sendInviteErrorMessage,
  type SharingNotification,
} from '../logic/sharingCenter'
import { useLocalGroup, useLocalGroupInvitation, useOutgoingInvitation } from './useCitationsStore'

export type SharingLoadingAction =
  'accept' | 'decline' | 'sendInvite' | 'cancelInvite' | 'leave' | null

export type SyncStatus = 'syncing' | 'done' | 'failed'

// Sharing-group state for the sharing center: saved state at once, a KV sync behind it, and the group actions.
export function useSharingCenter() {
  const navigate = useNavigate()

  const [syncStatus, setSyncStatus] = useState<SyncStatus>('syncing')
  // Resolves to whether the latest sync reached the server; never rejects.
  const latestSync = useRef<Promise<boolean>>(Promise.resolve(false))
  const [notification, setNotification] = useState<SharingNotification | null>(null)
  const group = useLocalGroup()
  const invitation = useLocalGroupInvitation()
  const outgoing = useOutgoingInvitation()
  const [showInviteInput, setShowInviteInput] = useState(false)
  const [inviteTarget, setInviteTarget] = useState('')
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false)
  const [loadingAction, setLoadingAction] = useState<SharingLoadingAction>(null)
  const [inviteCancelledBy, setInviteCancelledBy] = useState<string | null>(null)
  const [autoLeftMsg, setAutoLeftMsg] = useState(false)

  const sync = useCallback((): Promise<boolean> => {
    setSyncStatus('syncing')
    latestSync.current = loadSharingCenterUpdates().then(
      (updates) => {
        if (updates.acceptedBy || updates.rejectedBy) setNotification(updates)
        if (updates.invitationCancelledBy) setInviteCancelledBy(updates.invitationCancelledBy)
        if (updates.autoLeftLoneGroup) setAutoLeftMsg(true)
        setSyncStatus('done')
        return true
      },
      () => {
        setSyncStatus('failed')
        return false
      },
    )
    return latestSync.current
  }, [])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
    void sync()
  }, [sync])

  // An action starts only after a sync that reached the server, so neither can undo the other;
  // it then reads the saved state itself, which that sync may have changed.
  async function runAction(name: SharingLoadingAction, action: () => Promise<void>) {
    setLoadingAction(name)
    try {
      const reached = await (syncStatus === 'failed' ? sync() : latestSync.current)
      if (reached) await action()
      else toast.error(SERVER_UNREACHABLE_MESSAGE)
    } finally {
      setLoadingAction(null)
    }
  }

  const handleAccept = () =>
    runAction('accept', async () => {
      const pending = getLocalGroupInvitation()
      if (!pending) return
      const result = await acceptGroupInvitation(pending)
      if (result === 'cancelled') setInviteCancelledBy(pending.fromUsername)
      else if (result === 'error') toast.error('שגיאה בהצטרפות לקבוצה — נסה שוב')
      else toast.success('הצטרפת לקבוצת השיתוף בהצלחה')
    })

  const handleDecline = () =>
    runAction('decline', async () => {
      const pending = getLocalGroupInvitation()
      if (!pending) return
      await declineGroupInvitation(pending)
      toast.success('ההזמנה נדחתה')
    })

  const handleSendInvite = () =>
    runAction('sendInvite', async () => {
      const target = inviteTarget.trim()
      // An invitation that just arrived replaces the invite form and is answered first.
      if (!target || getLocalGroupInvitation() !== null) return
      const errorMessage = sendInviteErrorMessage(await sendGroupInvitation(target))
      if (errorMessage !== null) {
        toast.error(errorMessage)
        return
      }
      setShowInviteInput(false)
      setInviteTarget('')
      toast.success('ההזמנה נשלחה בהצלחה')
    })

  const handleCancelInvite = () =>
    runAction('cancelInvite', async () => {
      const sent = getOutgoingInvitation()
      if (!sent) return
      await cancelSentInvitation(sent.toUsername)
      clearOutgoingInvitation()
      toast.success('ההזמנה בוטלה')
    })

  const handleLeave = () =>
    runAction('leave', async () => {
      await leaveGroup()
      navigate('/citations')
    })

  return {
    syncStatus,
    retrySync: () => void sync(),
    notification,
    dismissNotification: () => setNotification(null),
    group,
    invitation,
    outgoing,
    showInviteInput,
    toggleInviteInput: () => setShowInviteInput((v) => !v),
    inviteTarget,
    setInviteTarget,
    showLeaveConfirm,
    openLeaveConfirm: () => setShowLeaveConfirm(true),
    closeLeaveConfirm: () => setShowLeaveConfirm(false),
    loadingAction,
    inviteCancelledBy,
    autoLeftMsg,
    handleAccept,
    handleDecline,
    handleSendInvite,
    handleCancelInvite,
    handleLeave,
  }
}
