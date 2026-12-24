import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { X } from 'lucide-react'
import DragHandle from '../../../shared/ui/DragHandle'
import IconButton from '../../../shared/ui/IconButton'
import { focusRing } from '../../../shared/ui/Button'
import { cn } from '../../../shared/ui/cn'
import type { ParticipantItem } from '../logic/orderBoard'

export default function SortableRow({
  item,
  startTime,
  onSendHome,
  onRemove,
}: {
  item: ParticipantItem
  startTime: string | undefined
  onSendHome: () => void
  onRemove: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  })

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
      className={`flex items-center gap-1 rounded-xl py-0.5 pl-0.5 pr-1 ${isDragging ? 'bg-accent-soft ring-2 ring-accent' : 'bg-surface-muted'}`}
    >
      <DragHandle attributes={attributes} listeners={listeners} />

      <span className="w-10 shrink-0 text-sm tabular-nums text-fg-muted">{startTime}</span>
      <span className="min-w-0 flex-1 truncate text-base text-fg">{item.name}</span>

      <button
        type="button"
        onClick={onSendHome}
        className={cn(
          'min-h-11 shrink-0 rounded-lg px-1.5 text-sm text-fg-muted transition-colors duration-150 hover:text-fg active:bg-surface',
          focusRing,
        )}
      >
        הביתה
      </button>

      <IconButton icon={X} label="הסר" variant="danger" onClick={onRemove} />
    </div>
  )
}
