import type { Schedule } from '../../../shared/types'
import type { NewStationTime, StationForm } from '../logic/stationForms'
import Step1NewStationStartTime from './Step1NewStationStartTime'

interface Props {
  station: StationForm
  index: number
  isNewStation: boolean
  sel: NewStationTime | undefined
  sessionStartTime: string | undefined
  parentSchedule: Schedule | undefined
  onNameChange: (name: string) => void
  onStartTimeChange: (sel: NewStationTime) => void
}

export default function Step1StationCard({
  station,
  index,
  isNewStation,
  sel,
  sessionStartTime,
  parentSchedule,
  onNameChange,
  onStartTimeChange,
}: Props) {
  return (
    <div className="rounded-2xl bg-gray-100 p-4 dark:bg-gray-800">
      <p className="mb-3 text-xs font-semibold text-gray-500 dark:text-gray-400">
        עמדה {index + 1}
      </p>
      <input
        type="text"
        value={station.name}
        onChange={(e) => onNameChange(e.target.value)}
        placeholder={`עמדה ${index + 1}`}
        className="w-full rounded-xl bg-gray-200 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 outline-none ring-1 ring-gray-300 focus:ring-blue-500 dark:bg-gray-700 dark:text-gray-100 dark:placeholder-gray-500 dark:ring-gray-600"
      />

      {isNewStation && (
        <Step1NewStationStartTime
          stationId={station.id}
          sel={sel}
          sessionStartTime={sessionStartTime}
          parentSchedule={parentSchedule}
          onChange={onStartTimeChange}
        />
      )}
    </div>
  )
}
