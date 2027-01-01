import { useState, useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { useGroup } from '../hooks/useGroups'
import { updateGroup, updateMember } from '../storage/groups'
import { birthdayPath, memberPath } from '../logic/birthdays'
import { parseNames } from '../logic/parseNames'
import { isCommander, isWarrior } from '../logic/roles'
import type { Member } from '../../../shared/types'
import ConfirmDialog from '../../../shared/ui/ConfirmDialog'
import MemberDetailsSheet from '../components/MemberDetailsSheet'
import MemberRow from '../components/MemberRow'
import { toast } from 'react-toastify'
import ShareGroupRow from '../../shared-group/components/ShareGroupRow'
import { useNewsOnOpening } from '../../shared-group/hooks/useSharedGroup'
import { Cake, Check, Crown, Plus, UserPlus } from 'lucide-react'
import Button from '../../../shared/ui/Button'
import Field, { inputClass } from '../../../shared/ui/Field'
import { List } from '../../../shared/ui/ListRow'
import NotFound from '../../../shared/ui/NotFound'
import PageHeader from '../../../shared/ui/PageHeader'
import { cn } from '../../../shared/ui/cn'
import { useWhenGone } from '../../../shared/hooks/useWhenGone'
import { prefersReducedMotion } from '../../../shared/ui/motion'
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
  const [params] = useSearchParams()

  const group = useGroup(groupId)
  useNewsOnOpening(groupId)
  // What is typed shows until the field is left, also when someone who shares the group renames it
  const [typedName, setTypedName] = useState<string | null>(null)
  const [newMemberName, setNewMemberName] = useState('')
  const [addNote, setAddNote] = useState<{ text: string; skipped: boolean } | null>(null)
  const [bulkText, setBulkText] = useState('')
  const [showBulk, setShowBulk] = useState(false)
  const [openMemberId, setOpenMemberId] = useState(() => params.get('member'))
  const [editedMember, setEditedMember] = useState<Member | null>(null)
  const [confirmDeleteMember, setConfirmDeleteMember] = useState<Member | null>(null)
  const [savedFlash, setSavedFlash] = useState(false)
  const addInputRef = useRef<HTMLInputElement>(null)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const membersRef = useRef<HTMLDivElement>(null)

  // Someone who shares the group may remove the person whose sheet or question is open
  const asked = editedMember ?? confirmDeleteMember
  useWhenGone(!asked || !group || group.members.some((m) => m.id === asked.id), () => {
    toast.info(`"${asked?.name}" כבר לא בקבוצה`)
    setEditedMember(null)
    setConfirmDeleteMember(null)
  })

  // The person whose message was open may be far down the list
  const loaded = group !== undefined
  useEffect(() => {
    if (!loaded) return
    const openRow = membersRef.current?.querySelector('[aria-expanded="true"]')?.closest('li')
    openRow?.scrollIntoView({ block: 'center', behavior: 'instant' })
  }, [loaded])

  /** Every edit is saved at once, on the group as it is saved now; tells so when it changed something. */
  function showSaved(isChanged: boolean) {
    if (!isChanged) return
    setSavedFlash(true)
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => setSavedFlash(false), 2000)
  }

  if (!group) {
    return <NotFound message="קבוצה לא נמצאה." onHome={() => navigate('/')} />
  }
  const { id } = group

  function updateGroupName(name: string) {
    setTypedName(name)
    showSaved(updateGroup(id, (g) => ({ ...g, name })))
  }

  function toggleAvailability(memberId: string) {
    const toggle = (m: Member): Member => ({
      ...m,
      availability: m.availability === 'base' ? 'home' : 'base',
    })
    showSaved(updateMember(id, memberId, toggle))
  }

  function toggleOpen(memberId: string, row: HTMLElement) {
    const before = row.getBoundingClientRect().top
    flushSync(() => setOpenMemberId(openMemberId === memberId ? null : memberId))
    // Another row closing above would pull the tapped one from under the finger
    const moved = row.getBoundingClientRect().top - before
    if (moved) window.scrollBy({ top: moved, behavior: 'instant' })
    // What opened may be below the screen's edge
    if (openMemberId !== memberId)
      row.scrollIntoView({
        block: 'nearest',
        behavior: prefersReducedMotion() ? 'instant' : 'smooth',
      })
  }

  function deleteMember(memberId: string) {
    setConfirmDeleteMember(null)
    showSaved(
      updateGroup(id, (g) => ({ ...g, members: g.members.filter((m) => m.id !== memberId) })),
    )
  }

  /** Adds the names that aren't in the group yet; returns how many went in. */
  function addMembers(names: string[]): number {
    let added = 0
    showSaved(
      updateGroup(id, (g) => {
        const existing = new Set(g.members.map((m) => m.name.toLowerCase()))
        const members = names
          .filter((name) => !existing.has(name.toLowerCase()))
          .map((name): Member => ({
            id: crypto.randomUUID(),
            name,
            availability: 'base',
            role: 'warrior',
          }))
        added = members.length
        return { ...g, members: [...g.members, ...members] }
      }),
    )
    return added
  }

  function addMember() {
    const name = newMemberName.trim()
    if (!name) return
    // Keeps the keyboard open for the next name
    addInputRef.current?.focus()
    if (addMembers([name]) === 0) {
      setAddNote({ text: `"${name}" כבר בקבוצה`, skipped: true })
      return
    }
    setNewMemberName('')
    setAddNote({ text: `"${name}" נוסף לרשימה`, skipped: false })
  }

  function handleBulkAdd() {
    const parsed = parseNames(bulkText)
    const added = addMembers(parsed)
    if (parsed.length > 0) setAddNote(bulkNote(added, parsed.length - added))
    setBulkText('')
    setShowBulk(false)
  }

  const baseCount = group.members.filter((m) => m.availability === 'base').length
  const homeCount = group.members.length - baseCount
  const commanders = group.members.filter(isCommander)
  const warriors = group.members.filter(isWarrior)

  function openMessage(memberId: string) {
    // So that coming back finds this row open
    navigate(memberPath(id, memberId), { replace: true })
    navigate(birthdayPath(id, memberId))
  }

  function renderMemberRow(member: Member) {
    return (
      <MemberRow
        key={member.id}
        member={member}
        open={openMemberId === member.id}
        onToggleOpen={(row) => toggleOpen(member.id, row)}
        onToggleAvailability={() => toggleAvailability(member.id)}
        onEdit={() => setEditedMember(member)}
        onMessage={() => openMessage(member.id)}
        onRemove={() => setConfirmDeleteMember(member)}
      />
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
        value={typedName ?? group.name}
        onChange={(e) => updateGroupName(e.target.value)}
        onBlur={() => setTypedName(null)}
        className="mb-2"
      />
      <ShareGroupRow group={group} />

      <div className="mb-1 flex min-h-11 items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-fg">
          חברים — {baseCount} בסיס / {homeCount} בית
        </h2>
        {group.members.length > 0 && (
          <Button
            variant="ghost"
            icon={Cake}
            onClick={() => navigate(`/group/${group.id}/birthdays`)}
            className="-me-2 shrink-0 !text-accent-text"
          >
            ימי הולדת
          </Button>
        )}
      </div>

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
        <div ref={membersRef}>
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
        </div>
      )}

      {editedMember && (
        <MemberDetailsSheet
          member={editedMember}
          onSave={(edit) => showSaved(updateMember(id, editedMember.id, edit))}
          onClose={() => setEditedMember(null)}
        />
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
