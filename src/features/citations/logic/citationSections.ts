import type { Citation } from '../../../shared/types'

export const SECTION_INITIAL = 3
export const SECTION_LOAD_MORE = 10

export interface CitationSectionData {
  key: string
  isMine: boolean
  items: Citation[]
}

export function meSectionKey(currentUsername: string | null): string {
  return currentUsername ?? '__me__'
}

/** A legacy citation (no creator) counts as the current user's. */
export function isOwnCitation(citation: Citation, currentUsername: string | null): boolean {
  return !citation.createdByUsername || citation.createdByUsername === currentUsername
}

export function getOtherUsernames(citations: Citation[], currentUsername: string | null): string[] {
  return [
    ...new Set(
      citations
        .filter((c) => c.createdByUsername && c.createdByUsername !== currentUsername)
        .map((c) => c.createdByUsername!),
    ),
  ]
}

export function getSectionItems(
  citations: Citation[],
  key: string,
  currentUsername: string | null,
  search: string,
): Citation[] {
  const base =
    key === meSectionKey(currentUsername)
      ? citations.filter((c) => isOwnCitation(c, currentUsername))
      : citations.filter((c) => c.createdByUsername === key)
  return base.filter((c) => !search || c.text.includes(search) || c.author.includes(search))
}

/** "Mine" first, then one section per other creator; empty sections are dropped. */
export function buildCitationSections(
  citations: Citation[],
  currentUsername: string | null,
  search: string,
): CitationSectionData[] {
  const meKey = meSectionKey(currentUsername)
  const sections: CitationSectionData[] = []
  for (const key of [meKey, ...getOtherUsernames(citations, currentUsername)]) {
    const items = getSectionItems(citations, key, currentUsername, search)
    if (items.length > 0) {
      sections.push({ key, isMine: key === meKey, items })
    }
  }
  return sections
}

export function loadMoreCount(current: number | undefined): number {
  return (current ?? SECTION_INITIAL) + SECTION_LOAD_MORE
}

export function scrollMoreCount(current: number | undefined, total: number): number {
  return Math.min(loadMoreCount(current), total)
}

export function resolveLinkedMemberId(authorLinks: Record<string, string>, author: string): string {
  const link = authorLinks[author]
  return link && link !== 'skip' ? link : ''
}

/** Carries over the link stored for the formatted author when formatting changed it. */
export function linkedMemberIdAfterFormat(
  authorLinks: Record<string, string>,
  author: string,
  formatted: string,
  linkedMemberId: string,
): string {
  return formatted !== author
    ? resolveLinkedMemberId(authorLinks, formatted) || linkedMemberId
    : linkedMemberId
}

export function showsAuthorPreview(author: string): boolean {
  return author.trim().split(/\s+/).length > 1
}
