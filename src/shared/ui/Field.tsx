import { useId, type InputHTMLAttributes } from 'react'
import { cursorAtEnd } from './cursorAtEnd'
import { cn } from './cn'

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  hideLabel?: boolean
  hint?: string
  error?: string | null
}

/** The shared look of a text control, for inputs, selects and textareas outside `Field`. */
export const inputClass =
  'min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-base text-fg transition-[border-color,box-shadow] duration-150 placeholder:text-fg-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 disabled:opacity-50'

/** A labelled text input; 16px text keeps iOS from zooming in on focus. */
export default function Field({ label, hideLabel, hint, error, className, id, ...rest }: Props) {
  const autoId = useId()
  const inputId = id ?? autoId
  const noteId = `${inputId}-note`
  const note = error || hint

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={inputId} className={hideLabel ? 'sr-only' : 'text-sm font-medium text-fg'}>
        {label}
      </label>
      <input
        ref={cursorAtEnd}
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? noteId : undefined}
        className={cn(
          'min-h-11 w-full rounded-xl border bg-surface px-3 text-base text-fg transition-[border-color,box-shadow] duration-150 placeholder:text-fg-muted/70 focus:outline-none focus:ring-2 disabled:opacity-50',
          error
            ? 'border-danger focus:ring-danger/30'
            : 'border-line focus:border-accent focus:ring-accent/30',
        )}
        {...rest}
      />
      {note && (
        <p id={noteId} className={cn('text-sm', error ? 'text-danger-text' : 'text-fg-muted')}>
          {note}
        </p>
      )}
    </div>
  )
}
