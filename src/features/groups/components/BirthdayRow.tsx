import type { Ref } from 'react'
import { Cake } from 'lucide-react'
import { cn } from '../../../shared/ui/cn'

interface Props {
  name: string
  /** A quiet second line, such as the group's name. */
  note?: string
  /** "היום", a date, or how far it is. */
  when: string
  today: boolean
  onClick: () => void
  rowRef?: Ref<HTMLLIElement>
}

/** One person's birthday in a `List`; the whole row is the button. */
export default function BirthdayRow({ name, note, when, today, onClick, rowRef }: Props) {
  return (
    <li ref={rowRef} className={cn(today && 'bg-accent-soft')}>
      <button
        type="button"
        onClick={onClick}
        className="flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-start text-base text-fg transition-colors duration-150 hover:bg-surface-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent active:bg-surface-muted"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate">{name}</span>
          {note && <span className="truncate text-sm text-fg-muted">{note}</span>}
        </span>
        <span
          className={cn(
            'flex shrink-0 items-center gap-2 text-sm',
            today ? 'font-semibold text-accent-text' : 'text-fg-muted',
          )}
        >
          <Cake aria-hidden className="h-4 w-4 text-accent-text" />
          {when}
        </span>
      </button>
    </li>
  )
}
