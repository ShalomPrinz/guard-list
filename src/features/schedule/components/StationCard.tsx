import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { Clock, Shuffle } from 'lucide-react'
import Card from '../../../shared/ui/Card'
import Button from '../../../shared/ui/Button'
import DroppableZone from './DroppableZone'
import SortableRow from './SortableRow'
import type { StationState } from '../logic/orderBoard'

export default function StationCard({
  station,
  durationMinutes,
  lastMinutes,
  startTimes,
  onShuffle,
  onSendHome,
  onRemove,
}: {
  station: StationState
  durationMinutes: number
  /** The last shift, which an exact end hour may make shorter or longer than the others. */
  lastMinutes: number | undefined
  /** When each participant's shift starts, in the station's order. */
  startTimes: string[]
  onShuffle: () => void
  onSendHome: (id: string) => void
  onRemove: (id: string) => void
}) {
  return (
    <Card className="overflow-visible">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold text-fg">{station.stationName}</p>
          {durationMinutes > 0 && (
            <p className="flex items-center gap-1 text-sm text-fg-muted">
              <Clock aria-hidden className="h-4 w-4" />
              זמן שמירה לכל לוחם: {durationMinutes} דקות
              {lastMinutes !== undefined &&
                lastMinutes !== durationMinutes &&
                ` (האחרון ${lastMinutes})`}
            </p>
          )}
        </div>
        <Button
          variant="ghost"
          icon={Shuffle}
          onClick={onShuffle}
          className="shrink-0 !text-accent-text"
        >
          ערבב סדר
        </Button>
      </div>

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
                startTime={startTimes[i]}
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
