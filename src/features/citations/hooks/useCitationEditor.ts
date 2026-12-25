import { useState } from 'react'
import { getUsername } from '../../../services/userStorage'
import type { Citation, Member } from '../../../shared/types'
import type { EditState } from '../components/CitationEditModal'
import { linkedMemberIdAfterFormat, resolveLinkedMemberId } from '../logic/citationSections'
import { autoAuthorOf, fillAuthorFromWarrior, formatAuthorName } from '../logic/citations'
import { clearCitationAuthorLink, saveCitationAuthorLink } from '../storage/citationAuthorLinks'
import { deleteCitation, upsertCitation } from '../storage/citations'
import { useCitationAuthorLinks, useCitations } from './useCitationsStore'

/** The form that adds, edits and deletes the user's own citations; `editing` is null while it is closed. */
export function useCitationEditor(allMembers: Member[]) {
  const citations = useCitations()
  const authorLinks = useCitationAuthorLinks()
  const [editing, setEditing] = useState<EditState | null>(null)

  const memberName = (memberId: string) => allMembers.find((m) => m.id === memberId)?.name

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

  function save() {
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
        createdByUsername: getUsername() ?? undefined,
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

  function remove(id: string) {
    deleteCitation(id)
    setEditing(null)
  }

  function chooseWarrior(memberId: string) {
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

  function formatAuthor() {
    if (!editing) return
    const formatted = formatAuthorName(editing.author)
    const newLinkedMemberId = editing.warriorPicked
      ? editing.linkedMemberId
      : linkedMemberIdAfterFormat(authorLinks, editing.author, formatted, editing.linkedMemberId)
    setEditing((prev) =>
      prev ? { ...prev, author: formatted, linkedMemberId: newLinkedMemberId } : prev,
    )
  }

  return {
    editing,
    openEdit,
    openNew,
    change: (patch: Partial<EditState>) =>
      setEditing((prev) => (prev ? { ...prev, ...patch } : prev)),
    chooseWarrior,
    formatAuthor,
    save,
    remove,
    close: () => setEditing(null),
  }
}
