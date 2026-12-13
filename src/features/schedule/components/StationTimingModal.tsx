import { useState } from 'react'
import { addDaysToDate } from '../logic/generateSchedule'
import { formatDate } from '../../../shared/logic/formatting'
import TimePicker from '../../../shared/ui/TimePicker'
import Modal from '../../../shared/ui/Modal'
import type { RoundingAlgorithm } from '../../../shared/types'
import type { DurationMode, ReviewStation, TimingConfig } from '../logic/review'

const ROUNDING_OPTIONS: { value: RoundingAlgorithm; label: string }[] = [
  { value: 'round-up-10', label: 'עיגול מעלה ל-10 דק׳' },
  { value: 'round-up-5', label: 'עיגול מעלה ל-5 דק׳' },
  { value: 'round-nearest', label: 'עיגול לדקה הקרובה' },
]

/** Drafts start from the station each time the modal mounts, so Cancel discards them. */
export default function StationTimingModal({
  station,
  onClose,
  onSave,
}: {
  station: ReviewStation
  onClose: () => void
  onSave: (stationId: string, config: TimingConfig) => void
}) {
  const [draftStartTime, setDraftStartTime] = useState(station.startTime)
  const [draftEndTime, setDraftEndTime] = useState(
    station.items[station.items.length - 1]?.endTime ?? '',
  )
  const [draftDurationMode, setDraftDurationMode] = useState<DurationMode>(station.durationMode)
  const [draftConstantDuration, setDraftConstantDuration] = useState(
    String(station.constantDurationMinutes ?? 60),
  )
  const [draftRounding, setDraftRounding] = useState<RoundingAlgorithm>(station.roundingAlgorithm)

  const startDate = station.startDate
  const endDate = draftEndTime < draftStartTime ? addDaysToDate(startDate, 1) : startDate
  const crossesMidnight = startDate !== endDate

  function handleSaveTiming() {
    onSave(station.stationConfigId, {
      startTime: draftStartTime,
      endTime: draftDurationMode === 'endingHour' ? draftEndTime : undefined,
      roundingAlgorithm: draftRounding,
      durationMode: draftDurationMode,
      constantDurationMinutes:
        draftDurationMode === 'constantDuration' ? Number(draftConstantDuration) : undefined,
    })
    onClose()
  }

  return (
    <Modal onClose={onClose} title={`הגדרות תזמון — ${station.stationName}`}>
      {/* Duration mode toggle */}
      <div className="mb-4 flex rounded-xl bg-gray-100 p-1 dark:bg-gray-800">
        <button
          type="button"
          onClick={() => setDraftDurationMode('endingHour')}
          className={`flex-1 rounded-lg py-2 text-sm font-medium transition-colors ${
            draftDurationMode === 'endingHour'
              ? 'bg-white text-gray-900 shadow-sm dark:bg-gray-700 dark:text-gray-100'
              : 'text-gray-500 dark:text-gray-400'
          }`}
        >
          זמן סיום
        </button>
        <button
          type="button"
          onClick={() => setDraftDurationMode('constantDuration')}
          className={`flex-1 rounded-lg py-2 text-sm font-medium transition-colors ${
            draftDurationMode === 'constantDuration'
              ? 'bg-white text-gray-900 shadow-sm dark:bg-gray-700 dark:text-gray-100'
              : 'text-gray-500 dark:text-gray-400'
          }`}
        >
          זמן קבוע לכל לוחם
        </button>
      </div>

      {/* Start time */}
      <div className="mb-4 flex items-center justify-between gap-4">
        <label className="text-sm text-gray-600 dark:text-gray-400 shrink-0">שעת התחלה:</label>
        <div className="flex items-center gap-2">
          <TimePicker value={draftStartTime} onChange={setDraftStartTime} />
          {crossesMidnight && draftDurationMode === 'endingHour' && (
            <span className="text-xs text-gray-400 dark:text-gray-500">
              {formatDate(startDate)}
            </span>
          )}
        </div>
      </div>

      {/* End time — shown when mode is 'endingHour' */}
      {draftDurationMode === 'endingHour' && (
        <div className="mb-4 flex items-center justify-between gap-4">
          <label className="text-sm text-gray-600 dark:text-gray-400 shrink-0">שעת סיום:</label>
          <div className="flex items-center gap-2">
            <TimePicker value={draftEndTime} onChange={setDraftEndTime} />
            {crossesMidnight && (
              <span className="text-xs text-gray-400 dark:text-gray-500">
                {formatDate(endDate)}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Constant duration — shown when mode is 'constantDuration' */}
      {draftDurationMode === 'constantDuration' && (
        <div className="mb-4">
          <label className="mb-1 block text-sm text-gray-600 dark:text-gray-400">
            משך קבוע לכל לוחם <span className="text-gray-400 dark:text-gray-500">(דקות)</span>
          </label>
          <input
            type="number"
            min={1}
            value={draftConstantDuration}
            onChange={(e) => setDraftConstantDuration(e.target.value)}
            placeholder="למשל: 60"
            className="w-full rounded-xl bg-gray-100 px-4 py-2.5 text-gray-900 placeholder-gray-400 outline-none ring-1 ring-gray-300 focus:ring-blue-500 dark:bg-gray-800 dark:text-gray-100 dark:placeholder-gray-500 dark:ring-gray-600"
          />
        </div>
      )}

      {/* Rounding — shown only when mode is 'endingHour' */}
      {draftDurationMode === 'endingHour' && (
        <div className="mb-6">
          <label className="mb-2 block text-sm text-gray-600 dark:text-gray-400">
            עיגול משמרת:
          </label>
          <select
            value={draftRounding}
            onChange={(e) => setDraftRounding(e.target.value as RoundingAlgorithm)}
            className="w-full rounded-xl bg-gray-100 px-4 py-2.5 text-gray-900 outline-none ring-1 ring-gray-300 focus:ring-blue-500 dark:[color-scheme:dark] dark:bg-gray-800 dark:text-gray-100 dark:ring-gray-600"
            style={{ minHeight: 44 }}
          >
            {ROUNDING_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Buttons */}
      <div className="flex gap-3">
        <button
          onClick={onClose}
          className="flex-1 rounded-2xl border border-gray-300 py-3 text-sm font-medium text-gray-700 active:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:active:bg-gray-800"
        >
          ביטול
        </button>
        <button
          onClick={handleSaveTiming}
          className="flex-1 rounded-2xl bg-blue-600 py-3 text-sm font-semibold text-white active:bg-blue-700"
        >
          שמור
        </button>
      </div>
    </Modal>
  )
}
