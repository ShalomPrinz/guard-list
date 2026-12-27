import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, ChevronRight } from 'lucide-react'
import { useGroup } from '../../groups/hooks/useGroups'
import { getScheduleById, upsertSchedule } from '../../schedule/storage/schedules'
import { addMinutesToTime } from '../../schedule/logic/scheduling'
import { groupAvailabilityError } from '../../schedule/logic/stationForms'
import { recordScheduleShifts } from '../../statistics/storage/statistics'
import { useShortListWizard } from '../ShortListWizardContext'
import { drawnNames, warriorCount } from '../logic/nameDraw'
import { generateShortListSchedule } from '../logic/shortListGeneration'
import TimePicker from '../../../shared/ui/TimePicker'
import PageHeader from '../../../shared/ui/PageHeader'
import BottomBar from '../../../shared/ui/BottomBar'
import Button from '../../../shared/ui/Button'
import Field from '../../../shared/ui/Field'
import Screen from '../../../shared/ui/Screen'

export default function ShortListStep2() {
  const navigate = useNavigate()
  const { session, setSession, setStartTime, setMinutesPerWarrior } = useShortListWizard()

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
  const [minutesStr, setMinutesStr] = useState(String(session?.minutesPerWarrior ?? 60))
  const [minutesError, setMinutesError] = useState('')
  const [error, setError] = useState('')

  if (!session) {
    return null
  }

  const startTime = `${String(session.startHour).padStart(2, '0')}:${String(session.startMinute).padStart(2, '0')}`
  const minutes = parseInt(minutesStr, 10) || 0

  // Editing the field clears its error, so its hint comes back for the new value
  function handleMinutes(raw: string) {
    setMinutesStr(raw)
    setMinutesError('')
    const val = parseInt(raw, 10)
    if (!isNaN(val)) setMinutesPerWarrior(val)
  }

  function handleCreate() {
    if (!session) return
    if (minutes < 1) {
      setMinutesError('יש להזין זמן שמירה תקין (לפחות דקה אחת)')
      return
    }
    const availabilityError = groupAvailabilityError(group)
    if (availabilityError) {
      setError(availabilityError)
      return
    }

    const schedule = generateShortListSchedule(
      session,
      session.createdScheduleId ? getScheduleById(session.createdScheduleId) : undefined,
    )
    upsertSchedule(schedule)
    recordScheduleShifts(schedule)
    // Creating again after Back replaces this list instead of saving a second one
    setSession({ ...session, createdScheduleId: schedule.id })

    // Navigate to result — do NOT clear session here, it must survive for back button
    navigate(`/schedule/${schedule.id}/result`)
  }

  const listEnd = addMinutesToTime(startTime, minutes * warriorCount(session)).time

  return (
    <Screen>
      <PageHeader title="זמני השמירה" subtitle={drawnNames(session).flat().join(', ')} />

      <div className="flex flex-col gap-5">
        <div>
          <p className="mb-1.5 text-sm font-medium text-fg">שעת התחלה</p>
          <TimePicker
            label="שעת התחלה"
            value={startTime}
            onChange={(time) => {
              const [hour, minute] = time.split(':')
              setStartTime(parseInt(hour, 10), parseInt(minute ?? '0', 10))
            }}
          />
        </div>

        <Field
          label="זמן שמירה לחייל (דקות)"
          type="number"
          inputMode="numeric"
          value={minutesStr}
          onChange={(e) => handleMinutes(e.target.value)}
          onFocus={(e) => e.target.select()}
          error={minutesError}
          hint={minutes > 0 ? `הרשימה תסתיים ב-${listEnd}` : undefined}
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
        <Button size="lg" icon={Check} className="flex-[2]" onClick={handleCreate}>
          צור רשימה
        </Button>
      </BottomBar>
    </Screen>
  )
}
