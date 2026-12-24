import { useState, useRef } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import DragHandle from '../../../shared/ui/DragHandle'
import type { ReviewItem } from '../logic/review'

export default function ReviewItemRow({
  item,
  onRename,
  onDurationChange,
}: {
  item: ReviewItem
  onRename: (id: string, name: string) => void
  onDurationChange: (id: string, minutes: number) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  })
  const [editingName, setEditingName] = useState(false)
  const [nameVal, setNameVal] = useState(item.name)
  const [editingDuration, setEditingDuration] = useState(false)
  const [durationVal, setDurationVal] = useState(String(item.durationMinutes))
  const nameInputRef = useRef<HTMLInputElement>(null)
  const durationInputRef = useRef<HTMLInputElement>(null)

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : undefined,
    boxShadow: isDragging ? '0 4px 16px rgba(0,0,0,0.18)' : undefined,
  }

  function commitName() {
    const trimmed = nameVal.trim()
    if (trimmed) onRename(item.id, trimmed)
    else setNameVal(item.name)
    setEditingName(false)
  }

  function commitDuration() {
    const n = parseInt(durationVal, 10)
    if (!isNaN(n) && n > 0) onDurationChange(item.id, n)
    else setDurationVal(String(item.durationMinutes))
    setEditingDuration(false)
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex min-h-12 items-center gap-1 rounded-xl py-0.5 pl-0.5 pr-1 ${isDragging ? 'bg-accent-soft ring-2 ring-accent' : 'bg-surface-muted'}`}
    >
      {/* Drag handle */}
      <DragHandle attributes={attributes} listeners={listeners} label="גרור לסידור מחדש" />

      {/* Times */}
      <div dir="ltr" className="w-[6.5rem] shrink-0 text-right text-sm tabular-nums text-fg-muted">
        {item.startTime}–{item.endTime}
      </div>

      {/* Name */}
      {editingName ? (
        <input
          ref={nameInputRef}
          value={nameVal}
          onChange={(e) => setNameVal(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitName()
            if (e.key === 'Escape') {
              setNameVal(item.name)
              setEditingName(false)
            }
          }}
          autoFocus
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-accent bg-surface px-2 text-base text-fg outline-none ring-2 ring-accent/30"
        />
      ) : (
        <button
          onClick={() => {
            setEditingName(true)
            setTimeout(() => nameInputRef.current?.select(), 0)
          }}
          className="min-h-11 min-w-0 flex-1 truncate rounded-lg px-1 text-right text-base text-fg underline decoration-fg-muted/60 decoration-dotted underline-offset-[6px] active:bg-surface"
        >
          {item.name}
        </button>
      )}

      {/* Duration */}
      {editingDuration ? (
        <input
          ref={durationInputRef}
          value={durationVal}
          onChange={(e) => setDurationVal(e.target.value)}
          onBlur={commitDuration}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitDuration()
            if (e.key === 'Escape') {
              setDurationVal(String(item.durationMinutes))
              setEditingDuration(false)
            }
          }}
          autoFocus
          type="number"
          min={1}
          className="min-h-11 w-16 rounded-lg border border-accent bg-surface px-2 text-center text-base text-fg outline-none ring-2 ring-accent/30"
        />
      ) : (
        <button
          onClick={() => {
            setEditingDuration(true)
            setTimeout(() => durationInputRef.current?.select(), 0)
          }}
          className="min-h-11 min-w-11 shrink-0 rounded-lg px-2 text-sm tabular-nums text-fg-muted underline decoration-fg-muted/60 decoration-dotted underline-offset-[6px] active:bg-surface"
          title="ערוך משך"
        >
          {item.durationMinutes}′
        </button>
      )}
    </div>
  )
}
