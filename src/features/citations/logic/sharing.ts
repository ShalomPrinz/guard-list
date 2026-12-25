import type { Citation, GuestCitationSubmission } from '../../../shared/types'
import { formatAuthorName } from './citations'

export const SERVER_UNREACHABLE_MESSAGE = 'אין כרגע חיבור לשרת — נסה שוב'

export function guestLinkUrl(origin: string, username: string): string {
  return `${origin}/guest/${encodeURIComponent(username)}`
}

export function whatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

/** The WhatsApp message around a join link, which says nothing about itself. */
export function joinInvitation(joinUrl: string): string {
  return `הצטרף לאוסף הציטוטים המשותף שלנו:\n${joinUrl}`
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
