import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'react-toastify'
import { ArrowLeftRight, Redo2 } from 'lucide-react'
import { useListGone } from '../hooks/useListGone'
import { useSchedule } from '../hooks/useSchedules'
import { useSwaps } from '../hooks/useSwaps'
import { useGroup } from '../../groups/hooks/useGroups'
import { removeWarrior, swapCandidates, swapWarrior } from '../logic/swap'
import NoOneModal from '../components/NoOneModal'
import SwapChooser from '../components/SwapChooser'
import SwapRow from '../components/SwapRow'
import BottomBar from '../../../shared/ui/BottomBar'
import Button from '../../../shared/ui/Button'
import Modal from '../../../shared/ui/Modal'
import NotFound from '../../../shared/ui/NotFound'
import PageHeader from '../../../shared/ui/PageHeader'
import Screen from '../../../shared/ui/Screen'
import { cn } from '../../../shared/ui/cn'

type Slot = { si: number; pi: number }
/** A chosen swap's two sides, picked in either order; the second one completes it. */
type Pick = { slot?: Slot; name?: string }

export default function SwapScreen() {
  const { scheduleId } = useParams<{ scheduleId: string }>()
  const navigate = useNavigate()
  const schedule = useSchedule(scheduleId)
  const group = useGroup(schedule?.groupId)
  useListGone(schedule !== undefined)
  const [askedNoOne, setNoOne] = useState<Slot | 'choice' | null>(null)
  const [openPick, setPick] = useState<Pick | null>(null)
  const [changedElsewhere, setChangedElsewhere] = useState(0)
  const { out, canUndo, change, undo, placeRef } = useSwaps(schedule, () => {
    setNoOne(null)
    setPick(null)
    setChangedElsewhere((n) => n + 1)
  })

  useEffect(() => {
    if (changedElsewhere > 0) toast.info('הלוח השתנה בטלפון אחר')
  }, [changedElsewhere])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  if (!schedule) {
    return <NotFound message="לוח שמירה לא נמצא." onHome={() => navigate('/')} />
  }

  const { stations } = schedule
  const members = group?.members ?? []
  const available = swapCandidates(stations, members, schedule)
  const toResult = () => navigate(`/schedule/${schedule.id}/result`)
  // Until the reset above takes effect, they may still point at a row that is gone
  const isHere = ({ si, pi }: Slot) => stations[si]?.participants[pi] !== undefined
  const noOne = askedNoOne && askedNoOne !== 'choice' && !isHere(askedNoOne) ? null : askedNoOne
  const pick = openPick?.slot && !isHere(openPick.slot) ? null : openPick
  const nameAt = ({ si, pi }: Slot) => stations[si].participants[pi].name

  function swap(slot: Slot, name: string) {
    const { si, pi } = slot
    change(swapWarrior(stations, si, pi, name), nameAt(slot), `${si}:${pi}`)
  }

  function handleRandom(slot: Slot) {
    const drawn = swapCandidates(stations, members, schedule!, out)
    if (drawn.length === 0) setNoOne(slot)
    else swap(slot, drawn[Math.floor(Math.random() * drawn.length)])
  }

  function handleRemove(slot: Slot) {
    change(removeWarrior(stations, slot.si, slot.pi), nameAt(slot), `${slot.si}`)
    setNoOne(null)
  }

  function handlePick(next: Pick) {
    if (next.slot && next.name !== undefined) {
      swap(next.slot, next.name)
      setPick(null)
    } else {
      setPick(next)
    }
  }

  function handleUndo() {
    setPick(null)
    undo()
  }

  const subtitle =
    available.length === 0
      ? 'אין לא משובצים בבסיס'
      : available.length === 1
        ? 'יש אחד לא משובץ שיכול להיכנס'
        : `יש ${available.length} לא משובצים שיכולים להיכנס`

  return (
    <Screen>
      <PageHeader
        title="החלפת לוחם"
        subtitle={subtitle}
        onBack={toResult}
        sticky
        action={
          // Undo points back, which is right in RTL
          <Button
            variant="secondary"
            icon={Redo2}
            aria-label="בטל את השינוי האחרון"
            disabled={!canUndo}
            onClick={handleUndo}
            className="!px-3"
          >
            בטל
          </Button>
        }
      />

      <div className={cn('flex flex-col gap-4', pick && 'mb-6')}>
        {stations.map((st, si) => (
          <section
            key={st.stationConfigId + si}
            ref={placeRef(`${si}`)}
            className="scroll-mt-20 rounded-2xl border border-line bg-surface shadow-sm"
          >
            <h2 className="border-b border-line px-4 py-3 text-base font-semibold text-fg">
              {st.stationName}
            </h2>
            <ul>
              {st.participants.map((p, pi) => {
                const picked = pick?.slot?.si === si && pick.slot.pi === pi
                return (
                  <SwapRow
                    key={pi}
                    warrior={p}
                    rowRef={placeRef(`${si}:${pi}`)}
                    choosing={pick !== null}
                    picked={picked}
                    onPick={() => handlePick({ ...pick, slot: picked ? undefined : { si, pi } })}
                    onDraw={() => handleRandom({ si, pi })}
                  />
                )
              })}
            </ul>
          </section>
        ))}
      </div>

      {pick ? (
        <SwapChooser
          names={available}
          picked={pick.name ?? null}
          leaving={pick.slot ? nameAt(pick.slot) : null}
          onPick={(name) => handlePick({ ...pick, name: name === pick.name ? undefined : name })}
          onClose={() => setPick(null)}
        />
      ) : (
        <BottomBar>
          <Button variant="secondary" size="lg" onClick={toResult} className="flex-1">
            סיום
          </Button>
          <Button
            size="lg"
            icon={ArrowLeftRight}
            onClick={() => (available.length === 0 ? setNoOne('choice') : setPick({}))}
            className="flex-[2]"
          >
            בחירת חילוף
          </Button>
        </BottomBar>
      )}

      {noOne === 'choice' ? (
        <Modal
          onClose={() => setNoOne(null)}
          title="אין מי שיחליף"
          footer={
            <Button variant="secondary" onClick={() => setNoOne(null)} className="flex-1">
              סגירה
            </Button>
          }
        >
          <p className="text-base text-fg">כל מי שבבסיס ויכול לשמור כבר משובץ ברשימה.</p>
        </Modal>
      ) : (
        noOne && (
          <NoOneModal
            name={nameAt(noOne)}
            station={stations[noOne.si].stationName}
            only={stations[noOne.si].participants.length === 1}
            last={noOne.pi === stations[noOne.si].participants.length - 1}
            canChoose={available.length > 0}
            onRemove={() => handleRemove(noOne)}
            onClose={() => setNoOne(null)}
          />
        )
      )}
    </Screen>
  )
}
