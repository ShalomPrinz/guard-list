import {
  guestLinkUrl,
  whatsAppShareUrl,
  citationFromGuestSubmission,
  joinInvitation,
} from './sharing'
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

describe('joinInvitation', () => {
  it('says what the link opens and ends with it', () => {
    expect(joinInvitation('https://x.app/join#t')).toMatch(
      /אוסף הציטוטים.*\nhttps:\/\/x\.app\/join#t$/,
    )
  })
})
