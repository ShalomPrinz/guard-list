import type { ReactNode } from 'react'
import { useDroppable } from '@dnd-kit/core'

export default function DroppableZone({ id, children }: { id: string; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return (
    <div
      ref={setNodeRef}
      className={`min-h-11 overflow-visible rounded-xl transition-[box-shadow] duration-150 ${isOver ? 'ring-2 ring-accent/40' : ''}`}
    >
      {children}
    </div>
  )
}
