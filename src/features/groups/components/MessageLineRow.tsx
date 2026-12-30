import { useLayoutEffect, useRef } from 'react'
import { Pencil, RefreshCw, Trash2 } from 'lucide-react'
import Button from '../../../shared/ui/Button'
import IconButton from '../../../shared/ui/IconButton'
import { inputClass } from '../../../shared/ui/Field'
import { cn } from '../../../shared/ui/cn'
import { cursorAtEnd } from '../../../shared/ui/cursorAtEnd'
import { useRowMotion } from '../../../shared/hooks/useRowMotion'

interface Props {
  text: string
  editing: boolean
  leaving: boolean
  onSwitch: () => void
  onEdit: () => void
  onChange: (text: string) => void
  onDone: () => void
  onRemove: () => void
  onExited: () => void
}

/** One sentence of the birthday message: a tap on it opens it in place, to rewrite or take out. */
export default function MessageLineRow({
  text,
  editing,
  leaving,
  onSwitch,
  onEdit,
  onChange,
  onDone,
  onRemove,
  onExited,
}: Props) {
  const rowRef = useRef<HTMLLIElement>(null)
  const fieldRef = useRef<HTMLTextAreaElement | null>(null)
  useRowMotion(rowRef, { exit: leaving ? 'delete' : undefined, onExited })

  // The box is as tall as its text
  useLayoutEffect(() => {
    const field = fieldRef.current
    if (!field) return
    field.style.height = 'auto'
    field.style.height = `${field.scrollHeight + field.offsetHeight - field.clientHeight}px`
  }, [text, editing])

  if (editing && !leaving) {
    return (
      <li ref={rowRef} className="animate-fadein bg-accent-soft p-3">
        <textarea
          ref={(field) => {
            fieldRef.current = field
            cursorAtEnd(field)
          }}
          autoFocus
          rows={1}
          dir="rtl"
          aria-label="המשפט"
          value={text}
          onChange={(e) => onChange(e.target.value)}
          className={cn(inputClass, 'block resize-none overflow-hidden py-2.5 leading-relaxed')}
        />
        <div className="mt-2 flex items-center gap-2">
          <Button onClick={onDone} className="flex-1">
            סיום
          </Button>
          <IconButton icon={Trash2} label="מחיקת המשפט" variant="danger" onClick={onRemove} />
        </div>
      </li>
    )
  }

  return (
    <li
      ref={rowRef}
      className={cn('flex min-h-[60px] items-center gap-1 pe-2', leaving && 'bg-danger-soft')}
    >
      <button
        type="button"
        onClick={onEdit}
        title="עריכת המשפט"
        className="min-w-0 flex-1 self-stretch py-3 pe-6 ps-4 text-start text-base leading-relaxed text-fg transition-colors duration-150 hover:bg-surface-muted/60 focus-visible:bg-surface-muted focus-visible:outline-none active:bg-surface-muted"
      >
        {/* The key replays the fade, so a switch shows even between two wordings that look alike */}
        <span key={text} className="animate-fadein whitespace-pre-line [overflow-wrap:anywhere]">
          {text}
          {/* Takes no width, so it never wraps to a line of its own */}
          <Pencil aria-hidden className="-me-[22px] ms-2 inline h-3.5 w-3.5 text-fg-muted" />
        </span>
      </button>
      <IconButton
        icon={RefreshCw}
        label="ניסוח אחר"
        onClick={onSwitch}
        className="!text-accent-text"
      />
    </li>
  )
}
