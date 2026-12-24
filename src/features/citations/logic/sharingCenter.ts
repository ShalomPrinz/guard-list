import type { Citation, GuestCitationSubmission } from '../../../shared/types'
import type { sendGroupInvitation } from '../storage/citationShare'
import { formatAuthorName } from './citations'

export type SendInviteResult = Awaited<ReturnType<typeof sendGroupInvitation>>

export const SERVER_UNREACHABLE_MESSAGE = 'אין כרגע חיבור לשרת — נסה שוב'

export interface SharingNotification {
  acceptedBy?: string
  rejectedBy?: string
}

export function guestLinkUrl(origin: string, username: string): string {
  return `${origin}/guest/${encodeURIComponent(username)}`
}

export function whatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

export function citationFromGuestSubmission(
  submission: GuestCitationSubmission,
  id: string,
  currentUser: string,
): Citation {
  return {
    id,
    text: submission.text,
    author: formatAuthorName(submission.author),
    usedInListIds: [],
    createdByUsername: currentUser || undefined,
  }
}

export function withoutSubmission(
  list: GuestCitationSubmission[] | null,
  submissionId: string,
): GuestCitationSubmission[] | null {
  return list ? list.filter((s) => s.id !== submissionId) : list
}

export function notificationMessage(notification: SharingNotification): string {
  return notification.acceptedBy
    ? `המשתמש ${notification.acceptedBy} הצטרף לקבוצה`
    : `המשתמש ${notification.rejectedBy} דחה את ההזמנה`
}

// Error toast text for a failed invite; null when it was sent.
export function sendInviteErrorMessage(result: SendInviteResult): string | null {
  if (result === 'sent') return null
  if (result === 'own_namespace') return 'לא ניתן להזמין את עצמך'
  if (result === 'already_have_outgoing') return 'כבר קיימת הזמנה ממתינה'
  if (result === 'target_has_pending') return 'למשתמש זה כבר יש הזמנה ממתינה'
  if (result === 'target_not_found') return 'לא קיים משתמש בשם זה — בדוק שהשם מאויית נכון'
  if (result === 'target_in_group') {
    return 'משתמש זה כבר שייך לקבוצת שיתוף — בקש ממנו להזמין אותך כדי לשתף איתו ציטוטים'
  }
  return 'שגיאה — נסה שוב'
}
