import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGroup } from '../../groups/hooks/useGroups'
import { upsertSchedule } from '../../schedule/storage/schedules'
import { addMinutesToTime } from '../../schedule/logic/scheduling'
import { recordShift } from '../../statistics/storage/statistics'
import { useShortListWizard } from '../ShortListWizardContext'
import { generateShortListSchedule } from '../logic/shortListGeneration'
import { Check, ChevronRight } from 'lucide-react'
import TimePicker from '../../../shared/ui/TimePicker'
import StepHeader from '../../../shared/ui/StepHeader'
import BottomBar from '../../../shared/ui/BottomBar'
import Button from '../../../shared/ui/Button'
import Field from '../../../shared/ui/Field'
import Screen from '../../../shared/ui/Screen'

export default function ShortListStep2() {
  const navigate = useNavigate()
  const {
    session,
    setStartTime: setContextStartTime,
    setMinutesPerWarrior: setContextMinutesPerWarrior,
    setNumberOfWarriors: setContextNumberOfWarriors,
  } = useShortListWizard()

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  // Guard: if no session, redirect to home
  useEffect(() => {
    if (!session) {
      navigate('/fallback')
    }
  }, [session, navigate])

  const group = useGroup(session?.groupId)
  const availableCount = group ? group.members.filter((m) => m.availability === 'base').length : 0

  const startHour = session?.startHour ?? 14
  const startMinute = session?.startMinute ?? 0
  const [minutesPerWarriorStr, setMinutesPerWarriorStr] = useState(
    String(session?.minutesPerWarrior ?? 60),
  )
  const [numberOfWarriorsStr, setNumberOfWarriorsStr] = useState(
    String(session?.numberOfWarriors ?? 1),
  )
  const [minutesError, setMinutesError] = useState('')
  const [numberOfWarriorsError, setNumberOfWarriorsError] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const startTime = `${String(startHour).padStart(2, '0')}:${String(startMinute).padStart(2, '0')}`

  function handleSetStartTime(time: string) {
    const parts = time.split(':')
    const hour = parseInt(parts[0], 10)
    const minute = parseInt(parts[1] ?? '0', 10)
    setContextStartTime(hour, minute)
  }

  // Editing a field clears its error, so its "סך הכל" hint comes back for the new value
  function handleSetMinutesPerWarrior(raw: string) {
    setMinutesPerWarriorStr(raw)
    setMinutesError('')
    const val = parseInt(raw, 10)
    if (!isNaN(val)) {
      setContextMinutesPerWarrior(val)
    }
  }

  function handleSetNumberOfWarriors(raw: string) {
    setNumberOfWarriorsStr(raw)
    setNumberOfWarriorsError('')
    const val = parseInt(raw, 10)
    if (!isNaN(val)) {
      setContextNumberOfWarriors(val)
    }
  }

  if (!session) {
    return null
  }

  function handleCreate() {
    setError('')
    setMinutesError('')
    setNumberOfWarriorsError('')

    // Per-field validation
    const parsedMinutes = parseInt(minutesPerWarriorStr, 10)
    const parsedWarriors = parseInt(numberOfWarriorsStr, 10)

    let hasFieldError = false
    if (isNaN(parsedMinutes) || parsedMinutes < 1) {
      setMinutesError('יש להזין זמן שמירה תקין (לפחות דקה אחת)')
      hasFieldError = true
    }
    if (isNaN(parsedWarriors) || parsedWarriors < 1) {
      setNumberOfWarriorsError('יש להזין לפחות חייל אחד לעמדה')
      hasFieldError = true
    } else {
      const totalWarriors = parsedWarriors * (session?.stations.length ?? 1)
      if (totalWarriors > availableCount) {
        setNumberOfWarriorsError(
          `סך הכל ${totalWarriors} חיילים נדרשים, אבל רק ${availableCount} זמינים`,
        )
        hasFieldError = true
      }
    }
    if (hasFieldError) return

    if (!session?.groupId) {
      setError('קבוצה לא נמצאה')
      return
    }

    setIsLoading(true)
    const schedule = generateShortListSchedule(
      session.groupId,
      session.stations,
      startTime,
      parsedMinutes,
      parsedWarriors,
      session.name,
    )

    if (!schedule) {
      setError('שגיאה בהוצאת הרשימה. בדוק שיש מספיק חיילים זמינים.')
      setIsLoading(false)
      return
    }

    // Save schedule to localStorage
    upsertSchedule(schedule)

    // Record statistics for all participants
    for (const st of schedule.stations) {
      for (const p of st.participants) {
        recordShift(p.name, {
          scheduleId: schedule.id,
          scheduleName: schedule.name,
          stationName: st.stationName,
          date: p.date,
          startTime: p.startTime,
          endTime: p.endTime,
          durationMinutes: p.durationMinutes,
        })
      }
    }

    // Navigate to result — do NOT clear session here, it must survive for back button
    navigate(`/schedule/${schedule.id}/result`)
  }

  const totalWarriors = (parseInt(numberOfWarriorsStr, 10) || 0) * session.stations.length
  const listMinutes =
    (parseInt(minutesPerWarriorStr, 10) || 0) * (parseInt(numberOfWarriorsStr, 10) || 0)
  const listEnd = addMinutesToTime(startTime, listMinutes).time

  return (
    <Screen>
      <StepHeader step={2} total={2} title="הגדרת רשימה קצרה" />

      <div className="flex flex-col gap-5">
        <div>
          <p className="mb-1.5 text-sm font-medium text-fg">שעת התחלה</p>
          <TimePicker label="שעת התחלה" value={startTime} onChange={handleSetStartTime} />
        </div>

        <Field
          label="זמן שמירה לחייל (דקות)"
          type="number"
          inputMode="numeric"
          value={minutesPerWarriorStr}
          onChange={(e) => handleSetMinutesPerWarrior(e.target.value)}
          onFocus={(e) => e.target.select()}
          error={minutesError}
          hint={listMinutes > 0 ? `הרשימה תסתיים ב-${listEnd}` : undefined}
        />

        <Field
          label="מספר חיילים לעמדה"
          type="number"
          inputMode="numeric"
          value={numberOfWarriorsStr}
          onChange={(e) => handleSetNumberOfWarriors(e.target.value)}
          onFocus={(e) => e.target.select()}
          error={numberOfWarriorsError}
          hint={
            session.stations.length
              ? `סך הכל: ${totalWarriors} חיילים מתוך ${availableCount} זמינים`
              : undefined
          }
        />
      </div>

      <BottomBar error={error}>
        <Button
          variant="secondary"
          size="lg"
          icon={ChevronRight}
          className="flex-1"
          onClick={() => navigate(`/short-list/step1/${session.groupId}`)}
        >
          חזרה
        </Button>
        <Button
          size="lg"
          icon={Check}
          loading={isLoading}
          className="flex-[2]"
          onClick={handleCreate}
        >
          צור רשימה
        </Button>
      </BottomBar>
    </Screen>
  )
}
