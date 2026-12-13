import type { Member } from '../../../shared/types'
import AvailabilityToggle from '../../groups/components/AvailabilityToggle'
import type { Availability } from '../logic/standbyMembers'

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
    <div className="mb-4">
      <h3 className="mb-2 text-sm font-semibold text-gray-700 dark:text-gray-300">מפקד</h3>
      <div className="flex flex-col gap-2">
        {commanders.map((member) => {
          const effectiveAvailability = getMemberAvailability(member)
          const isBase = effectiveAvailability === 'base'
          return (
            <div
              key={member.id}
              className={`flex items-center gap-3 rounded-2xl px-4 py-3 ${
                isBase ? 'bg-white dark:bg-gray-800' : 'bg-gray-50 opacity-50 dark:bg-gray-850'
              }`}
            >
              <input
                type="radio"
                name="commander-select"
                checked={selectedCommanderId === member.id}
                onChange={() => isBase && onSelectCommander(member.id)}
                disabled={!isBase}
                className="h-5 w-5 accent-blue-600"
                aria-label={member.name}
              />
              <span
                className={`flex-1 text-sm ${isBase ? 'text-gray-900 dark:text-gray-100' : 'text-gray-400 dark:text-gray-500'}`}
              >
                {member.name}
              </span>
              <AvailabilityToggle
                status={effectiveAvailability}
                onChange={(s) => onAvailabilityToggle(member.id, s)}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}
