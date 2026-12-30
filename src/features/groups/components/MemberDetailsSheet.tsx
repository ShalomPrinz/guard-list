import { useId, useRef, useState } from 'react'
import { Pencil, StickyNote } from 'lucide-react'
import type { Member } from '../../../shared/types'
import { addHabit, applyEdit, readBirthday, toDetails, toDraft } from '../logic/details'
import BirthdayFields from './BirthdayFields'
import HabitsField from './HabitsField'
import Button from '../../../shared/ui/Button'
import Field, { inputClass } from '../../../shared/ui/Field'
import Modal from '../../../shared/ui/Modal'
import { cn } from '../../../shared/ui/cn'
import { cursorAtEnd } from '../../../shared/ui/cursorAtEnd'

interface Props {
  member: Member
  /** Gets the edit, to be made on the member as saved by then. */
  onSave: (edit: (now: Member) => Member) => void
  onClose: () => void
}

/**
 * Edits one member's details and name. Every way out saves, as the group screen under it does;
 * only "סיום" stops at a birthday that isn't a date, which ✕ leaves as it was.
 */
export default function MemberDetailsSheet({ member, onSave, onClose }: Props) {
  const [draft, setDraft] = useState(() => toDraft(member.details))
  const [habitText, setHabitText] = useState('')
  const [name, setName] = useState(member.name)
  const [renaming, setRenaming] = useState(false)
  const [showNote, setShowNote] = useState(!!draft.note)
  const [birthdayError, setBirthdayError] = useState<string>()
  const birthdayRef = useRef<HTMLDivElement>(null)
  const noteId = useId()

  const shownName = name.trim() || member.name

  function save(keepOldBirthday: boolean) {
    const read = readBirthday(draft.birthday, new Date().getFullYear())
    if (read.error && !keepOldBirthday) {
      setBirthdayError(read.error)
      birthdayRef.current?.scrollIntoView({ block: 'nearest' })
      return
    }
    const birthday = read.error ? member.details?.birthday : read.birthday
    const details = toDetails(birthday, addHabit(draft.habits, habitText), draft.note)
    onSave((now) => applyEdit(now, member, { name: shownName, details }))
    onClose()
  }

  return (
    <Modal
      size="sheet"
      title={shownName}
      onClose={() => save(true)}
      footer={
        <Button size="lg" fullWidth onClick={() => save(false)}>
          סיום
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <div ref={birthdayRef}>
          <BirthdayFields
            value={draft.birthday}
            error={birthdayError}
            onChange={(birthday) => {
              setDraft({ ...draft, birthday })
              setBirthdayError(undefined)
            }}
          />
        </div>
        <HabitsField
          habits={draft.habits}
          text={habitText}
          onChange={(habits, text) => {
            setDraft({ ...draft, habits })
            setHabitText(text)
          }}
        />
        {showNote && (
          <div>
            <label htmlFor={noteId} className="mb-1.5 block text-sm font-medium text-fg">
              הערה
            </label>
            <textarea
              id={noteId}
              rows={2}
              // Only a note opened by its button takes the cursor, not one already there
              autoFocus={!member.details?.note}
              ref={cursorAtEnd}
              value={draft.note}
              onChange={(e) => setDraft({ ...draft, note: e.target.value })}
              className={cn(inputClass, 'block resize-none py-2.5')}
            />
          </div>
        )}
        {renaming && (
          <Field
            label="שם החבר"
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
        {!(showNote && renaming) && (
          <div className="-mx-2 -mt-2 flex">
            {!showNote && (
              <Button
                variant="ghost"
                icon={StickyNote}
                onClick={() => setShowNote(true)}
                className="!px-2 !text-accent-text"
              >
                הוספת הערה
              </Button>
            )}
            {!renaming && (
              <Button
                variant="ghost"
                icon={Pencil}
                onClick={() => setRenaming(true)}
                className="!px-2 !text-accent-text"
              >
                שינוי שם
              </Button>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
