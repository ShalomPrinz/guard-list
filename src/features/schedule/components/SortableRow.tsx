import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import DragHandle from '../../../shared/ui/DragHandle'
import AvailabilityToggle from '../../groups/components/AvailabilityToggle'
import type { ParticipantItem } from '../logic/orderBoard'

export default function SortableRow({
  item,
  onToggleAvailability,
  onRemove,
}: {
  item: ParticipantItem
  onToggleAvailability: (status: 'base' | 'home') => void
  onRemove: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  })

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 10 : undefined,
        boxShadow: isDragging ? '0 4px 16px rgba(0,0,0,0.18)' : undefined,
      }}
      className={`flex items-center gap-2 rounded-xl px-3 py-2.5 ${isDragging ? 'bg-blue-50 ring-2 ring-blue-400 dark:bg-blue-900/30 dark:ring-blue-500' : 'bg-gray-100 dark:bg-gray-700'}`}
    >
      <DragHandle attributes={attributes} listeners={listeners} />

      <span className="min-w-0 flex-1 truncate text-sm text-gray-900 dark:text-gray-100">
        {item.name}
      </span>

      <AvailabilityToggle status={item.availability} onChange={onToggleAvailability} />

      <button
        onClick={onRemove}
        className="shrink-0 text-gray-400 active:text-red-500 dark:text-gray-600 dark:active:text-red-400"
        aria-label="הסר"
      >
        ✕
      </button>
    </div>
  )
}
