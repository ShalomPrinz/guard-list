import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useSchedule } from '../hooks/useSchedules'
import { parseTimeToMinutes } from '../logic/scheduling'
import { useWizard, DEFAULT_TIME_CONFIG } from '../WizardContext'
import type { ScheduleStation } from '../../../shared/types'
import { ChevronLeft, Clock } from 'lucide-react'
import Button from '../../../shared/ui/Button'
import BottomBar from '../../../shared/ui/BottomBar'
import Field from '../../../shared/ui/Field'
import NotFound from '../../../shared/ui/NotFound'
import PageHeader from '../../../shared/ui/PageHeader'
import Screen from '../../../shared/ui/Screen'

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Returns the actual end time and date for the last participant in a station. */
function stationActualEnd(st: ScheduleStation): { time: string; date: string } | null {
  if (!st.participants.length) return null
  const last = st.participants[st.participants.length - 1]
  return { time: last.endTime, date: last.date }
}

/** Compare two date+time pairs; returns total minutes from epoch-like reference. */
function dateTimeToMins(date: string, time: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return (y * 365 + m * 30 + d) * 1440 + parseTimeToMinutes(time)
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function ContinueRoundScreen() {
  const { scheduleId } = useParams<{ scheduleId: string }>()
  const navigate = useNavigate()
  const { initSession } = useWizard()

  const schedule = useSchedule(scheduleId)

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  // ── Derive per-station end times ─────────────────────────────────────────

  const endTimes = (schedule?.stations ?? []).map((s) => stationActualEnd(s))

  // Planned end = maximum actual end across all stations
  let plannedEndTime = ''
  let plannedEndDate = ''
  if (endTimes.length > 0) {
    let maxMins = -Infinity
    endTimes.forEach((et) => {
      if (!et) return
      const m = dateTimeToMins(et.date, et.time)
      if (m > maxMins) {
        maxMins = m
        plannedEndTime = et.time
        plannedEndDate = et.date
      }
    })
  }

  // Do stations have different actual end times?
  const uniqueEndKeys = new Set(endTimes.filter(Boolean).map((et) => `${et!.date}T${et!.time}`))
  const stationsHaveDifferentEnds = uniqueEndKeys.size > 1

  // ── State ────────────────────────────────────────────────────────────────

  const [roundName, setRoundName] = useState(`המשך — ${schedule?.name ?? ''}`)
  const [endTimeMode, setEndTimeMode] = useState<'planned' | 'actual'>('planned')

  if (!schedule) {
    return <NotFound message="לוח שמירה לא נמצא." onHome={() => navigate('/')} />
  }

  // ── Start round ──────────────────────────────────────────────────────────

  function handleStart() {
    if (!schedule) return

    const useActual = stationsHaveDifferentEnds && endTimeMode === 'actual'

    // Build wizard stations with pre-filled configs (empty participants — filled in Step3)
    const wizardStations = schedule.stations.map((st) => {
      const end = stationActualEnd(st)
      const startTime = useActual ? (end?.time ?? plannedEndTime) : plannedEndTime
      const startDate = useActual ? (end?.date ?? plannedEndDate) : plannedEndDate

      return {
        config: { id: st.stationConfigId, name: st.stationName, type: 'time-based' as const },
        participants: [],
        startTime,
        startDate,
      }
    })

    // Use the earliest station's actual end as global start time reference
    let globalStartTime: string
    let newDate: string

    if (useActual && schedule.stations.length > 0) {
      let minMins = Infinity
      globalStartTime = plannedEndTime || DEFAULT_TIME_CONFIG.startTime
      newDate = plannedEndDate || schedule.date
      endTimes.forEach((et) => {
        if (!et) return
        const m = dateTimeToMins(et.date, et.time)
        if (m < minMins) {
          minMins = m
          globalStartTime = et.time
          newDate = et.date
        }
      })
    } else {
      globalStartTime = plannedEndTime || DEFAULT_TIME_CONFIG.startTime
      newDate = plannedEndDate || schedule.date
    }

    initSession({
      mode: 'continue',
      groupId: schedule.groupId,
      groupName: schedule.name,
      parentScheduleId: schedule.id,
      continueEndTimeMode: endTimeMode,
      stations: wizardStations,
      timeConfig: {
        ...DEFAULT_TIME_CONFIG,
        startTime: globalStartTime,
      },
      scheduleName: roundName.trim() || `המשך — ${schedule.name}`,
      date: newDate,
    })

    navigate('/schedule/new/step1')
  }

  // ── Render ────────────────────────────────────────────────────────────────

  const endModes = [
    {
      value: 'planned' as const,
      title: `זמן סיום מתוכנן (${plannedEndTime})`,
      hint: 'כל העמדות מתחילות באותה שעה',
    },
    {
      value: 'actual' as const,
      title: 'זמן סיום בפועל לכל עמדה',
      hint: schedule.stations
        .map((st) => `${st.stationName} ${stationActualEnd(st)?.time ?? plannedEndTime}`)
        .join(' · '),
    },
  ]

  return (
    <Screen>
      <PageHeader title="המשך סבב" onBack={() => navigate(`/schedule/${schedule.id}/result`)} />

      <Field
        label="שם הסבב החדש"
        value={roundName}
        onChange={(e) => setRoundName(e.target.value)}
        className="mb-6"
      />

      {!stationsHaveDifferentEnds && plannedEndTime && (
        <p className="flex items-center gap-2 text-base text-fg">
          <Clock aria-hidden className="h-5 w-5 shrink-0 text-accent" />
          מתחיל ב-{plannedEndTime}, כשהסבב הקודם מסתיים
        </p>
      )}

      {/* End time mode — only when stations finish at different times */}
      {stationsHaveDifferentEnds && (
        <fieldset className="mb-6">
          <legend className="mb-2 text-sm font-medium text-fg">זמן התחלה לסבב החדש</legend>
          <div className="flex flex-col gap-2">
            {endModes.map((mode) => (
              <label
                key={mode.value}
                className="flex min-h-11 cursor-pointer items-start gap-3 rounded-2xl border border-line bg-surface p-4 transition-colors duration-150 has-[:checked]:border-accent has-[:checked]:bg-accent-soft"
              >
                <input
                  type="radio"
                  name="endTimeMode"
                  checked={endTimeMode === mode.value}
                  onChange={() => setEndTimeMode(mode.value)}
                  className="mt-1 h-4 w-4 shrink-0 accent-accent"
                />
                <span>
                  <span className="block text-base font-medium text-fg">{mode.title}</span>
                  <span className="block text-sm text-fg-muted">{mode.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <BottomBar>
        <Button size="lg" iconEnd={ChevronLeft} fullWidth onClick={handleStart}>
          התחל סבב
        </Button>
      </BottomBar>
    </Screen>
  )
}
