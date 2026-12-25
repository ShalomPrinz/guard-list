import type { Citation, Member } from '../../../shared/types'
import { SearchX } from 'lucide-react'
import EmptyState from '../../../shared/ui/EmptyState'
import { useCitationAuthorLinks } from '../hooks/useCitationsStore'
import useCitationSections from '../hooks/useCitationSections'
import { resolveLinkedMemberId } from '../logic/citationSections'
import { isMine, isShareable } from '../logic/collection'
import { clearCitationAuthorLink, saveCitationAuthorLink } from '../storage/citationAuthorLinks'
import CitationCard from './CitationCard'
import CitationSection from './CitationSection'

interface Props {
  citations: Citation[]
  search: string
  currentUsername: string | null
  /** In a shared collection, so an own citation too long for it says so. */
  sharing: boolean
  selectionMode: boolean
  allMembers: Member[]
  onSelect: (citation: Citation) => void
  onEdit: (citation: Citation) => void
}

/** The citations that match the search, in sections by creator. */
export default function CitationList({
  citations,
  search,
  currentUsername,
  sharing,
  selectionMode,
  allMembers,
  onSelect,
  onEdit,
}: Props) {
  const authorLinks = useCitationAuthorLinks()
  const { sections, getSectionVisible, loadMore, registerSentinel } = useCitationSections(
    citations,
    currentUsername,
    search,
  )

  function handleLinkChange(citation: Citation, memberId: string) {
    if (!citation.author) return
    if (memberId) saveCitationAuthorLink(citation.author, memberId)
    else clearCitationAuthorLink(citation.author)
  }

  if (sections.length === 0 && search) {
    return <EmptyState icon={SearchX}>אין תוצאות לחיפוש זה.</EmptyState>
  }

  return (
    <div className="mb-4">
      {sections.map(({ key, isMine: mine, items }) => {
        const visible = getSectionVisible(key)
        return (
          <CitationSection
            key={key}
            label={mine ? 'הציטוטים שלי' : key}
            hasMore={items.length > visible}
            onSentinel={(el) => registerSentinel(key, el)}
            onLoadMore={() => loadMore(key)}
          >
            {items.slice(0, visible).map((citation) => (
              <CitationCard
                key={citation.id}
                citation={citation}
                currentUsername={currentUsername}
                selectionMode={selectionMode}
                allMembers={allMembers}
                linkedMemberId={resolveLinkedMemberId(authorLinks, citation.author)}
                note={
                  sharing && isMine(citation, currentUsername) && !isShareable(citation)
                    ? 'ארוך מדי לשיתוף, ולכן נשאר רק אצלך'
                    : undefined
                }
                onSelect={onSelect}
                onEdit={onEdit}
                onLinkChange={handleLinkChange}
              />
            ))}
          </CitationSection>
        )
      })}
    </div>
  )
}
