import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { DndContext, MeasuringStrategy } from '@dnd-kit/core'
import { useGroup } from '../../groups/hooks/useGroups'
import { useSchedules } from '../hooks/useSchedules'
import { useWizard } from '../WizardContext'
import { calcStationDurations } from '../logic/scheduling'
import { linkedRounds } from '../logic/continueRound'
import { toWizardStations } from '../logic/orderBoard'
import { buildReviewStations } from '../logic/review'
import { useOrderBoard } from '../hooks/useOrderBoard'
import { useShuffleMotion } from '../hooks/useShuffleMotion'
import type { WizardSession } from '../../../shared/types'
import { ChevronLeft, ChevronRight, Dices } from 'lucide-react'
import StepHeader from '../../../shared/ui/StepHeader'
import BottomBar from '../../../shared/ui/BottomBar'
import Button from '../../../shared/ui/Button'
import Screen from '../../../shared/ui/Screen'
import StationCard from '../components/StationCard'
import UnassignedSection from '../components/UnassignedSection'

export default function Step3_Order() {
  const navigate = useNavigate()
  const { session } = useWizard()

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  useEffect(() => {
    if (!session) navigate('/fallback')
  }, [session, navigate])
  if (!session) return null

  return <Step3OrderBoard session={session} />
}

// The board lives in its own component so its hooks never run after the guard's early return.
function Step3OrderBoard({ session }: { session: WizardSession }) {
  const navigate = useNavigate()
  const { updateStations } = useWizard()

  const group = useGroup(session.groupId)
  const allMembers = group?.members ?? []

  const schedules = useSchedules()
  const rounds = linkedRounds(
    schedules,
    session.mode === 'continue' ? session.parentScheduleId : undefined,
  )

  const {
    orderState,
    sensors,
    collisionDetection,
    onDragStart,
    onDragOver,
    onDragEnd,
    onDragCancel,
    shuffleStation,
    reLottery,
    removeFromStation,
    toggleAvailabilityInStation,
    toggleAvailabilityInUnassigned,
  } = useOrderBoard(session, allMembers, rounds)

  const { stations, unassigned } = orderState
  const { rememberPlaces, settle } = useShuffleMotion(orderState)

  function handleShuffle(si: number) {
    rememberPlaces(stations[si].participants.map((p) => p.id))
    shuffleStation(si)
  }

  function handleReLottery() {
    const drawn = [
      ...stations.flatMap((s) => s.participants),
      ...unassigned.filter((p) => p.waiting),
    ]
    rememberPlaces(drawn.map((p) => p.id))
    reLottery()
  }

  const orderedStations = toWizardStations(session.stations, stations)
  // The shifts Step 4 would open with for this order, so a row shows the hour it means
  const timed = buildReviewStations({ ...session, stations: orderedStations })

  // Both directions save the board, so Step 3 reopens with the order the user set.
  function leaveTo(path: string) {
    updateStations(orderedStations)
    navigate(path)
  }

  const stationDurations = calcStationDurations({
    startTime: session.timeConfig.startTime,
    endTime: session.timeConfig.endTime,
    fixedDurationMinutes: session.timeConfig.fixedDurationMinutes,
    roundingAlgorithm: session.timeConfig.roundingAlgorithm,
    unevenMode: session.timeConfig.unevenMode,
    stationParticipantCounts: stations.map((s) => s.participants.length),
  })

  return (
    <Screen className="touch-pan-y">
      <StepHeader
        step={3}
        total={4}
        title="סדר שומרים"
        subtitle="החזק את הנקודות וגרור כדי לשנות סדר או עמדה"
        action={
          <Button variant="secondary" icon={Dices} onClick={handleReLottery}>
            הגרלה מחדש
          </Button>
        }
      />

      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        onDragStart={() => {
          settle()
          onDragStart()
        }}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
      >
        <div className="flex flex-col gap-4">
          {stations.map((station, si) => (
            <StationCard
              key={station.stationConfigId}
              station={station}
              durationMinutes={
                timed[si]?.items[0]?.durationMinutes ?? stationDurations[si]?.roundedDurationMinutes
              }
              lastMinutes={timed[si]?.items[station.participants.length - 1]?.durationMinutes}
              startTimes={timed[si]?.items.map((item) => item.startTime) ?? []}
              onShuffle={() => handleShuffle(si)}
              onSendHome={(id) => toggleAvailabilityInStation(si, id)}
              onRemove={(id) => removeFromStation(si, id)}
            />
          ))}

          <UnassignedSection
            unassigned={unassigned}
            onToggleAvailability={toggleAvailabilityInUnassigned}
          />
        </div>
      </DndContext>

      <BottomBar>
        <Button
          variant="secondary"
          size="lg"
          icon={ChevronRight}
          className="flex-1"
          onClick={() => leaveTo('/schedule/new/step2')}
        >
          חזרה
        </Button>
        <Button
          size="lg"
          iconEnd={ChevronLeft}
          className="flex-[2]"
          onClick={() => leaveTo('/schedule/new/step4')}
        >
          הבא
        </Button>
      </BottomBar>
    </Screen>
  )
}
