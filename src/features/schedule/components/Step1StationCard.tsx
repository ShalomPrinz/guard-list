import type { Schedule } from '../../../shared/types'
import { useId } from 'react'
import { inputClass } from '../../../shared/ui/Field'
import { cn } from '../../../shared/ui/cn'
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

/** One station's row in the names card: its number beside the name, and a new station's start time. */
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
  const inputId = useId()
  return (
    <div>
      <div className="flex items-center gap-3">
        <label htmlFor={inputId} className="w-16 shrink-0 text-sm font-medium text-fg">
          {`עמדה ${index + 1}`}
        </label>
        <input
          id={inputId}
          value={station.name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder={`עמדה ${index + 1}`}
          className={cn(inputClass, 'min-w-0 flex-1')}
        />
      </div>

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
