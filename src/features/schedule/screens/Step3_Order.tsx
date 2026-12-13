import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { DndContext, MeasuringStrategy } from '@dnd-kit/core'
import { getGroupById } from '../../groups/storage/groups'
import { getScheduleById } from '../storage/schedules'
import { useWizard } from '../WizardContext'
import { calcStationDurations } from '../logic/scheduling'
import { toWizardStations } from '../logic/orderBoard'
import { useOrderBoard } from '../hooks/useOrderBoard'
import type { WizardSession } from '../../../shared/types'
import StepIndicator from '../components/StepIndicator'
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

  const group = getGroupById(session.groupId)
  const allMembers = group?.members ?? []

  const previousSchedule =
    session.mode === 'continue' && session.parentScheduleId
      ? getScheduleById(session.parentScheduleId)
      : undefined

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
  } = useOrderBoard(session, allMembers, previousSchedule)

  function handleNext() {
    updateStations(toWizardStations(session.stations, orderState.stations))
    navigate('/schedule/new/step4')
  }

  const { stations, unassigned } = orderState

  const stationDurations = calcStationDurations({
    startTime: session.timeConfig.startTime,
    endTime: session.timeConfig.endTime,
    fixedDurationMinutes: session.timeConfig.fixedDurationMinutes,
    roundingAlgorithm: session.timeConfig.roundingAlgorithm,
    unevenMode: session.timeConfig.unevenMode,
    stationParticipantCounts: stations.map((s) => s.participants.length),
  })

  return (
    <div className="animate-fadein mx-auto max-w-lg touch-pan-y px-4 py-6">
      <StepIndicator current={3} total={4} />
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">סדר שומרים</h1>
        <button
          onClick={reLottery}
          className="rounded-xl bg-gray-200 px-3 py-1.5 text-xs font-medium text-gray-800 active:bg-gray-300 dark:bg-gray-700 dark:text-gray-200 dark:active:bg-gray-600"
        >
          הגרלה מחדש
        </button>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
      >
        <div className="flex flex-col gap-4">
          {stations.map((station, si) => (
            <StationCard
              key={station.stationConfigId}
              station={station}
              durationMinutes={stationDurations[si]?.roundedDurationMinutes}
              onShuffle={() => shuffleStation(si)}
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

      <div className="mt-6 flex gap-3">
        <button
          onClick={() => navigate('/schedule/new/step2')}
          className="flex-1 rounded-2xl border border-gray-300 py-3 text-sm font-medium text-gray-700 active:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:active:bg-gray-800"
        >
          ← חזרה
        </button>
        <button
          onClick={handleNext}
          className="flex-1 rounded-2xl bg-blue-600 py-3 text-sm font-semibold text-white active:bg-blue-700"
        >
          הבא →
        </button>
      </div>
    </div>
  )
}
