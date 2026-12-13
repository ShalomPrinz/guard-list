import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGroup } from '../../groups/hooks/useGroups'
import { useWizard } from '../WizardContext'
import type {
  RoundingAlgorithm,
  UnevenMode,
  TimeInputMode,
  WizardSession,
} from '../../../shared/types'
import { calcStationDurations, distributeParticipants } from '../logic/scheduling'
import { formatDate, computeEndDate } from '../../../shared/logic/formatting'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import TimePicker from '../../../shared/ui/TimePicker'
import StepHeader from '../../../shared/ui/StepHeader'
import BottomBar from '../../../shared/ui/BottomBar'
import Button from '../../../shared/ui/Button'
import Card from '../../../shared/ui/Card'
import Field from '../../../shared/ui/Field'
import Select from '../../../shared/ui/Select'
import SegmentedControl from '../../../shared/ui/SegmentedControl'
import { cn } from '../../../shared/ui/cn'

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatDuration(minutes: number): string {
  if (minutes <= 0) return '—'
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m} דק'`
  if (m === 0) return `${h} ש'`
  return `${h} ש' ${m} דק'`
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function Step2_Time() {
  const navigate = useNavigate()
  const { session } = useWizard()

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  // Guard: must have a session with stations
  useEffect(() => {
    if (!session) navigate('/fallback')
  }, [session, navigate])
  if (!session) return null

  return <Step2TimeForm session={session} />
}

// The form lives in its own component so its hooks never run after the guard's early return.
function Step2TimeForm({ session }: { session: WizardSession }) {
  const navigate = useNavigate()
  const { updateTimeConfig, updateSession, updateStations } = useWizard()

  // ── Local form state (pre-filled from session if coming back) ─────────────

  const tc = session.timeConfig
  const today = new Date().toISOString().split('T')[0]
  const [startDate, setStartDate] = useState(session.date || today)
  const [startTime, setStartTime] = useState(tc.startTime)

  // Derive initial mode: prefer stored timeInputMode, then infer from values
  const initialMode: TimeInputMode =
    tc.timeInputMode ??
    (tc.fixedDurationMinutes !== undefined
      ? 'fixed-duration'
      : tc.endTime !== undefined
        ? 'end-time'
        : 'end-time')

  const [timeMode, setTimeMode] = useState<TimeInputMode>(initialMode)
  const [endTime, setEndTime] = useState(tc.endTime ?? '')
  const [fixedDuration, setFixedDuration] = useState(
    tc.fixedDurationMinutes !== undefined ? String(tc.fixedDurationMinutes) : '',
  )
  const [rounding, setRounding] = useState<RoundingAlgorithm>(tc.roundingAlgorithm)
  const [unevenMode, setUnevenMode] = useState<UnevenMode>(tc.unevenMode)
  const [error, setError] = useState('')
  const [endDate, setEndDate] = useState(() =>
    computeEndDate(session.date || today, tc.startTime, tc.endTime ?? ''),
  )
  const userEditedEndDate = useRef(false)

  // ── Mode switching ─────────────────────────────────────────────────────────

  function handleModeChange(mode: TimeInputMode) {
    if (mode === timeMode) return
    if (mode === 'fixed-duration') {
      // Leaving end-time mode: clear end time
      setEndTime('')
      userEditedEndDate.current = false
    } else {
      // Leaving fixed-duration mode: clear fixed duration
      setFixedDuration('')
    }
    setTimeMode(mode)
    setError('')
  }

  // ── Derived values ────────────────────────────────────────────────────────

  const group = useGroup(session.groupId || undefined)
  const baseCount = group?.members.filter((m) => m.availability === 'base').length ?? 0

  // Expected participant distribution across stations
  const expectedCounts =
    session.stations.length > 0 ? distributeParticipants(baseCount, session.stations.length) : []

  const isUneven =
    session.stations.length >= 2 && baseCount > 0 && baseCount % session.stations.length !== 0

  const fixedDurationNum = fixedDuration !== '' ? Number(fixedDuration) : undefined

  // Live duration preview per station
  const durations =
    expectedCounts.length > 0
      ? calcStationDurations({
          startTime,
          endTime: timeMode === 'end-time' ? endTime || undefined : undefined,
          fixedDurationMinutes: timeMode === 'fixed-duration' ? fixedDurationNum : undefined,
          roundingAlgorithm: rounding,
          unevenMode: isUneven ? unevenMode : 'equal-duration',
          stationParticipantCounts: expectedCounts,
        })
      : []

  // Auto-recompute end date when start date/time or end time changes,
  // unless the user has manually edited it.
  useEffect(() => {
    if (!userEditedEndDate.current) {
      setEndDate(computeEndDate(startDate, startTime, endTime))
    }
  }, [startDate, startTime, endTime])

  const autoEndDate = computeEndDate(startDate, startTime, endTime)
  const showEndDate = timeMode === 'end-time' && endTime !== '' && autoEndDate !== startDate

  // ── Validation ────────────────────────────────────────────────────────────

  function validate(): string | null {
    if (!startTime) return 'יש להזין שעת התחלה'
    if (timeMode === 'end-time' && !endTime) return 'יש להזין שעת סיום'
    if (timeMode === 'fixed-duration') {
      if (!fixedDuration) return 'יש להזין משך קבוע'
      if (isNaN(Number(fixedDuration)) || Number(fixedDuration) <= 0)
        return 'משך חייב להיות מספר חיובי'
    }
    const anyZero = durations.some((d) => d.roundedDurationMinutes <= 0)
    if (anyZero) return 'משך המשמרת חייב להיות גדול מ-0'
    return null
  }

  // ── Navigation ────────────────────────────────────────────────────────────

  function handleNext() {
    const err = validate()
    if (err) {
      setError(err)
      return
    }

    // If the user changed the global start time or date, propagate to all stations.
    // This preserves per-station start times (e.g. continue-round "actual" mode) when
    // the user hasn't touched the field, while correctly overriding them when they have.
    if (startTime !== tc.startTime || startDate !== session.date) {
      updateStations(session.stations.map((s) => ({ ...s, startTime, startDate })))
    }

    updateSession({ date: startDate })
    updateTimeConfig({
      startTime,
      endTime: timeMode === 'end-time' ? endTime || undefined : undefined,
      fixedDurationMinutes:
        timeMode === 'fixed-duration' && fixedDuration !== '' ? Number(fixedDuration) : undefined,
      roundingAlgorithm: rounding,
      unevenMode,
      timeInputMode: timeMode,
    })
    navigate('/schedule/new/step3')
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="animate-fadein mx-auto max-w-lg px-4 py-6">
      <StepHeader step={2} total={4} title="הגדרת זמנים" />

      <div className="flex flex-col gap-5">
        <Field
          label="תאריך התחלה"
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          hint={formatDate(startDate)}
          className="dark:[color-scheme:dark]"
        />

        <div>
          <p className="mb-1.5 text-sm font-medium text-fg">שעת התחלה</p>
          <TimePicker
            label="שעת התחלה"
            value={startTime}
            onChange={(v) => {
              setStartTime(v)
              setError('')
            }}
            className="w-full"
          />
        </div>

        <SegmentedControl<TimeInputMode>
          label="אופן חישוב הזמנים"
          value={timeMode}
          onChange={handleModeChange}
          options={[
            { value: 'end-time', label: 'שעת סיום' },
            { value: 'fixed-duration', label: 'זמן קבוע לכל לוחם' },
          ]}
        />

        {timeMode === 'end-time' && (
          <div className="flex flex-col gap-3">
            <div>
              <p className="mb-1.5 text-sm font-medium text-fg">שעת סיום</p>
              <TimePicker
                label="שעת סיום"
                value={endTime}
                onChange={(v) => {
                  setEndTime(v)
                  setError('')
                }}
                className="w-full"
              />
            </div>
            {/* End date: shown when the schedule crosses midnight, editable */}
            {showEndDate && (
              <Field
                label="תאריך סיום"
                type="date"
                value={endDate}
                onChange={(e) => {
                  userEditedEndDate.current = true
                  setEndDate(e.target.value)
                }}
                hint={formatDate(userEditedEndDate.current ? endDate : autoEndDate)}
                className="animate-fadein dark:[color-scheme:dark]"
              />
            )}
          </div>
        )}

        {timeMode === 'fixed-duration' && (
          <Field
            label="משך קבוע לכל שומר (דקות)"
            type="number"
            inputMode="numeric"
            min={1}
            value={fixedDuration}
            onChange={(e) => {
              setFixedDuration(e.target.value)
              setError('')
            }}
            placeholder="למשל: 90"
          />
        )}

        <Select
          label="עיגול משך המשמרת"
          value={rounding}
          onChange={(e) => setRounding(e.target.value as RoundingAlgorithm)}
          className="dark:[color-scheme:dark]"
        >
          <option value="round-up-10">עיגול למעלה ל-10 דקות (מומלץ)</option>
          <option value="round-up-5">עיגול למעלה ל-5 דקות</option>
          <option value="round-nearest">עיגול לדקה הקרובה</option>
        </Select>

        {/* Uneven distribution mode: only shown when relevant */}
        {isUneven && (
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-fg">
              חלוקה לא שווה — {baseCount} חיילים על {session.stations.length} עמדות
            </legend>
            <div className="flex flex-col gap-2">
              {(
                [
                  {
                    value: 'equal-duration',
                    title: 'משך שווה לכולם',
                    note: 'עמדה עם פחות שומרים מסיימת מוקדם יותר',
                  },
                  {
                    value: 'equal-endtime',
                    title: 'סיום שווה לכולם',
                    note: 'עמדה עם פחות שומרים — משמרת ארוכה יותר',
                  },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.value}
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 transition-colors duration-150',
                    unevenMode === opt.value
                      ? 'border-accent bg-accent-soft'
                      : 'border-line bg-surface',
                  )}
                >
                  <input
                    type="radio"
                    name="unevenMode"
                    checked={unevenMode === opt.value}
                    onChange={() => setUnevenMode(opt.value)}
                    className="h-5 w-5 shrink-0 accent-accent"
                  />
                  <div>
                    <p className="text-base text-fg">{opt.title}</p>
                    <p className="text-sm text-fg-muted">{opt.note}</p>
                  </div>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {/* Live preview */}
        {durations.length > 0 && (
          <Card>
            <p className="mb-3 text-sm font-semibold text-fg-muted">זמן שמירה בכל עמדה</p>
            <div className="flex flex-col gap-2">
              {session.stations.map((station, i) => {
                const d = durations[i]
                return (
                  <div key={station.config.id} className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate text-base text-fg">
                      {station.config.name}
                    </span>
                    <div className="shrink-0 text-left">
                      <span className="text-base font-semibold tabular-nums text-fg">
                        {formatDuration(d.roundedDurationMinutes)}
                      </span>
                      <span className="mr-2 text-sm text-fg-muted">
                        × {d.participantCount} שומרים
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>
        )}
      </div>

      <BottomBar error={error}>
        <Button
          variant="secondary"
          size="lg"
          icon={ChevronRight}
          className="flex-1"
          onClick={() => navigate('/schedule/new/step1')}
        >
          חזרה
        </Button>
        <Button size="lg" iconEnd={ChevronLeft} className="flex-[2]" onClick={handleNext}>
          הבא
        </Button>
      </BottomBar>
    </div>
  )
}
