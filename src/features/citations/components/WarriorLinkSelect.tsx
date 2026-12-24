import { ChevronDown, Link2 } from 'lucide-react'
import type { Member } from '../../../shared/types'
import { cn } from '../../../shared/ui/cn'

interface Props {
  members: Member[]
  value: string
  onChange: (memberId: string) => void
}

/** The warrior a citation's author is linked to: quiet text on the card that opens the native picker. */
export default function WarriorLinkSelect({ members, value, onChange }: Props) {
  return (
    <span
      className={cn(
        'relative -me-2 flex min-w-0 shrink-0 items-center',
        value ? 'text-accent-text' : 'text-fg-muted',
      )}
    >
      <Link2 aria-hidden className="pointer-events-none absolute start-2 h-4 w-4" />
      <select
        aria-label="לוחם מקושר"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-11 max-w-[12rem] cursor-pointer appearance-none truncate rounded-xl bg-transparent pe-7 ps-8 text-base transition-colors duration-150 [field-sizing:content] hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:text-sm"
      >
        <option value="">ללא לוחם מקושר</option>
        {members.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute end-2 h-4 w-4" />
    </span>
  )
}
