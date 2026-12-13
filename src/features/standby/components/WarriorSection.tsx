import type { Member } from '../../../shared/types'
import AvailabilityToggle from '../../groups/components/AvailabilityToggle'
import type { Availability } from '../logic/standbyMembers'

interface Props {
  warriors: Member[]
  hasCommanders: boolean
  hasBaseWarriors: boolean
  allWarriorsSelected: boolean
  selectedNames: Set<string>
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
  onToggleMember,
  onSelectAll,
  onDeselectAll,
  getMemberAvailability,
  onAvailabilityToggle,
}: Props) {
  return (
    <div className="mb-4">
      {hasCommanders && (
        <h3 className="mb-2 text-sm font-semibold text-gray-700 dark:text-gray-300">לוחמים</h3>
      )}

      {/* Select all / Deselect all */}
      {hasBaseWarriors && (
        <div className="mb-3 flex justify-end">
          <button
            onClick={allWarriorsSelected ? onDeselectAll : onSelectAll}
            className="min-h-[36px] rounded-xl bg-gray-100 px-3 py-2 text-xs font-medium text-gray-700 active:bg-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:active:bg-gray-600"
          >
            {allWarriorsSelected ? 'בטל הכל' : 'בחר הכל'}
          </button>
        </div>
      )}

      <div className="flex flex-col gap-2">
        {warriors.map((member) => {
          const effectiveAvailability = getMemberAvailability(member)
          const isBase = effectiveAvailability === 'base'
          return (
            <div
              key={member.id}
              className={`flex items-center gap-3 rounded-2xl px-4 py-3 ${
                isBase ? 'bg-white dark:bg-gray-800' : 'bg-gray-50 opacity-50 dark:bg-gray-850'
              }`}
            >
              {isBase ? (
                <input
                  type="checkbox"
                  checked={selectedNames.has(member.name)}
                  onChange={() => onToggleMember(member.name)}
                  className="h-5 w-5 rounded accent-blue-600"
                  aria-label={member.name}
                />
              ) : (
                <div className="h-5 w-5 shrink-0" aria-hidden />
              )}
              <span
                className={`flex-1 text-sm ${
                  isBase ? 'text-gray-900 dark:text-gray-100' : 'text-gray-400 dark:text-gray-500'
                }`}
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

        {warriors.length === 0 && !hasCommanders && (
          <p className="rounded-2xl border border-dashed border-gray-200 py-8 text-center text-sm text-gray-400 dark:border-gray-700 dark:text-gray-500">
            אין חברים בקבוצה
          </p>
        )}
      </div>
    </div>
  )
}
