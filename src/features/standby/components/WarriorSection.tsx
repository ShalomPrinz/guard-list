import { CheckCheck, X } from 'lucide-react'
import type { Member } from '../../../shared/types'
import Button from '../../../shared/ui/Button'
import { List } from '../../../shared/ui/ListRow'
import type { Availability } from '../logic/standbyMembers'
import MemberRow from './MemberRow'

interface Props {
  warriors: Member[]
  hasCommanders: boolean
  hasBaseWarriors: boolean
  allWarriorsSelected: boolean
  selectedNames: Set<string>
  selectedCount: number
  onToggleMember: (name: string) => void
  onSelectAll: () => void
  onDeselectAll: () => void
  getMemberAvailability: (member: Member) => Availability
  onAvailabilityToggle: (memberId: string, status: Availability) => void
}

export default function WarriorSection({
  warriors,
  hasCommanders,
  hasBaseWarriors,
  allWarriorsSelected,
  selectedNames,
  selectedCount,
  onToggleMember,
  onSelectAll,
  onDeselectAll,
  getMemberAvailability,
  onAvailabilityToggle,
}: Props) {
  return (
    <section className="mb-6">
      {(hasCommanders || hasBaseWarriors) && (
        <div className="mb-2 flex min-h-11 items-center justify-between gap-2">
          <div className="flex items-baseline gap-2 text-sm text-fg-muted">
            {hasCommanders && <h2 className="font-semibold">לוחמים</h2>}
            <p>
              {selectedCount === 1 ? 'נבחר אחד' : `נבחרו ${selectedCount}`} מתוך {warriors.length}
            </p>
          </div>
          {hasBaseWarriors && (
            <Button
              variant="ghost"
              icon={allWarriorsSelected ? X : CheckCheck}
              onClick={allWarriorsSelected ? onDeselectAll : onSelectAll}
              className="-me-2"
            >
              {allWarriorsSelected ? 'בטל הכל' : 'בחר הכל'}
            </Button>
          )}
        </div>
      )}

      {warriors.length > 0 && (
        <List>
          {warriors.map((member) => {
            const availability = getMemberAvailability(member)
            return (
              <MemberRow
                key={member.id}
                member={member}
                availability={availability}
                onAvailabilityToggle={onAvailabilityToggle}
                control={
                  availability === 'base' ? (
                    <input
                      type="checkbox"
                      checked={selectedNames.has(member.name)}
                      onChange={() => onToggleMember(member.name)}
                      className="h-5 w-5 shrink-0 rounded accent-accent"
                      aria-label={member.name}
                    />
                  ) : null
                }
              />
            )
          })}
        </List>
      )}

      {warriors.length === 0 && !hasCommanders && (
        <p className="rounded-2xl border border-dashed border-line py-8 text-center text-sm text-fg-muted">
          אין חברים בקבוצה
        </p>
      )}
    </section>
  )
}
