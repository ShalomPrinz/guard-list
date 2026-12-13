import type { ReactNode } from 'react'
import { useDroppable } from '@dnd-kit/core'

export default function ReviewDroppableZone({ id, children }: { id: string; children: ReactNode }) {
  const { setNodeRef } = useDroppable({ id })
  return (
    <div ref={setNodeRef} className="min-h-[2rem] overflow-visible">
      {children}
    </div>
  )
}
