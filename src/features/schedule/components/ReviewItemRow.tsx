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
      className={`flex items-center gap-2 rounded-xl px-3 py-2 ${isDragging ? 'bg-blue-50 ring-2 ring-blue-400 dark:bg-blue-900/30 dark:ring-blue-500' : 'bg-gray-100 dark:bg-gray-700'}`}
    >
      {/* Drag handle */}
      <DragHandle attributes={attributes} listeners={listeners} label="גרור לסידור מחדש" />

      {/* Times */}
      <div className="w-24 shrink-0 text-xs text-gray-500 dark:text-gray-400">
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
          className="min-w-0 flex-1 rounded bg-gray-200 px-2 py-0.5 text-sm text-gray-900 outline-none dark:bg-gray-600 dark:text-gray-100"
        />
      ) : (
        <button
          onClick={() => {
            setEditingName(true)
            setTimeout(() => nameInputRef.current?.select(), 0)
          }}
          className="min-w-0 flex-1 truncate text-right text-sm text-gray-900 dark:text-gray-100"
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
          className="w-14 rounded bg-gray-200 px-2 py-0.5 text-center text-xs text-gray-900 outline-none dark:bg-gray-600 dark:text-gray-100"
        />
      ) : (
        <button
          onClick={() => {
            setEditingDuration(true)
            setTimeout(() => durationInputRef.current?.select(), 0)
          }}
          className="shrink-0 rounded px-2 py-0.5 text-xs text-gray-500 active:bg-gray-200 dark:text-gray-400 dark:active:bg-gray-600"
          title="ערוך משך"
        >
          {item.durationMinutes}′
        </button>
      )}
    </div>
  )
}
