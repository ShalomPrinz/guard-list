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
import { addMinutesToTime, calcStationDurations, distributeParticipants } from '../logic/scheduling'
import { formatDate, computeEndDate, localToday } from '../../../shared/logic/formatting'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import TimePicker from '../../../shared/ui/TimePicker'
import StepHeader from '../../../shared/ui/StepHeader'
import BottomBar from '../../../shared/ui/BottomBar'
import Button from '../../../shared/ui/Button'
import Field from '../../../shared/ui/Field'
import SegmentedControl from '../../../shared/ui/SegmentedControl'
import { cn } from '../../../shared/ui/cn'
import Screen from '../../../shared/ui/Screen'
import Step2Preview from '../components/Step2Preview'

// A time beside its date; the inputs may shrink below the width the browser gives them
const pairClass =
  'grid grid-cols-2 items-start gap-3 [&>*]:min-w-0 [&_input]:min-w-0 [&_input]:appearance-none'

interface FieldError {
  field: 'start' | 'end' | 'duration'
  text: string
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
  const today = localToday()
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
  const [modeTapped, setModeTapped] = useState(false)
  const [endTime, setEndTime] = useState(tc.endTime ?? '')
  const [fixedDuration, setFixedDuration] = useState(
    tc.fixedDurationMinutes !== undefined ? String(tc.fixedDurationMinutes) : '',
  )
  const [rounding, setRounding] = useState<RoundingAlgorithm>(tc.roundingAlgorithm)
  const [unevenMode, setUnevenMode] = useState<UnevenMode>(tc.unevenMode)
  const [error, setError] = useState<FieldError | null>(null)
  const clearError = () => setError(null)
  const formRef = useRef<HTMLDivElement>(null)
  const [endDate, setEndDate] = useState(() =>
    computeEndDate(session.date || today, tc.startTime, tc.endTime ?? ''),
  )
  const userEditedEndDate = useRef(false)

  // ── Mode switching ─────────────────────────────────────────────────────────

  function handleModeChange(mode: TimeInputMode) {
    if (mode === timeMode) return
    // What was typed in the other mode stays, for a switch back; only the active mode is ever used
    setTimeMode(mode)
    setModeTapped(true)
    clearError()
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

  const startChanged = startTime !== tc.startTime || startDate !== session.date

  // ── Validation ────────────────────────────────────────────────────────────

  function validate(): FieldError | null {
    if (!startTime) return { field: 'start', text: 'יש להזין שעת התחלה' }
    if (timeMode === 'end-time' && !endTime) return { field: 'end', text: 'יש להזין שעת סיום' }
    if (timeMode === 'fixed-duration') {
      if (!fixedDuration) return { field: 'duration', text: 'יש להזין משך קבוע' }
      if (isNaN(Number(fixedDuration)) || Number(fixedDuration) <= 0)
        return { field: 'duration', text: 'משך חייב להיות מספר חיובי' }
    }
    const anyZero = durations.some((d) => d.roundedDurationMinutes <= 0)
    if (anyZero) {
      const field = timeMode === 'end-time' ? 'end' : 'duration'
      return { field, text: 'משך המשמרת חייב להיות גדול מ-0' }
    }
    return null
  }

  // ── Navigation ────────────────────────────────────────────────────────────

  function handleNext() {
    const err = validate()
    if (err) {
      setError(err)
      formRef.current?.querySelector<HTMLElement>(`[data-field="${err.field}"] input`)?.focus()
      return
    }
    saveAndGo('/schedule/new/step3')
  }

  // Both directions save the form, so Step 2 reopens with what was typed.
  function saveAndGo(path: string) {
    // If the user changed the global start time or date, propagate to all stations.
    // This preserves per-station start times (e.g. continue-round "actual" mode) when
    // the user hasn't touched the field, while correctly overriding them when they have.
    if (startChanged) {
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
    navigate(path)
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <Screen>
      <StepHeader step={2} total={4} title="הגדרת זמנים" />

      <div ref={formRef} className="flex flex-col gap-5">
        <div className={pairClass}>
          <div data-field="start">
            <p className="mb-1.5 text-sm font-medium text-fg">שעת התחלה</p>
            <TimePicker
              label="שעת התחלה"
              value={startTime}
              onChange={(v) => {
                setStartTime(v)
                clearError()
              }}
              invalid={error?.field === 'start'}
            />
          </div>
          <Field
            label="תאריך התחלה"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            hint={formatDate(startDate)}
            className="dark:[color-scheme:dark]"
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
          <div className={pairClass}>
            <div data-field="end">
              <p className="mb-1.5 text-sm font-medium text-fg">שעת סיום</p>
              <TimePicker
                label="שעת סיום"
                value={endTime}
                onChange={(v) => {
                  setEndTime(v)
                  clearError()
                }}
                invalid={error?.field === 'end'}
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
          <div data-field="duration">
            <Field
              label="משך קבוע לכל שומר (דקות)"
              type="number"
              inputMode="numeric"
              min={1}
              value={fixedDuration}
              onChange={(e) => {
                setFixedDuration(e.target.value)
                clearError()
              }}
              placeholder="למשל: 90"
              autoFocus={modeTapped}
              aria-invalid={error?.field === 'duration' || undefined}
              className="[&_[aria-invalid]]:border-danger"
            />
          </div>
        )}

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

        <Step2Preview
          rows={session.stations.map((station, i) => ({
            id: station.config.id,
            name: station.config.name,
            count: durations[i].participantCount,
            minutes: durations[i].roundedDurationMinutes,
            endTime: addMinutesToTime(
              startChanged ? startTime || '00:00' : station.startTime,
              durations[i].roundedDurationMinutes * durations[i].participantCount,
            ).time,
          }))}
          emptyHint={
            timeMode === 'end-time'
              ? 'בחר שעת סיום כדי לראות כמה זמן כל לוחם שומר'
              : 'הזן משך כדי לראות מתי כל עמדה מסיימת'
          }
          rounding={rounding}
          onRoundingChange={setRounding}
        />
      </div>

      <BottomBar error={error?.text}>
        <Button
          variant="secondary"
          size="lg"
          icon={ChevronRight}
          className="flex-1"
          onClick={() => saveAndGo('/schedule/new/step1')}
        >
          חזרה
        </Button>
        <Button size="lg" iconEnd={ChevronLeft} className="flex-[2]" onClick={handleNext}>
          הבא
        </Button>
      </BottomBar>
    </Screen>
  )
}
