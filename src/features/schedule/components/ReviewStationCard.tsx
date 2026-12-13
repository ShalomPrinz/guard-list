import { useState } from 'react'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import ReviewItemRow from './ReviewItemRow'
import ReviewDroppableZone from './ReviewDroppableZone'
import StationTimingModal from './StationTimingModal'
import type { ReviewStation, TimingConfig } from '../logic/review'

export default function ReviewStationCard({
  station,
  onRename,
  onDurationChange,
  onAdd,
  onTimingConfigChange,
}: {
  station: ReviewStation
  onRename: (id: string, name: string) => void
  onDurationChange: (id: string, stationId: string, minutes: number) => void
  onAdd: (stationId: string, name: string) => void
  onTimingConfigChange: (stationId: string, config: TimingConfig) => void
}) {
  const [addName, setAddName] = useState('')
  const [timingModalOpen, setTimingModalOpen] = useState(false)

  return (
    <div className="rounded-2xl bg-white p-4 dark:bg-gray-800 overflow-visible">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
          {station.stationName}
        </p>
        <button
          onClick={() => setTimingModalOpen(true)}
          className="rounded-lg bg-gray-100 p-2 text-gray-500 active:bg-gray-200 dark:bg-gray-700 dark:text-gray-400 dark:active:bg-gray-600"
          aria-label={`הגדרות תזמון עמדה ${station.stationName}`}
        >
          ⚙️
        </button>
      </div>

      {timingModalOpen && (
        <StationTimingModal
          station={station}
          onClose={() => setTimingModalOpen(false)}
          onSave={onTimingConfigChange}
        />
      )}

      <SortableContext
        items={station.items.map((i) => i.id)}
        strategy={verticalListSortingStrategy}
      >
        <ReviewDroppableZone id={station.stationConfigId}>
          <div className="flex flex-col gap-1.5">
            {station.items.map((item) => (
              <ReviewItemRow
                key={item.id}
                item={item}
                onRename={onRename}
                onDurationChange={(id, mins) => onDurationChange(id, station.stationConfigId, mins)}
              />
            ))}
          </div>
        </ReviewDroppableZone>
      </SortableContext>

      {/* Add participant */}
      <div className="mt-3 flex gap-2">
        <input
          value={addName}
          onChange={(e) => setAddName(e.target.value)}
          placeholder="הוסף משתתף..."
          onKeyDown={(e) => {
            if (e.key === 'Enter' && addName.trim()) {
              onAdd(station.stationConfigId, addName.trim())
              setAddName('')
            }
          }}
          className="min-w-0 flex-1 rounded-xl bg-gray-100 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 outline-none ring-1 ring-gray-300 focus:ring-blue-500 dark:bg-gray-700 dark:text-gray-100 dark:placeholder-gray-500 dark:ring-gray-600"
        />
        <button
          onClick={() => {
            if (addName.trim()) {
              onAdd(station.stationConfigId, addName.trim())
              setAddName('')
            }
          }}
          className="rounded-xl bg-gray-100 px-3 py-2 text-sm text-gray-700 active:bg-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:active:bg-gray-600"
        >
          +
        </button>
      </div>
    </div>
  )
}
