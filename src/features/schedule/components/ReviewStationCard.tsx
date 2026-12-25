import { useId, useState } from 'react'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { Clock, Plus } from 'lucide-react'
import Card from '../../../shared/ui/Card'
import Button from '../../../shared/ui/Button'
import ReviewItemRow from './ReviewItemRow'
import ReviewDroppableZone from './ReviewDroppableZone'
import StationTimingModal from './StationTimingModal'
import type { ReviewStation, TimingConfig } from '../logic/review'

export default function ReviewStationCard({
  station,
  round,
  onRename,
  onDurationChange,
  onAdd,
  onTimingConfigChange,
}: {
  station: ReviewStation
  round: { date: string; startTime: string }
  onRename: (id: string, name: string) => void
  onDurationChange: (id: string, stationId: string, minutes: number) => void
  onAdd: (stationId: string, name: string) => void
  onTimingConfigChange: (stationId: string, config: TimingConfig) => void
}) {
  const addId = useId()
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
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold text-fg">{station.stationName}</p>
          {station.items.length > 0 && (
            <p className="text-sm text-fg-muted">
              {station.items.length} שומרים, עד {station.items[station.items.length - 1].endTime}
            </p>
          )}
        </div>
        <Button
          variant="ghost"
          icon={Clock}
          aria-label={`הגדרות תזמון עמדה ${station.stationName}`}
          onClick={() => setTimingModalOpen(true)}
          className="shrink-0 !text-accent-text"
        >
          תזמון
        </Button>
      </div>

      {timingModalOpen && (
        <StationTimingModal
          station={station}
          round={round}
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

      {/* Add participant: a quiet last row, with its button only once there is a name to add */}
      <div className="mt-1.5 flex min-h-12 items-center gap-1 rounded-xl border border-dashed border-line focus-within:border-accent">
        <label htmlFor={addId} className="flex min-h-11 shrink-0 items-center pr-3">
          <Plus aria-hidden className="h-5 w-5 text-fg-muted" />
        </label>
        <input
          id={addId}
          value={addName}
          onChange={(e) => setAddName(e.target.value)}
          placeholder="הוסף משתתף..."
          aria-label="הוסף משתתף"
          onKeyDown={(e) => {
            if (e.key === 'Enter') addParticipant()
          }}
          className="min-h-11 min-w-0 flex-1 bg-transparent px-2 text-base text-fg outline-none placeholder:text-fg-muted"
        />
        {addName.trim() && (
          <Button variant="ghost" onClick={addParticipant} className="!text-accent-text">
            הוסף
          </Button>
        )}
      </div>
    </Card>
  )
}
