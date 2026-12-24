import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { upsertCitation, deleteCitation } from '../storage/citations'
import { saveCitationAuthorLink, clearCitationAuthorLink } from '../storage/citationAuthorLinks'
import { getUsername } from '../../../services/userStorage'
import { useGroups } from '../../groups/hooks/useGroups'
import { autoAuthorOf, fillAuthorFromWarrior, formatAuthorName } from '../logic/citations'
import { linkedMemberIdAfterFormat, resolveLinkedMemberId } from '../logic/citationSections'
import useSyncedCitations from '../hooks/useSyncedCitations'
import { useCitationAuthorLinks } from '../hooks/useCitationsStore'
import useCitationSections from '../hooks/useCitationSections'
import CitationCard from '../components/CitationCard'
import ServerUnreachableNotice from '../components/ServerUnreachableNotice'
import CitationSection from '../components/CitationSection'
import CitationEditModal, { type EditState } from '../components/CitationEditModal'
import { Plus, Quote, Search, SearchX, Users } from 'lucide-react'
import BottomBar from '../../../shared/ui/BottomBar'
import Button from '../../../shared/ui/Button'
import ConfirmDialog from '../../../shared/ui/ConfirmDialog'
import EmptyState from '../../../shared/ui/EmptyState'
import { inputClass } from '../../../shared/ui/Field'
import PageHeader from '../../../shared/ui/PageHeader'
import Spinner from '../../../shared/ui/Spinner'
import { cn } from '../../../shared/ui/cn'
import Screen from '../../../shared/ui/Screen'
import type { Citation, Member } from '../../../shared/types'

export default function CitationsScreen() {
  const navigate = useNavigate()
  const location = useLocation()
  const selectionMode =
    (location.state as { selectionMode?: boolean } | null)?.selectionMode ?? false

  const currentUsername = getUsername()

  // Declared before the sync hook so effect order (scroll, sync, section reset, observers) is unchanged
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  const { citations, syncStatus, retrySync } = useSyncedCitations()
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<EditState | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const { sections, getSectionVisible, loadMore, registerSentinel } = useCitationSections(
    citations,
    currentUsername,
    search,
  )

  const allMembers: Member[] = useGroups().flatMap((g) => g.members)
  const authorLinks = useCitationAuthorLinks()

  function handleInlineWarriorChange(citation: Citation, memberId: string) {
    if (!citation.author) return
    if (memberId) {
      saveCitationAuthorLink(citation.author, memberId)
    } else {
      clearCitationAuthorLink(citation.author)
    }
  }

  function memberName(memberId: string): string | undefined {
    return allMembers.find((m) => m.id === memberId)?.name
  }

  function openEdit(citation: Citation) {
    const linkedMemberId = resolveLinkedMemberId(authorLinks, citation.author)
    setEditing({
      id: citation.id,
      text: citation.text,
      author: citation.author,
      linkedMemberId,
      warriorPicked: false,
      autoAuthor: autoAuthorOf(citation.author, memberName(linkedMemberId)),
    })
  }

  function openNew() {
    setEditing({
      id: null,
      text: '',
      author: '',
      linkedMemberId: '',
      warriorPicked: false,
      autoAuthor: '',
    })
  }

  function handleSave() {
    if (!editing) return
    const text = editing.text.trim()
    if (!text) return
    const author = formatAuthorName(editing.author.trim())

    if (editing.id === null) {
      upsertCitation({
        id: crypto.randomUUID(),
        text,
        author,
        usedInListIds: [],
        createdByUsername: currentUsername ?? undefined,
      })
    } else {
      const existing = citations.find((c) => c.id === editing.id)
      if (existing) {
        upsertCitation({ ...existing, text, author })
      }
    }

    // Save / clear warrior link for the (new) author string
    if (author) {
      if (editing.linkedMemberId) {
        saveCitationAuthorLink(author, editing.linkedMemberId)
      } else {
        clearCitationAuthorLink(author)
      }
    }

    setEditing(null)
  }

  function handleDelete(id: string) {
    deleteCitation(id)
    setConfirmDeleteId(null)
    setEditing(null)
  }

  function handleSelect(citation: Citation) {
    navigate('/schedule/new/step4', { state: { selectedCitation: citation } })
  }

  function handleWarriorChange(memberId: string) {
    setEditing((prev) =>
      prev
        ? {
            ...prev,
            linkedMemberId: memberId,
            warriorPicked: true,
            ...fillAuthorFromWarrior(prev.author, prev.autoAuthor, memberName(memberId)),
          }
        : prev,
    )
  }

  function handleAuthorBlur() {
    if (!editing) return
    const formatted = formatAuthorName(editing.author)
    const newLinkedMemberId = editing.warriorPicked
      ? editing.linkedMemberId
      : linkedMemberIdAfterFormat(authorLinks, editing.author, formatted, editing.linkedMemberId)
    setEditing((prev) =>
      prev ? { ...prev, author: formatted, linkedMemberId: newLinkedMemberId } : prev,
    )
  }

  return (
    <Screen>
      <PageHeader
        title={selectionMode ? 'בחר ציטוט' : 'ציטוטים'}
        onBack={() => navigate(selectionMode ? '/schedule/new/step4' : '/')}
        action={
          !selectionMode && (
            <Button
              variant="ghost"
              icon={Users}
              onClick={() => navigate('/sharing-center')}
              className="-me-2 !text-accent-text"
            >
              מרכז השיתוף
            </Button>
          )
        }
      />

      <div className="relative mb-4">
        <Search
          aria-hidden
          className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-fg-muted"
        />
        <input
          type="search"
          aria-label="חיפוש ציטוטים"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="חיפוש לפי טקסט או מחבר..."
          className={cn(inputClass, 'pr-10')}
        />
      </div>

      {syncStatus === 'syncing' && (
        <p className="mb-2 flex items-center justify-center gap-2 text-sm text-fg-muted">
          <Spinner />
          מסנכרן ציטוטים...
        </p>
      )}

      {syncStatus === 'failed' && (
        <ServerUnreachableNotice onRetry={retrySync}>
          אין כרגע חיבור לשרת, ולכן ציטוטים חדשים מחברי הקבוצה לא יופיעו.
        </ServerUnreachableNotice>
      )}

      {/* Citations list */}
      {citations.length === 0 && syncStatus !== 'syncing' ? (
        <EmptyState icon={Quote}>אין ציטוטים עדיין.</EmptyState>
      ) : sections.length === 0 && search ? (
        <EmptyState icon={SearchX}>אין תוצאות לחיפוש זה.</EmptyState>
      ) : (
        // Sectioned view (search filter applied per-section)
        <div className="mb-4">
          {sections.map(({ key: sectionKey, isMine, items: sectionItems }) => {
            const visCount = getSectionVisible(sectionKey)
            return (
              <CitationSection
                key={sectionKey}
                label={isMine ? 'הציטוטים שלי' : sectionKey}
                hasMore={sectionItems.length > visCount}
                onSentinel={(el) => {
                  registerSentinel(sectionKey, el)
                }}
                onLoadMore={() => loadMore(sectionKey)}
              >
                {sectionItems.slice(0, visCount).map((citation) => (
                  <CitationCard
                    key={citation.id}
                    citation={citation}
                    currentUsername={currentUsername}
                    selectionMode={selectionMode}
                    allMembers={allMembers}
                    linkedMemberId={resolveLinkedMemberId(authorLinks, citation.author)}
                    onSelect={handleSelect}
                    onEdit={openEdit}
                    onLinkChange={handleInlineWarriorChange}
                  />
                ))}
              </CitationSection>
            )
          })}
        </div>
      )}

      {/* Add button (non-selection mode only) */}
      {!selectionMode && (
        <BottomBar>
          <Button size="lg" icon={Plus} fullWidth onClick={openNew}>
            הוסף ציטוט
          </Button>
        </BottomBar>
      )}

      {/* Edit / Add modal */}
      {editing !== null && (
        <CitationEditModal
          editing={editing}
          allMembers={allMembers}
          onChange={(patch) => setEditing((prev) => (prev ? { ...prev, ...patch } : prev))}
          onWarriorChange={handleWarriorChange}
          onAuthorBlur={handleAuthorBlur}
          onDelete={() => setConfirmDeleteId(editing.id)}
          onClose={() => setEditing(null)}
          onSave={handleSave}
        />
      )}

      {/* Delete confirmation */}
      {confirmDeleteId && (
        <ConfirmDialog
          message="למחוק את הציטוט?"
          onConfirm={() => handleDelete(confirmDeleteId)}
          onCancel={() => setConfirmDeleteId(null)}
        />
      )}
    </Screen>
  )
}
