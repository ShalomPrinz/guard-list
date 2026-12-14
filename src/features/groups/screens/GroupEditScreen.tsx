import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getGroupById, upsertGroup } from '../storage/groups'
import { parseNames } from '../logic/parseNames'
import type { Group, Member } from '../../../shared/types'
import ConfirmDialog from '../../../shared/ui/ConfirmDialog'
import AvailabilityToggle from '../components/AvailabilityToggle'
import { Check, Crown, Plus, UserPlus, X } from 'lucide-react'
import Button from '../../../shared/ui/Button'
import Field, { inputClass } from '../../../shared/ui/Field'
import IconButton from '../../../shared/ui/IconButton'
import { List } from '../../../shared/ui/ListRow'
import NotFound from '../../../shared/ui/NotFound'
import PageHeader from '../../../shared/ui/PageHeader'
import { cn } from '../../../shared/ui/cn'

export default function GroupEditScreen() {
  const { groupId } = useParams<{ groupId: string }>()
  const navigate = useNavigate()

  const [group, setGroup] = useState<Group | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [newMemberName, setNewMemberName] = useState('')
  const [bulkText, setBulkText] = useState('')
  const [showBulk, setShowBulk] = useState(false)
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null)
  const [editingValue, setEditingValue] = useState('')
  const [confirmDeleteMember, setConfirmDeleteMember] = useState<Member | null>(null)
  const [savedFlash, setSavedFlash] = useState(false)
  const editInputRef = useRef<HTMLInputElement>(null)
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
    setTimeout(() => editInputRef.current?.focus(), 0)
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
    const exists = group?.members.some((m) => m.name.toLowerCase() === name.toLowerCase())
    if (exists) {
      setNewMemberName('')
      return
    }
    const member: Member = { id: crypto.randomUUID(), name, availability: 'base', role: 'warrior' }
    setGroup((prev) => (prev ? { ...prev, members: [...prev.members, member] } : prev))
    setNewMemberName('')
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
    setBulkText('')
    setShowBulk(false)
  }

  if (notFound) {
    return <NotFound message="קבוצה לא נמצאה." onHome={() => navigate('/')} />
  }

  if (!group) return null

  const baseCount = group.members.filter((m) => m.availability === 'base').length
  const homeCount = group.members.length - baseCount
  const commanders = group.members.filter((m) => (m.role ?? 'warrior') === 'commander')
  const warriors = group.members.filter((m) => (m.role ?? 'warrior') === 'warrior')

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
            ref={editInputRef}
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
            className="min-h-11 min-w-0 flex-1 truncate rounded-xl px-2 text-start text-base text-fg transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {member.name}
          </button>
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

  const sectionTitle = 'mb-2 text-sm font-semibold text-fg-muted'
  const emptyNote = 'rounded-2xl border border-dashed border-line px-4 py-3 text-sm text-fg-muted'

  return (
    <div className="animate-fadein mx-auto max-w-lg px-4 py-6">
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
        className="mb-4"
      />

      <Button
        variant="secondary"
        fullWidth
        icon={Crown}
        onClick={() => navigate(`/group/${group.id}/commanders`)}
        className="mb-6"
      >
        בחר מפקדים
      </Button>

      <h2 className="mb-3 text-base font-semibold text-fg">
        חברים — {baseCount} בסיס / {homeCount} בית
      </h2>

      {/* Commanders section */}
      <section className="mb-4">
        <h3 className={sectionTitle}>מפקדים</h3>
        {commanders.length === 0 ? (
          <p className={emptyNote}>לא נבחרו מפקדים</p>
        ) : (
          <List>{commanders.map((member) => renderMemberRow(member))}</List>
        )}
      </section>

      {/* Warriors section */}
      <section className="mb-6">
        <h3 className={sectionTitle}>לוחמים</h3>
        {warriors.length > 0 && <List>{warriors.map((member) => renderMemberRow(member))}</List>}
      </section>

      {/* Add member */}
      <div className="mb-3 flex gap-2">
        <input
          type="text"
          aria-label="שם חבר חדש"
          value={newMemberName}
          onChange={(e) => setNewMemberName(e.target.value)}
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

      <Button
        variant="ghost"
        fullWidth
        icon={UserPlus}
        onClick={() => setShowBulk(!showBulk)}
        aria-expanded={showBulk}
        className="mb-4"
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
            className={cn(inputClass, 'mb-3 resize-none py-2.5')}
          />
          <Button fullWidth icon={Plus} onClick={handleBulkAdd} disabled={!bulkText.trim()}>
            הוסף
          </Button>
        </div>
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
    </div>
  )
}
