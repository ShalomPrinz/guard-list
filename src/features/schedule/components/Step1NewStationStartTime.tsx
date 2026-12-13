import type { Schedule } from '../../../shared/types'
import TimePicker from '../../../shared/ui/TimePicker'
import Select from '../../../shared/ui/Select'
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
    <div className="mt-4 rounded-xl bg-warning-soft p-3">
      <p className="mb-2 text-sm font-medium text-warning-text">עמדה חדשה — יש לבחור שעת התחלה</p>
      <div className="flex flex-col gap-1">
        {/* Option A: custom time */}
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input
            type="radio"
            name={`new-station-type-${stationId}`}
            checked={!sel || sel.type === 'custom'}
            onChange={() =>
              onChange({ type: 'custom', time: customStartTime(sel, sessionStartTime) })
            }
            className="h-5 w-5 shrink-0 accent-accent"
          />
          <span className="text-base text-fg">שעת התחלה מותאמת אישית</span>
        </label>
        {(!sel || sel.type === 'custom') && (
          <div className="mb-2 mr-8">
            <TimePicker
              label="שעת התחלה"
              value={customStartTime(sel, sessionStartTime)}
              onChange={(t) => onChange({ type: 'custom', time: t })}
            />
          </div>
        )}

        {/* Option B: inherit from previous station */}
        {parentSchedule && parentSchedule.stations.length > 0 && (
          <>
            <label className="flex min-h-11 cursor-pointer items-center gap-3">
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
                className="h-5 w-5 shrink-0 accent-accent"
              />
              <span className="text-base text-fg">התחל לפי עמדה קיימת</span>
            </label>
            {sel?.type === 'inherit' && (
              <Select
                label="עמדה קיימת"
                hideLabel
                value={sel.stationConfigId}
                onChange={(e) => onChange({ type: 'inherit', stationConfigId: e.target.value })}
                className="mr-8"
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
              </Select>
            )}
          </>
        )}
      </div>
    </div>
  )
}
