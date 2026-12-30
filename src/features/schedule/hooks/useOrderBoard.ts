import { useState } from 'react'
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
  initOrderState,
  moveToHoveredContainer,
  reLotteryStations,
  removeFromStation as removeFromStationState,
  reorderWithinContainer,
  sendStationParticipantHome,
  setUnassignedAvailability,
  shuffleStationParticipants,
  type OrderState,
} from '../logic/orderBoard'
import { followNames, type NameChanges } from '../logic/nameChanges'
import type { Member, Schedule, WizardSession } from '../../../shared/types'

// Pointer position first (better cross-container detection on mobile touch),
// fallback to closest center for same-container sort previews.
const dragCollisionDetection: CollisionDetection = (args) => {
  const pointerHits = pointerWithin(args)
  if (pointerHits.length > 0) return pointerHits
  return closestCenter(args)
}

// Step 3's order board: its state, drag-and-drop wiring and participant mutations.
export function useOrderBoard(
  session: WizardSession,
  allMembers: Member[],
  rounds: ReadonlyArray<Schedule>,
) {
  const [orderState, setOrderState] = useState<OrderState>(() =>
    initOrderState(session, allMembers, rounds),
  )
  // Snapshot saved on drag start — restored on cancel or release-over-nothing
  const [snapshot, setSnapshot] = useState<OrderState | null>(null)

  // 300ms hold to activate drag
  const sensors = useSensors(
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 5 } }),
    useSensor(PointerSensor, { activationConstraint: { delay: 300, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  function onDragStart() {
    setSnapshot(orderState)
  }

  function onDragOver({ active, over }: DragOverEvent) {
    if (!over || active.id === over.id) return

    const aId = String(active.id)
    const oId = String(over.id)

    setOrderState((prev) => moveToHoveredContainer(prev, aId, oId, allMembers))
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    setSnapshot(null)

    if (!over) {
      // Released over nothing — restore to pre-drag state
      if (snapshot) {
        setSnapshot(null)
        setOrderState(snapshot)
      }
      return
    }
    if (active.id === over.id) return

    const aId = String(active.id)
    const oId = String(over.id)

    setOrderState((prev) => reorderWithinContainer(prev, aId, oId))
  }

  // Fired on keyboard Escape
  function onDragCancel() {
    if (snapshot) setOrderState(snapshot)
    setSnapshot(null)
  }

  /** Someone who shares the group renamed or removed people of the board. */
  function followGroup(changes: NameChanges) {
    const follow = (state: OrderState): OrderState => ({
      stations: state.stations.map((st) => ({
        ...st,
        participants: followNames(st.participants, changes),
      })),
      unassigned: followNames(state.unassigned, changes),
    })
    setOrderState(follow)
    setSnapshot((prev) => prev && follow(prev))
  }

  function shuffleStation(si: number) {
    setOrderState((prev) => shuffleStationParticipants(prev, si))
  }

  function reLottery() {
    setOrderState((prev) => reLotteryStations(prev))
  }

  function removeFromStation(si: number, id: string) {
    setOrderState((prev) => removeFromStationState(prev, si, id, allMembers))
  }

  function toggleAvailabilityInStation(si: number, id: string) {
    setOrderState((prev) => sendStationParticipantHome(prev, si, id))
  }

  function toggleAvailabilityInUnassigned(id: string, newStatus: 'base' | 'home') {
    setOrderState((prev) => setUnassignedAvailability(prev, id, newStatus))
  }

  return {
    orderState,
    sensors,
    collisionDetection: dragCollisionDetection,
    onDragStart,
    onDragOver,
    onDragEnd,
    onDragCancel,
    followGroup,
    shuffleStation,
    reLottery,
    removeFromStation,
    toggleAvailabilityInStation,
    toggleAvailabilityInUnassigned,
  }
}
