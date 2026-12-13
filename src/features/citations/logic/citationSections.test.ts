import { describe, it, expect } from 'vitest'
import {
  SECTION_INITIAL,
  SECTION_LOAD_MORE,
  buildCitationSections,
  getOtherUsernames,
  getSectionItems,
  isOwnCitation,
  linkedMemberIdAfterFormat,
  loadMoreCount,
  meSectionKey,
  resolveLinkedMemberId,
  scrollMoreCount,
  showsAuthorPreview,
} from './citationSections'
import type { Citation } from '../../../shared/types'

function cit(id: string, overrides: Partial<Citation> = {}): Citation {
  return { id, text: `text ${id}`, author: `author ${id}`, usedInListIds: [], ...overrides }
}

describe('meSectionKey', () => {
  it('uses the username when there is one', () => {
    expect(meSectionKey('dan')).toBe('dan')
  })

  it('falls back to __me__ without a username', () => {
    expect(meSectionKey(null)).toBe('__me__')
  })
})

describe('isOwnCitation', () => {
  it('treats a legacy citation (no creator) as own', () => {
    expect(isOwnCitation(cit('a'), 'dan')).toBe(true)
    expect(isOwnCitation(cit('a'), null)).toBe(true)
  })

  it('matches the creator against the current username', () => {
    expect(isOwnCitation(cit('a', { createdByUsername: 'dan' }), 'dan')).toBe(true)
    expect(isOwnCitation(cit('a', { createdByUsername: 'roni' }), 'dan')).toBe(false)
    expect(isOwnCitation(cit('a', { createdByUsername: 'roni' }), null)).toBe(false)
  })
})

describe('getOtherUsernames', () => {
  it('returns each other creator once, in first-seen order', () => {
    const citations = [
      cit('1', { createdByUsername: 'roni' }),
      cit('2', { createdByUsername: 'dan' }),
      cit('3'),
      cit('4', { createdByUsername: 'avi' }),
      cit('5', { createdByUsername: 'roni' }),
    ]
    expect(getOtherUsernames(citations, 'dan')).toEqual(['roni', 'avi'])
  })

  it('returns an empty list when every citation is own or legacy', () => {
    expect(getOtherUsernames([cit('1'), cit('2', { createdByUsername: 'dan' })], 'dan')).toEqual([])
  })
})

describe('getSectionItems', () => {
  const citations = [
    cit('1'),
    cit('2', { createdByUsername: 'dan', text: 'שלום עולם' }),
    cit('3', { createdByUsername: 'roni', author: 'ר. כהן' }),
    cit('4', { createdByUsername: 'roni', text: 'בוקר טוב' }),
  ]

  it('puts own and legacy citations in the me section', () => {
    expect(getSectionItems(citations, 'dan', 'dan', '').map((c) => c.id)).toEqual(['1', '2'])
  })

  it('uses __me__ as the me section without a username', () => {
    expect(getSectionItems(citations, '__me__', null, '').map((c) => c.id)).toEqual(['1'])
  })

  it('puts another creator’s citations in their section', () => {
    expect(getSectionItems(citations, 'roni', 'dan', '').map((c) => c.id)).toEqual(['3', '4'])
  })

  it('filters by text', () => {
    expect(getSectionItems(citations, 'dan', 'dan', 'שלום').map((c) => c.id)).toEqual(['2'])
  })

  it('filters by author', () => {
    expect(getSectionItems(citations, 'roni', 'dan', 'כהן').map((c) => c.id)).toEqual(['3'])
  })

  it('returns nothing when the search matches nothing', () => {
    expect(getSectionItems(citations, 'roni', 'dan', 'xyz')).toEqual([])
  })
})

describe('buildCitationSections', () => {
  it('puts the me section first, then other creators', () => {
    const citations = [
      cit('1', { createdByUsername: 'roni' }),
      cit('2', { createdByUsername: 'dan' }),
      cit('3', { createdByUsername: 'avi' }),
    ]
    const sections = buildCitationSections(citations, 'dan', '')
    expect(sections.map((s) => [s.key, s.isMine, s.items.map((c) => c.id)])).toEqual([
      ['dan', true, ['2']],
      ['roni', false, ['1']],
      ['avi', false, ['3']],
    ])
  })

  it('drops empty sections, the me section included', () => {
    const citations = [cit('1', { createdByUsername: 'roni' })]
    expect(buildCitationSections(citations, 'dan', '').map((s) => s.key)).toEqual(['roni'])
  })

  it('drops sections the search empties', () => {
    const citations = [
      cit('1', { createdByUsername: 'dan', text: 'match' }),
      cit('2', { createdByUsername: 'roni', text: 'other' }),
    ]
    expect(buildCitationSections(citations, 'dan', 'match').map((s) => s.key)).toEqual(['dan'])
  })

  it('returns no sections for no citations', () => {
    expect(buildCitationSections([], null, '')).toEqual([])
  })

  it('keys the me section __me__ without a username', () => {
    const sections = buildCitationSections([cit('1')], null, '')
    expect(sections).toEqual([{ key: '__me__', isMine: true, items: [cit('1')] }])
  })
})

describe('loadMoreCount / scrollMoreCount', () => {
  it('adds a page to the initial count when nothing is set', () => {
    expect(loadMoreCount(undefined)).toBe(SECTION_INITIAL + SECTION_LOAD_MORE)
  })

  it('adds a page to the current count', () => {
    expect(loadMoreCount(13)).toBe(13 + SECTION_LOAD_MORE)
  })

  it('caps the scroll count at the section size', () => {
    expect(scrollMoreCount(13, 15)).toBe(15)
    expect(scrollMoreCount(undefined, 100)).toBe(SECTION_INITIAL + SECTION_LOAD_MORE)
  })
})

describe('resolveLinkedMemberId', () => {
  const links = { 'י. ישראלי': 'm1', 'ד. כהן': 'skip' }

  it('returns the linked member id', () => {
    expect(resolveLinkedMemberId(links, 'י. ישראלי')).toBe('m1')
  })

  it('returns empty for a skip marker', () => {
    expect(resolveLinkedMemberId(links, 'ד. כהן')).toBe('')
  })

  it('returns empty for an unknown author', () => {
    expect(resolveLinkedMemberId(links, 'אחר')).toBe('')
  })
})

describe('linkedMemberIdAfterFormat', () => {
  const links = { 'י. ישראלי': 'm1', 'ד. כהן': 'skip' }

  it('keeps the current link when formatting changed nothing', () => {
    expect(linkedMemberIdAfterFormat(links, 'י. ישראלי', 'י. ישראלי', 'm2')).toBe('m2')
  })

  it('takes the formatted author’s stored link when formatting changed it', () => {
    expect(linkedMemberIdAfterFormat(links, 'יוסי ישראלי', 'י. ישראלי', 'm2')).toBe('m1')
  })

  it('keeps the current link when the formatted author has none', () => {
    expect(linkedMemberIdAfterFormat(links, 'דוד כהן', 'ד. כהן', 'm2')).toBe('m2')
    expect(linkedMemberIdAfterFormat(links, 'משה לוי', 'מ. לוי', '')).toBe('')
  })
})

describe('showsAuthorPreview', () => {
  it('shows for more than one word', () => {
    expect(showsAuthorPreview('יוסי ישראלי')).toBe(true)
    expect(showsAuthorPreview('  יוסי   ישראלי  ')).toBe(true)
  })

  it('hides for one word or empty', () => {
    expect(showsAuthorPreview('ישראלי')).toBe(false)
    expect(showsAuthorPreview(' ישראלי ')).toBe(false)
    expect(showsAuthorPreview('')).toBe(false)
  })
})
