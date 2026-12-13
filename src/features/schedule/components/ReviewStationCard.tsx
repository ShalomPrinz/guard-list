import { useState } from 'react'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { Plus, Settings2 } from 'lucide-react'
import Card from '../../../shared/ui/Card'
import IconButton from '../../../shared/ui/IconButton'
import { inputClass } from '../../../shared/ui/Field'
import { cn } from '../../../shared/ui/cn'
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

  function addParticipant() {
    if (!addName.trim()) return
    onAdd(station.stationConfigId, addName.trim())
    setAddName('')
  }

  return (
    <Card className="overflow-visible">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-lg font-semibold text-fg">{station.stationName}</p>
        <IconButton
          icon={Settings2}
          label={`הגדרות תזמון עמדה ${station.stationName}`}
          onClick={() => setTimingModalOpen(true)}
        />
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
          aria-label="הוסף משתתף"
          onKeyDown={(e) => {
            if (e.key === 'Enter') addParticipant()
          }}
          className={cn(inputClass, 'min-w-0 flex-1')}
        />
        <IconButton
          icon={Plus}
          label="הוסף"
          onClick={addParticipant}
          className="border border-line bg-surface text-accent-text"
        />
      </div>
    </Card>
  )
}
