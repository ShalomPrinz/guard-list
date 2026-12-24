import { useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import Card from '../../../shared/ui/Card'
import Field from '../../../shared/ui/Field'
import { focusRing } from '../../../shared/ui/Button'
import { cn } from '../../../shared/ui/cn'

interface Props {
  title: string
  onTitleChange: (title: string) => void
  /** The note as it goes out, shown while the fields are folded. */
  noteSummary?: string
  /** The note's own controls, under the title field. */
  children: ReactNode
}

/** The message's title and note: one row showing what will be sent, which opens to edit them. */
export default function HeadlineSection({ title, onTitleChange, noteSummary, children }: Props) {
  const [open, setOpen] = useState(false)
  return (
    <Card className="mb-6 !p-0">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className={cn(
          'flex min-h-[60px] w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-start transition-colors duration-150 hover:bg-surface-muted/60 active:bg-surface-muted',
          focusRing,
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-fg-muted">כותרת והערה</span>
          <span className="block truncate font-medium text-fg">
            {[title, noteSummary].filter(Boolean).join(' - ')}
          </span>
        </span>
        <ChevronDown
          aria-hidden
          className={cn(
            'h-5 w-5 shrink-0 text-fg-muted transition-transform duration-150',
            open && 'rotate-180',
          )}
        />
      </button>
      {open && (
        <div className="animate-fadein px-4 pb-3 pt-1">
          <Field
            label="כותרת"
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            className="mb-3"
          />
          {children}
        </div>
      )}
    </Card>
  )
}
