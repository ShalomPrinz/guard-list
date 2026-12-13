import type { Schedule } from '../../../shared/types'
import Card from '../../../shared/ui/Card'
import Field from '../../../shared/ui/Field'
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
    <Card>
      <Field
        label={`עמדה ${index + 1}`}
        value={station.name}
        onChange={(e) => onNameChange(e.target.value)}
        placeholder={`עמדה ${index + 1}`}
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
    </Card>
  )
}
