import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Shuffle } from 'lucide-react'
import { useSchedule } from '../hooks/useSchedules'
import { useGroup } from '../../groups/hooks/useGroups'
import { updateScheduleStations } from '../storage/schedules'
import { removeWarrior, swapCandidates, swapWarrior } from '../logic/swap'
import { useWizard } from '../WizardContext'
import { formatTime } from '../../../shared/logic/formatting'
import { flash } from '../../../shared/ui/motion'
import BottomBar from '../../../shared/ui/BottomBar'
import Button from '../../../shared/ui/Button'
import Modal from '../../../shared/ui/Modal'
import NotFound from '../../../shared/ui/NotFound'
import PageHeader from '../../../shared/ui/PageHeader'
import Screen from '../../../shared/ui/Screen'
import type { ScheduleStation } from '../../../shared/types'

type Slot = { si: number; pi: number }

export default function SwapScreen() {
  const { scheduleId } = useParams<{ scheduleId: string }>()
  const navigate = useNavigate()
  const schedule = useSchedule(scheduleId)
  const group = useGroup(schedule?.groupId)
  const { session, resetSession } = useWizard()
  // Whoever left the list here stays out of the draw, or the next swap could bring him back.
  const [out, setOut] = useState<ReadonlySet<string>>(new Set())
  const [noOne, setNoOne] = useState<Slot | null>(null)
  const [changed, setChanged] = useState<{ key: string; n: number } | null>(null)
  const refs = useRef(new Map<string, HTMLElement>())

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  useEffect(() => {
    const el = changed && refs.current.get(changed.key)
    if (el) flash(el)
  }, [changed])

  if (!schedule) {
    return <NotFound message="לוח שמירה לא נמצא." onHome={() => navigate('/')} />
  }

  const candidates = swapCandidates(schedule.stations, group?.members ?? [], schedule, out)
  const toResult = () => navigate(`/schedule/${schedule.id}/result`)

  function save(stations: ScheduleStation[], gone: string, key: string) {
    updateScheduleStations(schedule!.id, stations)
    setOut((prev) => new Set(prev).add(gone))
    setChanged((prev) => ({ key, n: (prev?.n ?? 0) + 1 }))
    // A session still holding this list would reopen it with the old names
    if (session?.createdScheduleId === schedule!.id) resetSession()
  }

  function handleSwap(si: number, pi: number) {
    if (candidates.length === 0) {
      setNoOne({ si, pi })
      return
    }
    const name = candidates[Math.floor(Math.random() * candidates.length)]
    const gone = schedule!.stations[si].participants[pi].name
    save(swapWarrior(schedule!.stations, si, pi, name), gone, `${si}:${pi}`)
  }

  function handleRemove({ si, pi }: Slot) {
    const gone = schedule!.stations[si].participants[pi].name
    save(removeWarrior(schedule!.stations, si, pi), gone, `${si}`)
    setNoOne(null)
  }

  const subtitle =
    candidates.length === 0
      ? 'אין לא משובצים בבסיס'
      : candidates.length === 1
        ? 'יש אחד לא משובץ שיכול להיכנס'
        : `יש ${candidates.length} לא משובצים שיכולים להיכנס`

  return (
    <Screen>
      <PageHeader title="החלפת לוחם" subtitle={subtitle} onBack={toResult} />

      <div className="flex flex-col gap-4">
        {schedule.stations.map((st, si) => (
          <section
            key={st.stationConfigId + si}
            ref={(el) => {
              if (el) refs.current.set(`${si}`, el)
            }}
            className="rounded-2xl border border-line bg-surface shadow-sm"
          >
            <h2 className="border-b border-line px-4 py-3 text-base font-semibold text-fg">
              {st.stationName}
            </h2>
            <ul>
              {st.participants.map((p, pi) => (
                <li
                  key={pi}
                  ref={(el) => {
                    if (el) refs.current.set(`${si}:${pi}`, el)
                  }}
                  className="flex items-center gap-3 border-b border-line px-4 py-2 last:border-b-0"
                >
                  <span dir="ltr" className="shrink-0 text-sm tabular-nums text-fg-muted">
                    {formatTime(p.startTime)}–{formatTime(p.endTime)}
                  </span>
                  <span className="min-w-0 flex-1 break-words font-medium text-fg">{p.name}</span>
                  <Button
                    variant="secondary"
                    icon={Shuffle}
                    aria-label={`החלף את ${p.name}`}
                    onClick={() => handleSwap(si, pi)}
                    className="shrink-0 !px-3"
                  >
                    החלף
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <BottomBar>
        <Button fullWidth size="lg" onClick={toResult}>
          סיום
        </Button>
      </BottomBar>

      {noOne && (
        <NoOneModal
          name={schedule.stations[noOne.si].participants[noOne.pi].name}
          station={schedule.stations[noOne.si].stationName}
          only={schedule.stations[noOne.si].participants.length === 1}
          last={noOne.pi === schedule.stations[noOne.si].participants.length - 1}
          onRemove={() => handleRemove(noOne)}
          onClose={() => setNoOne(null)}
        />
      )}
    </Screen>
  )
}

function NoOneModal(props: {
  name: string
  station: string
  only: boolean
  last: boolean
  onRemove: () => void
  onClose: () => void
}) {
  const { name, station, only, last, onRemove, onClose } = props
  const message = only
    ? `${name} לבד ב${station}, ובלי מישהו במקומו העמדה תישאר ריקה, אז אי אפשר להוריד אותו.`
    : last
      ? `להוריד את ${name} מהרשימה? המשמרת שלו, האחרונה ב${station}, תרד.`
      : `להוריד את ${name} מהרשימה? מי שאחריו ב${station} יעלה משמרת אחת, והמשמרת האחרונה תרד.`
  return (
    <Modal
      onClose={onClose}
      title="אין מי שיחליף"
      footer={
        only ? (
          <Button variant="secondary" onClick={onClose} className="flex-1">
            סגירה
          </Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} className="flex-1">
              ביטול
            </Button>
            <Button variant="danger" onClick={onRemove} className="flex-1">
              הורדה מהרשימה
            </Button>
          </>
        )
      }
    >
      <p className="mb-2 text-base text-fg-muted">אין בבסיס לא משובצים שיכולים להיכנס במקומו.</p>
      <p className="text-base text-fg">{message}</p>
    </Modal>
  )
}
