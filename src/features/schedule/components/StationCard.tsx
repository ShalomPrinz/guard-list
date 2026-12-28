import { useState } from 'react'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { Clock, Shuffle } from 'lucide-react'
import Card from '../../../shared/ui/Card'
import Button from '../../../shared/ui/Button'
import DroppableZone from './DroppableZone'
import SortableRow from './SortableRow'
import StationTimingModal from './StationTimingModal'
import { describeShifts, type ReviewStation, type TimingConfig } from '../logic/review'
import type { StationState } from '../logic/orderBoard'

export default function StationCard({
  station,
  timed,
  round,
  emptyMinutes,
  onShuffle,
  onTimingChange,
  onSendHome,
  onRemove,
}: {
  station: StationState
  /** The station's shifts, in its participants' order. */
  timed: ReviewStation
  round: { date: string; startTime: string }
  /** The shift to show while nobody is placed here. */
  emptyMinutes: number
  onShuffle: () => void
  onTimingChange: (config: TimingConfig) => void
  onSendHome: (id: string) => void
  onRemove: (id: string) => void
}) {
  const [timingOpen, setTimingOpen] = useState(false)
  const minutes = timed.items.length
    ? timed.items.map((item) => item.durationMinutes)
    : [emptyMinutes]

  return (
    <Card className="overflow-visible">
      <p className="truncate text-lg font-semibold text-fg">{station.stationName}</p>
      <div className="mb-3 mt-2 grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          icon={Shuffle}
          onClick={onShuffle}
          className="!text-accent-text"
        >
          ערבב סדר
        </Button>
        <Button
          variant="secondary"
          icon={Clock}
          aria-label={`הגדרות תזמון עמדה ${station.stationName}`}
          onClick={() => setTimingOpen(true)}
          className="!text-accent-text"
        >
          תזמון
        </Button>
      </div>
      {minutes[0] > 0 && (
        <p className="mb-2 text-sm text-fg-muted">זמן שמירה לכל לוחם: {describeShifts(minutes)}</p>
      )}

      {timingOpen && (
        <StationTimingModal
          station={timed}
          round={round}
          onClose={() => setTimingOpen(false)}
          onSave={onTimingChange}
        />
      )}

      <SortableContext
        items={station.participants.map((p) => p.id)}
        strategy={verticalListSortingStrategy}
      >
        <DroppableZone id={`droppable-${station.stationConfigId}`}>
          <div className="flex flex-col gap-1.5">
            {station.participants.length === 0 && (
              <p className="py-3 text-center text-sm text-fg-muted">גרור שומר לכאן</p>
            )}
            {station.participants.map((item, i) => (
              <SortableRow
                key={item.id}
                item={item}
                startTime={timed.items[i]?.startTime}
                onSendHome={() => onSendHome(item.id)}
                onRemove={() => onRemove(item.id)}
              />
            ))}
          </div>
        </DroppableZone>
      </SortableContext>
    </Card>
  )
}
