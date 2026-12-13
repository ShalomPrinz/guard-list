import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import DroppableZone from './DroppableZone'
import UnassignedRow from './UnassignedRow'
import type { ParticipantItem } from '../logic/orderBoard'

// Always rendered as a valid drop target, even when empty.
export default function UnassignedSection({
  unassigned,
  onToggleAvailability,
}: {
  unassigned: ParticipantItem[]
  onToggleAvailability: (id: string, newStatus: 'base' | 'home') => void
}) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-gray-300 p-4 dark:border-gray-600 overflow-visible">
      <p className="mb-3 text-sm font-semibold text-gray-500 dark:text-gray-400">לא משובצים</p>
      <SortableContext items={unassigned.map((p) => p.id)} strategy={verticalListSortingStrategy}>
        <DroppableZone id="droppable-unassigned">
          <div className="flex flex-col gap-1.5">
            {unassigned.length === 0 && (
              <p className="py-3 text-center text-xs text-gray-400 dark:text-gray-600">
                גרור לוחם לכאן להוצאה מהרשימה
              </p>
            )}
            {unassigned.map((item) => (
              <UnassignedRow
                key={item.id}
                item={item}
                onToggleAvailability={(newStatus) => onToggleAvailability(item.id, newStatus)}
              />
            ))}
          </div>
        </DroppableZone>
      </SortableContext>
    </div>
  )
}
