import type { Schedule } from '../../../shared/types'
import TimePicker from '../../../shared/ui/TimePicker'
import { customStartTime, type NewStationTime } from '../logic/stationForms'

interface Props {
  stationId: string
  sel: NewStationTime | undefined
  sessionStartTime: string | undefined
  parentSchedule: Schedule | undefined
  onChange: (sel: NewStationTime) => void
}

/** Start time choice for a station added in continue mode: a custom time or a previous station's end. */
export default function Step1NewStationStartTime({
  stationId,
  sel,
  sessionStartTime,
  parentSchedule,
  onChange,
}: Props) {
  return (
    <div className="mt-3 border-t border-amber-200 pt-3 dark:border-amber-800">
      <p className="mb-2 text-xs font-medium text-amber-700 dark:text-amber-400">
        עמדה חדשה — יש לבחור שעת התחלה
      </p>
      <div className="flex flex-col gap-2">
        {/* Option A: custom time */}
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="radio"
            name={`new-station-type-${stationId}`}
            checked={!sel || sel.type === 'custom'}
            onChange={() =>
              onChange({ type: 'custom', time: customStartTime(sel, sessionStartTime) })
            }
            className="shrink-0"
          />
          <span className="text-sm text-gray-800 dark:text-gray-200">שעת התחלה מותאמת אישית</span>
        </label>
        {(!sel || sel.type === 'custom') && (
          <div className="mr-5">
            <TimePicker
              value={customStartTime(sel, sessionStartTime)}
              onChange={(t) => onChange({ type: 'custom', time: t })}
            />
          </div>
        )}

        {/* Option B: inherit from previous station */}
        {parentSchedule && parentSchedule.stations.length > 0 && (
          <>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="radio"
                name={`new-station-type-${stationId}`}
                checked={sel?.type === 'inherit'}
                onChange={() =>
                  onChange({
                    type: 'inherit',
                    stationConfigId: parentSchedule.stations[0].stationConfigId,
                  })
                }
                className="shrink-0"
              />
              <span className="text-sm text-gray-800 dark:text-gray-200">התחל לפי עמדה קיימת</span>
            </label>
            {sel?.type === 'inherit' && (
              <select
                value={sel.stationConfigId}
                onChange={(e) => onChange({ type: 'inherit', stationConfigId: e.target.value })}
                className="mr-5 rounded-xl bg-gray-200 px-3 py-2 text-sm text-gray-900 outline-none dark:bg-gray-700 dark:text-gray-100"
              >
                {parentSchedule.stations.map((st) => {
                  const lastP = st.participants[st.participants.length - 1]
                  return (
                    <option key={st.stationConfigId} value={st.stationConfigId}>
                      {st.stationName}
                      {lastP ? ` (${lastP.endTime})` : ''}
                    </option>
                  )
                })}
              </select>
            )}
          </>
        )}
      </div>
    </div>
  )
}
