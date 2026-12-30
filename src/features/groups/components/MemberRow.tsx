import { useId, useRef, type ReactNode } from 'react'
import { Cake, ChevronDown, ChevronLeft, Pencil, Trash2 } from 'lucide-react'
import type { Member } from '../../../shared/types'
import { formatBirthday } from '../logic/details'
import { rankLabel } from '../logic/roles'
import AvailabilityToggle from './AvailabilityToggle'
import Button from '../../../shared/ui/Button'
import IconButton from '../../../shared/ui/IconButton'
import { cn } from '../../../shared/ui/cn'

interface Props {
  member: Member
  open: boolean
  /** Gets the row's element, for keeping it under the finger and in view. */
  onToggleOpen: (row: HTMLElement) => void
  onToggleAvailability: () => void
  onEdit: () => void
  onMessage: () => void
  onRemove: () => void
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="w-20 shrink-0 text-fg-muted">{label}</dt>
      <dd className="min-w-0 flex-1 whitespace-pre-line text-fg [overflow-wrap:anywhere]">
        {children}
      </dd>
    </div>
  )
}

/** One member of the group; a tap on the name opens the row in place to the details and actions. */
export default function MemberRow({
  member,
  open,
  onToggleOpen,
  onToggleAvailability,
  onEdit,
  onMessage,
  onRemove,
}: Props) {
  const rowRef = useRef<HTMLLIElement>(null)
  const panelId = useId()
  const { birthday, habits, note } = member.details ?? {}
  const rank = rankLabel(member)
  const Chevron = open ? ChevronDown : ChevronLeft

  return (
    <li ref={rowRef} className={cn('transition-colors duration-150', open && 'bg-accent-soft')}>
      <div className="flex min-h-[60px] items-center gap-2 px-3 py-2">
        <AvailabilityToggle status={member.availability} onChange={onToggleAvailability} />
        <button
          type="button"
          onClick={() => onToggleOpen(rowRef.current!)}
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          className={cn(
            'flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl px-2 text-start text-base text-fg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
            !open && 'hover:bg-surface-muted active:bg-surface-muted',
          )}
        >
          <span
            className={cn(
              'min-w-0 flex-1',
              open ? 'font-medium [overflow-wrap:anywhere]' : 'truncate',
            )}
          >
            {member.name}
          </span>
          {rank && <span className="shrink-0 text-sm text-fg-muted">{rank}</span>}
          <Chevron aria-hidden className="h-5 w-5 shrink-0 text-fg-muted" />
        </button>
      </div>

      {open && (
        <div id={panelId} className="animate-fadein px-5 pb-4">
          {member.details ? (
            <dl className="flex flex-col gap-2 text-base">
              {birthday && <Detail label="יום הולדת">{formatBirthday(birthday)}</Detail>}
              {habits && <Detail label="הרגלים">{habits.join(', ')}</Detail>}
              {note && <Detail label="הערה">{note}</Detail>}
            </dl>
          ) : (
            <p className="text-base text-fg-muted">אין עדיין פרטים</p>
          )}
          <div className="mt-3 flex items-center gap-2">
            <Button variant="secondary" icon={Pencil} onClick={onEdit} className="flex-1">
              עריכה
            </Button>
            <Button icon={Cake} onClick={onMessage} className="flex-1">
              הודעה
            </Button>
            <IconButton icon={Trash2} label="הסר חבר" variant="danger" onClick={onRemove} />
          </div>
        </div>
      )}
    </li>
  )
}
