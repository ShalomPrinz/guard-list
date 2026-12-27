import { useState, useRef } from 'react'
import {
  PointerSensor,
  TouchSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  closestCenter,
  pointerWithin,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
} from '@dnd-kit/core'
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import {
  addItem,
  applyTimingConfig,
  buildReviewStations,
  changeItemDuration,
  finalizeDrag,
  moveAcrossStations,
  renameItem,
  timingSessionUpdate,
  type ReviewStation,
  type TimingConfig,
} from '../logic/review'
import type { WizardSession } from '../../../shared/types'

export const reviewCollisionDetection: CollisionDetection = (args) => {
  const pointerHits = pointerWithin(args)
  if (pointerHits.length > 0) return pointerHits
  return closestCenter(args)
}

/** Step 4's editable stations: edits, timing changes and cross-station drag and drop. */
export function useReviewStations(
  session: WizardSession | null,
  updateSession: (patch: Partial<WizardSession>) => void,
  updateStations: (stations: WizardSession['stations']) => void,
  setError: (error: string) => void,
) {
  const [stations, setStations] = useState<ReviewStation[]>(() => {
    if (!session) return []
    return buildReviewStations(session)
  })

  const sensors = useSensors(
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 5 } }),
    useSensor(PointerSensor, { activationConstraint: { delay: 300, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  // Snapshot of stations at drag-start — used to restore on cancel or to detect cross-station moves in onDragEnd.
  const stationsSnapshotRef = useRef<ReviewStation[] | null>(null)

  function handleRename(itemId: string, newName: string) {
    setStations((prev) => renameItem(prev, itemId, newName))
  }

  function handleDurationChange(itemId: string, stationId: string, minutes: number) {
    setStations((prev) => changeItemDuration(prev, itemId, stationId, minutes))
  }

  function handleTimingConfigChange(stationId: string, config: TimingConfig) {
    setStations((prev) => applyTimingConfig(prev, stationId, config))
    if (session) {
      const { stationDurationModes, stationConstantDurations, stations } = timingSessionUpdate(
        session,
        stationId,
        config,
      )
      updateSession({ stationDurationModes, stationConstantDurations })
      updateStations(stations)
    }
  }

  function handleAdd(stationId: string, name: string) {
    if (!session) return
    setStations((prev) => addItem(prev, stationId, name, Date.now(), session.timeConfig))
  }

  function handleDragStart() {
    stationsSnapshotRef.current = stations
  }

  // Previews a cross-station move live; times are recalculated once, in onDragEnd.
  function handleDragOver({ active, over }: DragOverEvent) {
    if (!over || active.id === over.id) return
    setStations((prev) => moveAcrossStations(prev, String(active.id), String(over.id)))
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    const snap = stationsSnapshotRef.current
    stationsSnapshotRef.current = null

    if (!over) {
      if (snap) setStations(snap)
      return
    }

    if (!session) return

    const result = finalizeDrag(
      stations,
      snap,
      String(active.id),
      String(over.id),
      session.timeConfig,
    )
    if (result === null) return
    if (result === 'empty-source') {
      setError('לא ניתן להעביר — העמדה תישאר ריקה')
      if (snap) setStations(snap)
      return
    }
    setStations(result)
  }

  function handleDragCancel() {
    if (stationsSnapshotRef.current) setStations(stationsSnapshotRef.current)
    stationsSnapshotRef.current = null
  }

  return {
    stations,
    sensors,
    handleRename,
    handleDurationChange,
    handleTimingConfigChange,
    handleAdd,
    handleDragStart,
    handleDragOver,
    handleDragEnd,
    handleDragCancel,
  }
}
