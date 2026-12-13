import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import DroppableZone from './DroppableZone'
import SortableRow from './SortableRow'
import type { StationState } from '../logic/orderBoard'

export default function StationCard({
  station,
  durationMinutes,
  onShuffle,
  onSendHome,
  onRemove,
}: {
  station: StationState
  durationMinutes: number
  onShuffle: () => void
  onSendHome: (id: string) => void
  onRemove: (id: string) => void
}) {
  return (
    <div className="rounded-2xl bg-gray-50 p-4 dark:bg-gray-800 overflow-visible">
      <div className="mb-3 flex items-center justify-between">
        <p className="font-semibold text-gray-900 dark:text-gray-100">{station.stationName}</p>
        <button
          onClick={onShuffle}
          className="rounded-lg bg-gray-200 px-2.5 py-1 text-xs text-gray-700 active:bg-gray-300 dark:bg-gray-700 dark:text-gray-300 dark:active:bg-gray-600"
        >
          ערבב
        </button>
      </div>
      {durationMinutes > 0 && (
        <p className="mb-2 w-full text-right text-xs text-gray-500 dark:text-gray-400">
          זמן שמירה לכל לוחם: {durationMinutes} דקות
        </p>
      )}

      <SortableContext
        items={station.participants.map((p) => p.id)}
        strategy={verticalListSortingStrategy}
      >
        <DroppableZone id={`droppable-${station.stationConfigId}`}>
          <div className="flex flex-col gap-1.5">
            {station.participants.length === 0 && (
              <p className="py-3 text-center text-xs text-gray-400 dark:text-gray-600">
                גרור שומר לכאן
              </p>
            )}
            {station.participants.map((item) => (
              <SortableRow
                key={item.id}
                item={item}
                onToggleAvailability={(newStatus) => {
                  if (newStatus === 'home') onSendHome(item.id)
                  // Base is the default for station items; no-op if toggling to 'base'
                }}
                onRemove={() => onRemove(item.id)}
              />
            ))}
          </div>
        </DroppableZone>
      </SortableContext>
    </div>
  )
}
