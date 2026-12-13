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
    <div className="overflow-visible rounded-2xl border-2 border-dashed border-line p-4">
      <p className="mb-3 text-sm font-semibold text-fg-muted">לא משובצים</p>
      <SortableContext items={unassigned.map((p) => p.id)} strategy={verticalListSortingStrategy}>
        <DroppableZone id="droppable-unassigned">
          <div className="flex flex-col gap-1.5">
            {unassigned.length === 0 && (
              <p className="py-3 text-center text-sm text-fg-muted">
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
