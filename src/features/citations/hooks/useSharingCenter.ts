import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'react-toastify'
import {
  getLocalGroup,
  getLocalGroupInvitation,
  getOutgoingInvitation,
  clearOutgoingInvitation,
  sendGroupInvitation,
  acceptGroupInvitation,
  declineGroupInvitation,
  leaveGroup,
  loadSharingCenterUpdates,
} from '../storage/citationShare'
import { kvInvitationCancel } from '../../../services/cloudStorage'
import { sendInviteErrorMessage, type SharingNotification } from '../logic/sharingCenter'
import type { SharingGroup, GroupInvitation } from '../../../shared/types'

export type SharingLoadingAction =
  'accept' | 'decline' | 'sendInvite' | 'cancelInvite' | 'leave' | null

// Sharing-group state for the sharing center: the mount-time KV sync plus the group actions.
export function useSharingCenter() {
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [notification, setNotification] = useState<SharingNotification | null>(null)
  const [group, setGroup] = useState<SharingGroup | null>(null)
  const [invitation, setInvitation] = useState<GroupInvitation | null>(null)
  const [outgoing, setOutgoing] = useState<{ toUsername: string } | null>(null)
  const [showInviteInput, setShowInviteInput] = useState(false)
  const [inviteTarget, setInviteTarget] = useState('')
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false)
  const [loadingAction, setLoadingAction] = useState<SharingLoadingAction>(null)
  const [inviteCancelledBy, setInviteCancelledBy] = useState<string | null>(null)
  const [autoLeftMsg, setAutoLeftMsg] = useState(false)

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })

    async function load() {
      try {
        const sharingResult = await loadSharingCenterUpdates()
        if (sharingResult.acceptedBy || sharingResult.rejectedBy) {
          setNotification(sharingResult)
        }
        if (sharingResult.invitationCancelledBy) {
          setInviteCancelledBy(sharingResult.invitationCancelledBy)
        }
        if (sharingResult.autoLeftLoneGroup) {
          setAutoLeftMsg(true)
        }
        setGroup(getLocalGroup())
        setInvitation(getLocalGroupInvitation())
        setOutgoing(getOutgoingInvitation())
      } finally {
        setLoading(false)
      }
    }

    void load()
  }, [])

  function refreshState() {
    setGroup(getLocalGroup())
    setInvitation(getLocalGroupInvitation())
    setOutgoing(getOutgoingInvitation())
  }

  async function handleAccept() {
    if (!invitation) return
    const fromUsername = invitation.fromUsername
    setLoadingAction('accept')
    const result = await acceptGroupInvitation(invitation)
    if (result === 'cancelled') {
      setLoadingAction(null)
      setInviteCancelledBy(fromUsername)
      return
    }
    if (result === 'error') {
      setLoadingAction(null)
      toast.error('שגיאה בהצטרפות לקבוצה — נסה שוב')
      return
    }
    // localStorage is already up to date from acceptGroupInvitation — just re-read it
    refreshState()
    setLoadingAction(null)
    toast.success('הצטרפת לקבוצת השיתוף בהצלחה')
  }

  async function handleDecline() {
    if (!invitation) return
    setLoadingAction('decline')
    await declineGroupInvitation(invitation)
    refreshState()
    setLoadingAction(null)
    toast.success('ההזמנה נדחתה')
  }

  async function handleSendInvite() {
    const target = inviteTarget.trim()
    if (!target) return
    setLoadingAction('sendInvite')
    const result = await sendGroupInvitation(target)
    setLoadingAction(null)
    const errorMessage = sendInviteErrorMessage(result)
    if (errorMessage === null) {
      setShowInviteInput(false)
      setInviteTarget('')
      refreshState()
      toast.success('ההזמנה נשלחה בהצלחה')
    } else {
      toast.error(errorMessage)
    }
  }

  async function handleCancelInvite() {
    if (!outgoing) return
    setLoadingAction('cancelInvite')
    await kvInvitationCancel(outgoing.toUsername)
    clearOutgoingInvitation()
    refreshState()
    setLoadingAction(null)
    toast.success('ההזמנה בוטלה')
  }

  async function handleLeave() {
    setLoadingAction('leave')
    await leaveGroup()
    setLoadingAction(null)
    navigate('/citations')
  }

  return {
    loading,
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
