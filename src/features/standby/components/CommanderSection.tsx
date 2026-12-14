import type { Member } from '../../../shared/types'
import { List } from '../../../shared/ui/ListRow'
import type { Availability } from '../logic/standbyMembers'
import MemberRow from './MemberRow'

interface Props {
  commanders: Member[]
  selectedCommanderId: string | null
  onSelectCommander: (memberId: string) => void
  getMemberAvailability: (member: Member) => Availability
  onAvailabilityToggle: (memberId: string, status: Availability) => void
}

export default function CommanderSection({
  commanders,
  selectedCommanderId,
  onSelectCommander,
  getMemberAvailability,
  onAvailabilityToggle,
}: Props) {
  return (
    <section className="mb-6">
      <h2 className="mb-2 text-sm font-semibold text-fg-muted">מפקד</h2>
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
                  type="radio"
                  name="commander-select"
                  checked={selectedCommanderId === member.id}
                  onChange={() => isBase && onSelectCommander(member.id)}
                  disabled={!isBase}
                  className="h-5 w-5 shrink-0 accent-accent"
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
