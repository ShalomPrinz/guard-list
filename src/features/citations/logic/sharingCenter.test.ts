import {
  guestLinkUrl,
  whatsAppShareUrl,
  citationFromGuestSubmission,
  withoutSubmission,
  notificationMessage,
  sendInviteErrorMessage,
} from './sharingCenter'
import type { GuestCitationSubmission } from '../../../shared/types'

const sub = (id: string): GuestCitationSubmission => ({
  id,
  text: `text-${id}`,
  author: `author-${id}`,
  submittedAt: 0,
})

describe('guestLinkUrl', () => {
  it('builds the guest page URL', () => {
    expect(guestLinkUrl('https://x.app', 'dan')).toBe('https://x.app/guest/dan')
  })

  it('encodes the username', () => {
    expect(guestLinkUrl('https://x.app', 'דן כהן')).toBe(
      `https://x.app/guest/${encodeURIComponent('דן כהן')}`,
    )
  })
})

describe('whatsAppShareUrl', () => {
  it('encodes the text into a wa.me link', () => {
    expect(whatsAppShareUrl('https://x.app/guest/dan')).toBe(
      'https://wa.me/?text=https%3A%2F%2Fx.app%2Fguest%2Fdan',
    )
  })
})

describe('citationFromGuestSubmission', () => {
  it('copies text and author with the given id and no uses', () => {
    expect(citationFromGuestSubmission(sub('a'), 'cid', 'dan')).toEqual({
      id: 'cid',
      text: 'text-a',
      author: 'author-a',
      usedInListIds: [],
      createdByUsername: 'dan',
    })
  })

  it('formats a full author name to initial + family name, as other citations are saved', () => {
    const submission = { ...sub('a'), author: '  יוסי ישראלי ' }
    expect(citationFromGuestSubmission(submission, 'cid', 'dan').author).toBe('י. ישראלי')
  })

  it('leaves createdByUsername undefined for an empty user', () => {
    expect(citationFromGuestSubmission(sub('a'), 'cid', '').createdByUsername).toBeUndefined()
  })
})

describe('withoutSubmission', () => {
  it('removes the matching submission', () => {
    expect(withoutSubmission([sub('a'), sub('b')], 'a')).toEqual([sub('b')])
  })

  it('keeps the list when nothing matches', () => {
    expect(withoutSubmission([sub('a')], 'z')).toEqual([sub('a')])
  })

  it('returns null for a null list', () => {
    expect(withoutSubmission(null, 'a')).toBeNull()
  })
})

describe('notificationMessage', () => {
  it('describes an acceptance', () => {
    expect(notificationMessage({ acceptedBy: 'dan' })).toBe('המשתמש dan הצטרף לקבוצה')
  })

  it('describes a rejection', () => {
    expect(notificationMessage({ rejectedBy: 'dan' })).toBe('המשתמש dan דחה את ההזמנה')
  })

  it('prefers the acceptance when both are set', () => {
    expect(notificationMessage({ acceptedBy: 'a', rejectedBy: 'b' })).toBe('המשתמש a הצטרף לקבוצה')
  })
})

describe('sendInviteErrorMessage', () => {
  it('returns null when sent', () => {
    expect(sendInviteErrorMessage('sent')).toBeNull()
  })

  it.each([
    ['own_namespace', 'לא ניתן להזמין את עצמך'],
    ['already_have_outgoing', 'כבר קיימת הזמנה ממתינה'],
    ['target_has_pending', 'למשתמש זה כבר יש הזמנה ממתינה'],
    ['target_not_found', 'לא קיים משתמש בשם זה — בדוק שהשם מאויית נכון'],
    [
      'target_in_group',
      'משתמש זה כבר שייך לקבוצת שיתוף — בקש ממנו להזמין אותך כדי לשתף איתו ציטוטים',
    ],
    ['error', 'שגיאה — נסה שוב'],
  ] as const)('maps %s to its message', (result, message) => {
    expect(sendInviteErrorMessage(result)).toBe(message)
  })
})
