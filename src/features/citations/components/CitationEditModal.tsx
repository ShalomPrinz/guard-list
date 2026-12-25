import { useId } from 'react'
import { Trash2 } from 'lucide-react'
import Button from '../../../shared/ui/Button'
import Field, { inputClass } from '../../../shared/ui/Field'
import Modal from '../../../shared/ui/Modal'
import Select from '../../../shared/ui/Select'
import { cn } from '../../../shared/ui/cn'
import { formatAuthorName } from '../logic/citations'
import { showsAuthorPreview } from '../logic/citationSections'
import { cursorAtEnd } from '../../../shared/ui/cursorAtEnd'
import type { Member } from '../../../shared/types'

export interface EditState {
  id: string | null // null = new citation
  text: string
  author: string
  linkedMemberId: string // '' = no link
  warriorPicked: boolean // the link was chosen in this form, so the author's stored link can't replace it
  autoAuthor: string // the author filled from the warrior; '' = none
}

interface Props {
  editing: EditState
  allMembers: Member[]
  onChange: (patch: Partial<EditState>) => void
  onWarriorChange: (memberId: string) => void
  onAuthorBlur: () => void
  onDelete: () => void
  onClose: () => void
  onSave: () => void
}

export default function CitationEditModal({
  editing,
  allMembers,
  onChange,
  onWarriorChange,
  onAuthorBlur,
  onDelete,
  onClose,
  onSave,
}: Props) {
  const formattedPreview = formatAuthorName(editing.author)
  const showPreview = showsAuthorPreview(editing.author)
  const textId = useId()
  return (
    <Modal
      size="full"
      onClose={onClose}
      title={editing.id === null ? 'ציטוט חדש' : 'עריכת ציטוט'}
      footer={
        <>
          {editing.id !== null && (
            <Button variant="danger-soft" icon={Trash2} onClick={onDelete}>
              מחיקה
            </Button>
          )}
          <Button variant="secondary" onClick={onClose} className="flex-1">
            ביטול
          </Button>
          <Button onClick={onSave} disabled={!editing.text.trim()} className="flex-1">
            שמור
          </Button>
        </>
      }
    >
      <div className="flex grow flex-col gap-4">
        <div className="flex max-h-80 grow flex-col gap-1.5">
          <label htmlFor={textId} className="text-sm font-medium text-fg">
            טקסט הציטוט
          </label>
          <textarea
            id={textId}
            value={editing.text}
            onChange={(e) => onChange({ text: e.target.value })}
            placeholder="הכנס טקסט ציטוט..."
            rows={3}
            autoFocus
            ref={cursorAtEnd}
            className={cn(inputClass, 'min-h-[8rem] grow resize-none py-2.5')}
          />
        </div>

        {allMembers.length > 0 && (
          <Select
            label="לוחם מקושר (אופציונלי)"
            value={editing.linkedMemberId}
            onChange={(e) => onWarriorChange(e.target.value)}
          >
            <option value="">ללא שיוך</option>
            {allMembers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        )}

        <Field
          label="מחבר"
          value={editing.author}
          onChange={(e) => onChange({ author: e.target.value })}
          onBlur={onAuthorBlur}
          placeholder="שם המחבר..."
          hint={showPreview ? `יוצג כ: ${formattedPreview}` : undefined}
        />
      </div>
    </Modal>
  )
}
