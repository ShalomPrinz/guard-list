import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getGroupById, upsertGroup } from '../storage/groups'
import { parseNames } from '../logic/parseNames'
import { isCommander, isWarrior, rankLabel } from '../logic/roles'
import type { Group, Member } from '../../../shared/types'
import ConfirmDialog from '../../../shared/ui/ConfirmDialog'
import AvailabilityToggle from '../components/AvailabilityToggle'
import { Check, Crown, Pencil, Plus, UserPlus, X } from 'lucide-react'
import Button from '../../../shared/ui/Button'
import Field, { inputClass } from '../../../shared/ui/Field'
import IconButton from '../../../shared/ui/IconButton'
import { List } from '../../../shared/ui/ListRow'
import NotFound from '../../../shared/ui/NotFound'
import PageHeader from '../../../shared/ui/PageHeader'
import { cn } from '../../../shared/ui/cn'
import { cursorAtEnd } from '../../../shared/ui/cursorAtEnd'
import Screen from '../../../shared/ui/Screen'

/** What a bulk add did: how many names went in and how many were already there. */
function bulkNote(added: number, skipped: number) {
  if (added === 0) return { text: 'כל השמות כבר בקבוצה', skipped: true }
  const addedText = added === 1 ? 'נוסף חבר אחד' : `נוספו ${added} חברים`
  if (skipped === 0) return { text: addedText, skipped: false }
  const skippedText = skipped === 1 ? 'שם אחד כבר היה בקבוצה' : `${skipped} כבר היו בקבוצה`
  return { text: `${addedText}, ${skippedText}`, skipped: false }
}

export default function GroupEditScreen() {
  const { groupId } = useParams<{ groupId: string }>()
  const navigate = useNavigate()

  const [group, setGroup] = useState<Group | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [newMemberName, setNewMemberName] = useState('')
  const [addNote, setAddNote] = useState<{ text: string; skipped: boolean } | null>(null)
  const [bulkText, setBulkText] = useState('')
  const [showBulk, setShowBulk] = useState(false)
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null)
  const [editingValue, setEditingValue] = useState('')
  const [confirmDeleteMember, setConfirmDeleteMember] = useState<Member | null>(null)
  const [savedFlash, setSavedFlash] = useState(false)
  const addInputRef = useRef<HTMLInputElement>(null)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isFirstMount = useRef(true)

  useEffect(() => {
    if (!groupId) {
      setNotFound(true)
      return
    }
    const found = getGroupById(groupId)
    if (!found) {
      setNotFound(true)
      return
    }
    setGroup(found)
  }, [groupId])

  // Autosave on every group state change (skip the initial load)
  const showSaved = useCallback(() => {
    setSavedFlash(true)
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => setSavedFlash(false), 2000)
  }, [])

  useEffect(() => {
    if (!group) return
    if (isFirstMount.current) {
      isFirstMount.current = false
      return
    }
    upsertGroup(group)
    showSaved()
  }, [group, showSaved])

  function updateGroupName(name: string) {
    setGroup((prev) => (prev ? { ...prev, name } : prev))
  }

  function toggleAvailability(memberId: string) {
    setGroup((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        members: prev.members.map((m) =>
          m.id === memberId
            ? { ...m, availability: m.availability === 'base' ? 'home' : 'base' }
            : m,
        ),
      }
    })
  }

  function startRename(member: Member) {
    setEditingMemberId(member.id)
    setEditingValue(member.name)
  }

  function commitRename(memberId: string) {
    const trimmed = editingValue.trim()
    if (!trimmed) {
      setEditingMemberId(null)
      return
    }
    setGroup((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        members: prev.members.map((m) => (m.id === memberId ? { ...m, name: trimmed } : m)),
      }
    })
    setEditingMemberId(null)
  }

  function deleteMember(memberId: string) {
    setGroup((prev) => {
      if (!prev) return prev
      return { ...prev, members: prev.members.filter((m) => m.id !== memberId) }
    })
    setConfirmDeleteMember(null)
  }

  function addMember() {
    const name = newMemberName.trim()
    if (!name) return
    // Keeps the keyboard open for the next name
    addInputRef.current?.focus()
    const exists = group?.members.some((m) => m.name.toLowerCase() === name.toLowerCase())
    if (exists) {
      setAddNote({ text: `"${name}" כבר בקבוצה`, skipped: true })
      return
    }
    const member: Member = { id: crypto.randomUUID(), name, availability: 'base', role: 'warrior' }
    setGroup((prev) => (prev ? { ...prev, members: [...prev.members, member] } : prev))
    setNewMemberName('')
    setAddNote({ text: `"${name}" נוסף לרשימה`, skipped: false })
  }

  function handleBulkAdd() {
    const parsed = parseNames(bulkText)
    const existingNames = group?.members.map((m) => m.name.toLowerCase()) ?? []

    const newMembers = parsed
      .filter((name) => !existingNames.includes(name.toLowerCase()))
      .map((name) => ({
        id: crypto.randomUUID(),
        name,
        availability: 'base' as const,
        role: 'warrior' as const,
      }))

    if (newMembers.length > 0) {
      setGroup((prev) => (prev ? { ...prev, members: [...prev.members, ...newMembers] } : prev))
    }
    if (parsed.length > 0)
      setAddNote(bulkNote(newMembers.length, parsed.length - newMembers.length))
    setBulkText('')
    setShowBulk(false)
  }

  if (notFound) {
    return <NotFound message="קבוצה לא נמצאה." onHome={() => navigate('/')} />
  }

  if (!group) return null

  const baseCount = group.members.filter((m) => m.availability === 'base').length
  const homeCount = group.members.length - baseCount
  const commanders = group.members.filter(isCommander)
  const warriors = group.members.filter(isWarrior)

  function renderMemberRow(member: Member) {
    return (
      <li key={member.id} className="flex min-h-[60px] items-center gap-2 px-3 py-2">
        <AvailabilityToggle
          status={member.availability}
          onChange={() => toggleAvailability(member.id)}
        />

        {/* Name — inline edit */}
        {editingMemberId === member.id ? (
          <input
            autoFocus
            ref={cursorAtEnd}
            aria-label="שם החבר"
            value={editingValue}
            onChange={(e) => setEditingValue(e.target.value)}
            onBlur={() => commitRename(member.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename(member.id)
              if (e.key === 'Escape') setEditingMemberId(null)
            }}
            className={cn(inputClass, 'min-w-0 flex-1')}
          />
        ) : (
          <button
            onClick={() => startRename(member)}
            className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl px-2 text-start text-base text-fg transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <span className="truncate">{member.name}</span>
            <Pencil aria-hidden className="h-4 w-4 shrink-0 text-fg-muted/70" />
          </button>
        )}

        {isCommander(member) && (
          <span className="shrink-0 text-sm text-fg-muted">{rankLabel(member)}</span>
        )}

        <IconButton
          icon={X}
          label="הסר חבר"
          variant="danger"
          onClick={() => setConfirmDeleteMember(member)}
        />
      </li>
    )
  }

  const emptyNote = 'rounded-2xl border border-dashed border-line px-4 py-3 text-sm text-fg-muted'

  return (
    <Screen>
      <PageHeader
        title="עריכת קבוצה"
        onBack={() => navigate('/')}
        action={
          <span
            aria-live="polite"
            className={cn(
              'flex items-center gap-1 text-sm font-medium text-success-text transition-opacity duration-300',
              savedFlash ? 'opacity-100' : 'opacity-0',
            )}
          >
            <Check aria-hidden className="h-4 w-4" />
            נשמר
          </span>
        }
      />

      <Field
        label="שם הקבוצה"
        type="text"
        value={group.name}
        onChange={(e) => updateGroupName(e.target.value)}
        className="mb-6"
      />

      <h2 className="mb-3 text-base font-semibold text-fg">
        חברים — {baseCount} בסיס / {homeCount} בית
      </h2>

      {/* Add member */}
      <div className="flex gap-2">
        <input
          ref={addInputRef}
          type="text"
          aria-label="שם חבר חדש"
          value={newMemberName}
          onChange={(e) => {
            setNewMemberName(e.target.value)
            setAddNote(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') addMember()
          }}
          placeholder="הוסף חבר…"
          className={cn(inputClass, 'min-w-0 flex-1')}
        />
        <Button icon={Plus} onClick={addMember} disabled={!newMemberName.trim()}>
          הוסף
        </Button>
      </div>
      <p
        role="status"
        className={cn(
          'text-sm',
          addNote && 'mt-2',
          addNote?.skipped ? 'text-warning-text' : 'text-success-text',
        )}
      >
        {addNote?.text}
      </p>

      <Button
        variant="ghost"
        fullWidth
        icon={UserPlus}
        onClick={() => setShowBulk(!showBulk)}
        aria-expanded={showBulk}
        className="mb-4 mt-1"
      >
        הוסף מספר חברים בבת אחת
      </Button>

      {showBulk && (
        <div className="animate-fadein mb-4">
          <textarea
            aria-label="רשימת שמות"
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={'שם, שם, שם\nאו שורה לכל חבר'}
            rows={5}
            autoFocus
            ref={cursorAtEnd}
            className={cn(inputClass, 'mb-3 resize-none py-2.5')}
          />
          <Button fullWidth icon={Plus} onClick={handleBulkAdd} disabled={!bulkText.trim()}>
            הוסף
          </Button>
        </div>
      )}

      {group.members.length === 0 ? (
        <p className={cn(emptyNote, 'py-8 text-center')}>
          אין עדיין חברים בקבוצה. הוסף שמות בשדה למעלה.
        </p>
      ) : (
        <>
          <section className="mb-6">
            <div className="mb-1 flex min-h-11 items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-fg-muted">מפקדים</h3>
              <Button
                variant="ghost"
                icon={Crown}
                onClick={() => navigate(`/group/${group.id}/commanders`)}
                className="-me-2 !text-accent-text"
              >
                בחר מפקדים
              </Button>
            </div>
            {commanders.length === 0 ? (
              <p className={emptyNote}>לא נבחרו מפקדים</p>
            ) : (
              <List>{commanders.map((member) => renderMemberRow(member))}</List>
            )}
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold text-fg-muted">לוחמים</h3>
            {warriors.length > 0 && (
              <List>{warriors.map((member) => renderMemberRow(member))}</List>
            )}
          </section>
        </>
      )}

      {/* Confirm delete member */}
      {confirmDeleteMember && (
        <ConfirmDialog
          message={`להסיר את "${confirmDeleteMember.name}" מהקבוצה?`}
          confirmLabel="הסרה"
          onConfirm={() => deleteMember(confirmDeleteMember.id)}
          onCancel={() => setConfirmDeleteMember(null)}
        />
      )}
    </Screen>
  )
}
