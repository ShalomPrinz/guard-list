import { Check, Pencil, RotateCcw } from 'lucide-react'
import Button from './Button'
import IconButton from './IconButton'
import { inputClass } from './Field'
import { cursorAtEnd } from './cursorAtEnd'
import { cn } from './cn'

interface Props {
  text: string
  isEditing: boolean
  editDraft: string
  onEditDraftChange: (text: string) => void
  /** Shows "חזור לטקסט המקורי" while the text differs from the generated one. */
  isCustomized: boolean
  onStartEdit: () => void
  onConfirmEdit: () => void
  onCancelEdit: () => void
  onRevert: () => void
  /** Optional caption above the preview. */
  caption?: string
}

/** The generated WhatsApp text in a `<pre>`, with inline edit, confirm/cancel and revert. */
export default function WhatsAppPreview({
  text,
  isEditing,
  editDraft,
  onEditDraftChange,
  isCustomized,
  onStartEdit,
  onConfirmEdit,
  onCancelEdit,
  onRevert,
  caption,
}: Props) {
  return (
    <div className="mb-6">
      {caption && <p className="mb-2 text-sm font-medium text-fg-muted">{caption}</p>}
      {isEditing ? (
        <>
          <textarea
            value={editDraft}
            onChange={(e) => onEditDraftChange(e.target.value)}
            dir="rtl"
            autoFocus
            ref={cursorAtEnd}
            className={cn(
              inputClass,
              'min-h-[max(10rem,(100dvh-var(--keyboard))/2)] resize-y whitespace-pre-wrap p-4 leading-relaxed',
            )}
          />
          <div className="mt-3 flex gap-3">
            <Button icon={Check} onClick={onConfirmEdit} className="flex-1">
              אשר
            </Button>
            <Button variant="secondary" onClick={onCancelEdit} className="flex-1">
              בטל
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="relative rounded-2xl border border-line bg-surface shadow-sm">
            <IconButton
              icon={Pencil}
              label="ערוך טקסט"
              onClick={onStartEdit}
              className="absolute left-1.5 top-1.5"
            />
            <pre
              dir="rtl"
              className="whitespace-pre-wrap break-words p-4 pe-14 font-sans text-base leading-relaxed text-fg"
            >
              {text}
            </pre>
          </div>
          {isCustomized && (
            <Button variant="ghost" icon={RotateCcw} fullWidth onClick={onRevert} className="mt-2">
              חזור לטקסט המקורי
            </Button>
          )}
        </>
      )}
    </div>
  )
}
