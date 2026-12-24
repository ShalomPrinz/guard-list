import type { Member } from '../../../shared/types'
import { List } from '../../../shared/ui/ListRow'
import type { Availability } from '../logic/standbyMembers'
import MemberRow from './MemberRow'

interface Props {
  commanders: Member[]
  selectedCommanderId: string | null
  onToggleCommander: (memberId: string) => void
  getMemberAvailability: (member: Member) => Availability
  onAvailabilityToggle: (memberId: string, status: Availability) => void
}

/** One commander at most: checkboxes, not radios, so the picked one can be cleared. */
export default function CommanderSection({
  commanders,
  selectedCommanderId,
  onToggleCommander,
  getMemberAvailability,
  onAvailabilityToggle,
}: Props) {
  return (
    <section
      role="group"
      aria-labelledby="commander-heading"
      aria-describedby="commander-hint"
      className="mb-6"
    >
      <div className="mb-2 flex items-baseline gap-2 text-sm text-fg-muted">
        <h2 id="commander-heading" className="font-semibold">
          מפקד
        </h2>
        <p id="commander-hint">אפשר לבחור אחד או אף אחד</p>
      </div>
      <List>
        {commanders.map((member) => {
          const availability = getMemberAvailability(member)
          const isBase = availability === 'base'
          return (
            <MemberRow
              key={member.id}
              member={member}
              availability={availability}
              onAvailabilityToggle={onAvailabilityToggle}
              control={
                <input
                  type="checkbox"
                  checked={selectedCommanderId === member.id}
                  onChange={() => onToggleCommander(member.id)}
                  disabled={!isBase}
                  className="h-5 w-5 shrink-0 rounded accent-accent"
                  aria-label={member.name}
                />
              }
            />
          )
        })}
      </List>
    </section>
  )
}
