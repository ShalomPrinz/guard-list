import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { X } from 'lucide-react'
import DragHandle from '../../../shared/ui/DragHandle'
import IconButton from '../../../shared/ui/IconButton'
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
      className={`flex items-center gap-1 rounded-xl py-0.5 pl-0.5 pr-1 ${isDragging ? 'bg-accent-soft ring-2 ring-accent' : 'bg-surface-muted'}`}
    >
      <DragHandle attributes={attributes} listeners={listeners} />

      <span className="min-w-0 flex-1 truncate text-base text-fg">{item.name}</span>

      <AvailabilityToggle status={item.availability} onChange={onToggleAvailability} />

      <IconButton icon={X} label="הסר" variant="danger" onClick={onRemove} />
    </div>
  )
}
