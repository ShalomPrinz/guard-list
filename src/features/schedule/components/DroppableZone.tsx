import type { ReactNode } from 'react'
import { useDroppable } from '@dnd-kit/core'

export default function DroppableZone({ id, children }: { id: string; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return (
    <div
      ref={setNodeRef}
      className={`min-h-8 rounded-xl transition-colors overflow-visible ${isOver ? 'ring-1 ring-blue-500/40' : ''}`}
    >
      {children}
    </div>
  )
}
