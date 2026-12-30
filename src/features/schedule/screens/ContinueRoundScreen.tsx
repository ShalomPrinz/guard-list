import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useListGone } from '../hooks/useListGone'
import { useSchedule } from '../hooks/useSchedules'
import { roundEndRange, stationEnd } from '../logic/continueRound'
import { useWizard, DEFAULT_TIME_CONFIG } from '../WizardContext'
import { ChevronLeft, Clock } from 'lucide-react'
import Button from '../../../shared/ui/Button'
import BottomBar from '../../../shared/ui/BottomBar'
import Field from '../../../shared/ui/Field'
import NotFound from '../../../shared/ui/NotFound'
import PageHeader from '../../../shared/ui/PageHeader'
import Screen from '../../../shared/ui/Screen'

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function ContinueRoundScreen() {
  const { scheduleId } = useParams<{ scheduleId: string }>()
  const navigate = useNavigate()
  const { initSession } = useWizard()

  const schedule = useSchedule(scheduleId)
  useListGone(schedule !== undefined)

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  // ── Derive the previous round's end ──────────────────────────────────────

  const ends = roundEndRange(schedule?.stations ?? [])
  const plannedEndTime = ends?.latest.time ?? ''
  const stationsHaveDifferentEnds =
    ends !== null &&
    (ends.earliest.date !== ends.latest.date || ends.earliest.time !== ends.latest.time)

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
    const plannedStart = {
      time: ends?.latest.time ?? DEFAULT_TIME_CONFIG.startTime,
      date: ends?.latest.date ?? schedule.date,
    }
    // The round itself starts when its first station does
    const roundStart = useActual ? (ends?.earliest ?? plannedStart) : plannedStart

    // Build wizard stations with pre-filled configs (empty participants — filled in Step3)
    const wizardStations = schedule.stations.map((st) => {
      const start = (useActual && stationEnd(st)) || plannedStart

      return {
        config: { id: st.stationConfigId, name: st.stationName, type: 'time-based' as const },
        participants: [],
        startTime: start.time,
        startDate: start.date,
      }
    })

    initSession({
      mode: 'continue',
      groupId: schedule.groupId,
      groupName: schedule.name,
      parentScheduleId: schedule.id,
      continueEndTimeMode: endTimeMode,
      stations: wizardStations,
      timeConfig: {
        ...DEFAULT_TIME_CONFIG,
        startTime: roundStart.time,
        commandersOut: schedule.commandersOut,
        commanderGuards: schedule.commanderGuards,
      },
      scheduleName: roundName.trim() || `המשך — ${schedule.name}`,
      date: roundStart.date,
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
        .map((st) => `${st.stationName} ${stationEnd(st)?.time ?? plannedEndTime}`)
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
