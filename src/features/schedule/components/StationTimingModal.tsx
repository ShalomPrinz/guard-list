import { useState } from 'react'
import { addDaysToDate } from '../logic/generateSchedule'
import { formatDate } from '../../../shared/logic/formatting'
import TimePicker from '../../../shared/ui/TimePicker'
import Modal from '../../../shared/ui/Modal'
import Button from '../../../shared/ui/Button'
import Field from '../../../shared/ui/Field'
import Select from '../../../shared/ui/Select'
import SegmentedControl from '../../../shared/ui/SegmentedControl'
import type { RoundingAlgorithm } from '../../../shared/types'
import {
  timingStartDate,
  type DurationMode,
  type ReviewStation,
  type TimingConfig,
} from '../logic/review'

const ROUNDING_OPTIONS: { value: RoundingAlgorithm; label: string }[] = [
  { value: 'round-up-10', label: 'עיגול מעלה ל-10 דק׳' },
  { value: 'round-up-5', label: 'עיגול מעלה ל-5 דק׳' },
  { value: 'round-nearest', label: 'עיגול לדקה הקרובה' },
]

/** Drafts start from the station each time the modal mounts, so Cancel discards them. */
export default function StationTimingModal({
  station,
  round,
  onClose,
  onSave,
}: {
  station: ReviewStation
  round: { date: string; startTime: string }
  onClose: () => void
  onSave: (stationId: string, config: TimingConfig) => void
}) {
  const [draftStartTime, setDraftStartTime] = useState(station.startTime)
  const [draftEndTime, setDraftEndTime] = useState(
    station.items[station.items.length - 1]?.endTime ?? '',
  )
  const [draftDurationMode, setDraftDurationMode] = useState<DurationMode>(station.durationMode)
  const [modeTapped, setModeTapped] = useState(false)
  const [draftConstantDuration, setDraftConstantDuration] = useState(
    String(station.constantDurationMinutes ?? 60),
  )
  const [draftRounding, setDraftRounding] = useState<RoundingAlgorithm>(station.roundingAlgorithm)

  const startDate = timingStartDate(station, draftStartTime, round)
  const endDate = draftEndTime < draftStartTime ? addDaysToDate(startDate, 1) : startDate
  const crossesMidnight = startDate !== endDate

  function handleSaveTiming() {
    onSave(station.stationConfigId, {
      startTime: draftStartTime,
      startDate,
      endTime: draftDurationMode === 'endingHour' ? draftEndTime : undefined,
      roundingAlgorithm: draftRounding,
      durationMode: draftDurationMode,
      constantDurationMinutes:
        draftDurationMode === 'constantDuration' ? Number(draftConstantDuration) : undefined,
    })
    onClose()
  }

  return (
    <Modal
      size="sheet"
      onClose={onClose}
      title={`הגדרות תזמון — ${station.stationName}`}
      footer={
        <>
          <Button variant="secondary" size="lg" className="flex-1" onClick={onClose}>
            ביטול
          </Button>
          <Button size="lg" className="flex-1" onClick={handleSaveTiming}>
            שמור
          </Button>
        </>
      }
    >
      <SegmentedControl<DurationMode>
        label="אופן חישוב הזמנים"
        value={draftDurationMode}
        onChange={(mode) => {
          setDraftDurationMode(mode)
          setModeTapped(true)
        }}
        options={[
          { value: 'endingHour', label: 'זמן סיום' },
          { value: 'constantDuration', label: 'זמן קבוע לכל לוחם' },
        ]}
      />

      <div className="mt-4 flex flex-col gap-4">
        <TimeRow
          label="שעת התחלה"
          value={draftStartTime}
          onChange={setDraftStartTime}
          date={crossesMidnight && draftDurationMode === 'endingHour' ? startDate : undefined}
        />

        {draftDurationMode === 'endingHour' && (
          <TimeRow
            label="שעת סיום"
            value={draftEndTime}
            onChange={setDraftEndTime}
            date={crossesMidnight ? endDate : undefined}
          />
        )}

        {draftDurationMode === 'constantDuration' && (
          <Field
            label="משך קבוע לכל לוחם (דקות)"
            type="number"
            inputMode="numeric"
            min={1}
            value={draftConstantDuration}
            onChange={(e) => setDraftConstantDuration(e.target.value)}
            placeholder="למשל: 60"
            autoFocus={modeTapped}
          />
        )}

        {draftDurationMode === 'endingHour' && (
          <Select
            label="עיגול משמרת"
            value={draftRounding}
            onChange={(e) => setDraftRounding(e.target.value as RoundingAlgorithm)}
            className="dark:[color-scheme:dark]"
          >
            {ROUNDING_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        )}
      </div>
    </Modal>
  )
}

function TimeRow({
  label,
  value,
  onChange,
  date,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  date: string | undefined
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="shrink-0 text-sm font-medium text-fg">{label}</span>
      <div className="flex items-center gap-2">
        {date && <span className="text-sm text-fg-muted">{formatDate(date)}</span>}
        <TimePicker label={label} value={value} onChange={onChange} />
      </div>
    </div>
  )
}
