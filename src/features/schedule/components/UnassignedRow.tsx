import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import DragHandle from '../../../shared/ui/DragHandle'
import AvailabilityToggle from '../../groups/components/AvailabilityToggle'
import type { ParticipantItem } from '../logic/orderBoard'

export default function UnassignedRow({
  item,
  onToggleAvailability,
}: {
  item: ParticipantItem
  onToggleAvailability: (status: 'base' | 'home') => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  })

  const isHome = item.availability === 'home'

  return (
    <div
      ref={setNodeRef}
      data-participant-id={item.id}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 10 : undefined,
        boxShadow: isDragging ? '0 4px 16px rgba(0,0,0,0.18)' : undefined,
      }}
      className={`flex items-center gap-1 rounded-xl py-0.5 pl-1.5 pr-1 ${isDragging ? 'bg-accent-soft ring-2 ring-accent' : isHome ? 'bg-surface' : 'bg-surface-muted'}`}
    >
      <DragHandle attributes={attributes} listeners={listeners} label="גרור לא משובץ" />

      <span className={`min-w-0 flex-1 truncate text-base ${isHome ? 'text-fg-muted' : 'text-fg'}`}>
        {item.name}
      </span>

      <AvailabilityToggle status={item.availability} onChange={onToggleAvailability} />
    </div>
  )
}
