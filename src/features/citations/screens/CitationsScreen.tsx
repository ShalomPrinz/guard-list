import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { getCitations, upsertCitation, deleteCitation } from '../storage/citations'
import {
  getCitationAuthorLinks,
  saveCitationAuthorLink,
  clearCitationAuthorLink,
} from '../storage/citationAuthorLinks'
import { getUsername } from '../../../services/userStorage'
import { getGroups } from '../../groups/storage/groups'
import { formatAuthorName } from '../logic/citations'
import { linkedMemberIdAfterFormat, resolveLinkedMemberId } from '../logic/citationSections'
import useSyncedCitations from '../hooks/useSyncedCitations'
import useCitationSections from '../hooks/useCitationSections'
import CitationCard from '../components/CitationCard'
import CitationSection from '../components/CitationSection'
import CitationEditModal, { type EditState } from '../components/CitationEditModal'
import ConfirmDialog from '../../../shared/ui/ConfirmDialog'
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

  const { citations, setCitations, loading } = useSyncedCitations()
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<EditState | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const { sections, getSectionVisible, loadMore, registerSentinel } = useCitationSections(
    citations,
    currentUsername,
    search,
  )

  const allMembers: Member[] = getGroups().flatMap((g) => g.members)
  const [authorLinks, setAuthorLinks] = useState(() => getCitationAuthorLinks())

  function handleInlineWarriorChange(citation: Citation, memberId: string) {
    if (!citation.author) return
    if (memberId) {
      saveCitationAuthorLink(citation.author, memberId)
    } else {
      clearCitationAuthorLink(citation.author)
    }
    setAuthorLinks(getCitationAuthorLinks())
  }

  function openEdit(citation: Citation) {
    setEditing({
      id: citation.id,
      text: citation.text,
      author: citation.author,
      linkedMemberId: resolveLinkedMemberId(authorLinks, citation.author),
    })
  }

  function openNew() {
    setEditing({ id: null, text: '', author: '', linkedMemberId: '' })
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

    setCitations(getCitations())
    setAuthorLinks(getCitationAuthorLinks())
    setEditing(null)
  }

  function handleDelete(id: string) {
    deleteCitation(id)
    setCitations(getCitations())
    setConfirmDeleteId(null)
    setEditing(null)
  }

  function handleSelect(citation: Citation) {
    navigate('/schedule/new/step4', { state: { selectedCitation: citation } })
  }

  function handleAuthorBlur() {
    if (!editing) return
    const formatted = formatAuthorName(editing.author)
    const newLinkedMemberId = linkedMemberIdAfterFormat(
      authorLinks,
      editing.author,
      formatted,
      editing.linkedMemberId,
    )
    setEditing((prev) =>
      prev ? { ...prev, author: formatted, linkedMemberId: newLinkedMemberId } : prev,
    )
  }

  return (
    <div className="animate-fadein mx-auto max-w-lg px-4 py-6">
      {/* Header */}
      <div className="mb-6 flex items-center gap-3">
        <button
          onClick={() => navigate(selectionMode ? '/schedule/new/step4' : '/')}
          className="min-h-[44px] px-1 text-sm text-gray-500 dark:text-gray-400 active:text-gray-700 dark:active:text-gray-200"
        >
          ←
        </button>
        <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">
          {selectionMode ? 'בחר ציטוט' : 'ציטוטים'}
        </h1>
      </div>

      {/* Search */}
      <div className="mb-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="חיפוש לפי טקסט או מחבר..."
          className="w-full rounded-xl bg-gray-100 px-4 py-2.5 text-sm text-gray-900 outline-none ring-1 ring-gray-300 focus:ring-blue-500 dark:bg-gray-800 dark:text-gray-100 dark:placeholder-gray-500 dark:ring-gray-600"
        />
      </div>

      {/* Sharing center button (non-selection mode only) */}
      {!selectionMode && (
        <button
          onClick={() => navigate('/sharing-center')}
          className="mb-4 min-h-[44px] w-full rounded-2xl border border-gray-300 py-3 text-sm font-medium text-gray-700 active:bg-gray-50 dark:border-gray-600 dark:text-gray-300 dark:active:bg-gray-700"
        >
          🤝 מרכז השיתוף
        </button>
      )}

      {/* Loading indicator */}
      {loading && (
        <div className="mb-2 text-center text-xs text-gray-400 dark:text-gray-500">
          מסנכרן ציטוטים...
        </div>
      )}

      {/* Citations list */}
      {citations.length === 0 && !loading ? (
        <p className="rounded-2xl border border-dashed border-gray-200 py-8 text-center text-sm text-gray-400 dark:border-gray-700 dark:text-gray-500">
          אין ציטוטים עדיין.
        </p>
      ) : sections.length === 0 && search ? (
        <p className="rounded-2xl border border-dashed border-gray-200 py-8 text-center text-sm text-gray-400 dark:border-gray-700 dark:text-gray-500">
          אין תוצאות לחיפוש זה.
        </p>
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
        <button
          onClick={openNew}
          className="w-full rounded-2xl bg-blue-600 py-3 text-sm font-semibold text-white active:bg-blue-700"
        >
          + הוסף ציטוט
        </button>
      )}

      {/* Edit / Add modal */}
      {editing !== null && (
        <CitationEditModal
          editing={editing}
          allMembers={allMembers}
          onChange={(patch) => setEditing((prev) => (prev ? { ...prev, ...patch } : prev))}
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
    </div>
  )
}
