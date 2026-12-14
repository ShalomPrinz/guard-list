import type { ReactNode } from 'react'
import type { Member } from '../../../shared/types'
import AvailabilityToggle from '../../groups/components/AvailabilityToggle'
import { cn } from '../../../shared/ui/cn'
import type { Availability } from '../logic/standbyMembers'

interface Props {
  member: Member
  availability: Availability
  onAvailabilityToggle: (memberId: string, status: Availability) => void
  /** The checkbox or radio; a home member gets none and the row dims. */
  control: ReactNode
}

/** A selectable member row: control and name in one tappable label, the availability toggle beside it. */
export default function MemberRow({ member, availability, onAvailabilityToggle, control }: Props) {
  const isBase = availability === 'base'
  return (
    <li className="flex items-center gap-2 pe-3">
      <label
        className={cn(
          'flex min-h-[56px] min-w-0 flex-1 items-center gap-3 px-4 py-2 transition-[background-color,opacity] duration-150',
          isBase ? 'cursor-pointer hover:bg-surface-muted/60' : 'opacity-50',
        )}
      >
        {control ?? <span aria-hidden className="h-5 w-5 shrink-0" />}
        <span
          className={cn('min-w-0 flex-1 truncate text-base', isBase ? 'text-fg' : 'text-fg-muted')}
        >
          {member.name}
        </span>
      </label>
      <AvailabilityToggle
        status={availability}
        onChange={(s) => onAvailabilityToggle(member.id, s)}
      />
    </li>
  )
}
