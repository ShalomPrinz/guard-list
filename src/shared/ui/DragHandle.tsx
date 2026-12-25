import type { DraggableAttributes, DraggableSyntheticListeners } from '@dnd-kit/core'
import { GripVertical } from 'lucide-react'

interface DragHandleProps {
  attributes: DraggableAttributes
  listeners: DraggableSyntheticListeners
  label?: string
}

export default function DragHandle({ attributes, listeners, label = 'גרור' }: DragHandleProps) {
  return (
    <button
      {...attributes}
      {...listeners}
      className="flex h-11 w-11 shrink-0 cursor-grab touch-none select-none items-center justify-center rounded-lg text-fg-muted transition-colors duration-150 active:cursor-grabbing active:bg-line active:text-fg"
      aria-label={label}
    >
      <GripVertical aria-hidden className="h-5 w-5" />
    </button>
  )
}
