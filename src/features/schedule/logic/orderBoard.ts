import { arrayMove } from '@dnd-kit/sortable'
import { shuffleArray } from './generateSchedule'
import { buildContinueRoundQueue, buildContinueRoundStations } from './continueRound'
import { guardPool } from './guardPool'
import { planGuards } from './roundLimit'
import type { Member, Schedule, WizardSession, WizardStation } from '../../../shared/types'

export interface ParticipantItem {
  id: string
  name: string
  availability: 'base' | 'home'
  /** Left out by the round's limit alone, so a new draw may pick them. */
  waiting?: true
}

export interface StationState {
  stationConfigId: string
  stationName: string
  participants: ParticipantItem[]
}

export interface OrderState {
  stations: StationState[]
  unassigned: ParticipantItem[]
}

export type ContainerRef = { inUnassigned: true } | { stationIdx: number }

export function initOrderState(
  session: WizardSession,
  allMembers: Member[],
  rounds: ReadonlyArray<Schedule> = [], // the rounds this one continues, newest first
): OrderState {
  const pool = guardPool(allMembers, session.timeConfig)

  const { counts, limited } = planGuards(session.stations, session.timeConfig, pool.length)

  let stations: StationState[]
  let assignedNames: Set<string>

  if (session.stations.some((ws) => ws.participants.length > 0)) {
    // Restoring from session (Back navigation)
    assignedNames = new Set(session.stations.flatMap((ws) => ws.participants.map((p) => p.name)))
    stations = session.stations.map((ws) => ({
      stationConfigId: ws.config.id,
      stationName: ws.config.name,
      participants: ws.participants.map((p) => ({
        ...p,
        id: crypto.randomUUID(),
        availability: 'base' as const,
      })),
    }))
  } else if (session.mode === 'continue' && rounds.length > 0) {
    // Continue round: smart ordering algorithm
    const queue = buildContinueRoundQueue(rounds, pool)
    const wizardStations = buildContinueRoundStations(queue, session.stations, rounds, counts)
    assignedNames = new Set(wizardStations.flatMap((ws) => ws.participants.map((p) => p.name)))
    stations = wizardStations.map((ws) => ({
      stationConfigId: ws.config.id,
      stationName: ws.config.name,
      participants: ws.participants.map((p) => ({
        ...p,
        id: crypto.randomUUID(),
        availability: 'base' as const,
      })),
    }))
  } else {
    // First visit: distribute the pool across stations
    const shuffled = shuffleArray(pool.map((m) => m.name))
    assignedNames = new Set<string>()

    stations = session.stations.map((ws, si) => {
      const offset = counts.slice(0, si).reduce((a, b) => a + b, 0)
      const mine = shuffled.slice(offset, offset + counts[si])
      mine.forEach((n) => assignedNames.add(n))
      return {
        stationConfigId: ws.config.id,
        stationName: ws.config.name,
        participants: mine.map((name) => ({
          id: crypto.randomUUID(),
          name,
          availability: 'base' as const,
        })),
      }
    })
  }

  const unassigned = allMembers
    .filter((m) => !assignedNames.has(m.name))
    .map((m): ParticipantItem => ({
      id: crypto.randomUUID(),
      name: m.name,
      availability: m.availability,
      // A continued round's order is by who guarded last, which a draw must not override
      ...(limited && rounds.length === 0 && pool.includes(m) ? { waiting: true } : {}),
    }))

  return { stations, unassigned }
}

/** How many at base a saved list left out: those Step 3 would show waiting under "לא משובצים". */
export function countUnassigned(
  stations: ReadonlyArray<{ participants: ReadonlyArray<{ name: string }> }>,
  members: Member[],
): number {
  const assigned = new Set(stations.flatMap((st) => st.participants.map((p) => p.name)))
  return members.filter((m) => m.availability === 'base' && !assigned.has(m.name)).length
}

// Locate which container an item id belongs to, or null if not found.
export function findContainer(prev: OrderState, itemId: string): ContainerRef | null {
  if (prev.unassigned.some((p) => p.id === itemId)) return { inUnassigned: true }
  const idx = prev.stations.findIndex((s) => s.participants.some((p) => p.id === itemId))
  if (idx !== -1) return { stationIdx: idx }
  return null
}

// over.id can be a participant id, a station zone id (droppable-<configId>) or 'droppable-unassigned'.
export function findTargetContainer(prev: OrderState, overId: string): ContainerRef | null {
  if (overId === 'droppable-unassigned' || prev.unassigned.some((p) => p.id === overId))
    return { inUnassigned: true }
  const byItem = prev.stations.findIndex((s) => s.participants.some((p) => p.id === overId))
  if (byItem !== -1) return { stationIdx: byItem }
  const byZone = prev.stations.findIndex((s) => `droppable-${s.stationConfigId}` === overId)
  if (byZone !== -1) return { stationIdx: byZone }
  return null
}

// Drag-over: crossing into another container moves the item there at the hovered position,
// so the target's items shift apart to preview the insertion. Same container returns prev.
export function moveToHoveredContainer(
  prev: OrderState,
  aId: string,
  oId: string,
  allMembers: Member[],
): OrderState {
  const src = findContainer(prev, aId)
  const dst = findTargetContainer(prev, oId)
  if (!src || !dst) return prev

  // Same container — SortableContext CSS transforms handle the preview; finalize on drag end
  const srcInUnassigned = 'inUnassigned' in src
  const dstInUnassigned = 'inUnassigned' in dst
  if (
    srcInUnassigned === dstInUnassigned &&
    (srcInUnassigned ||
      (src as { stationIdx: number }).stationIdx === (dst as { stationIdx: number }).stationIdx)
  ) {
    return prev
  }

  const activeItem = srcInUnassigned
    ? prev.unassigned.find((p) => p.id === aId)
    : prev.stations['stationIdx' in src ? src.stationIdx : 0].participants.find((p) => p.id === aId)
  if (!activeItem) return prev

  // Remove from source container
  let newUnassigned = srcInUnassigned
    ? prev.unassigned.filter((p) => p.id !== aId)
    : prev.unassigned
  let newStations = srcInUnassigned
    ? prev.stations
    : prev.stations.map((s, i) =>
        i === (src as { stationIdx: number }).stationIdx
          ? { ...s, participants: s.participants.filter((p) => p.id !== aId) }
          : s,
      )

  // Insert into target container at the hovered position
  if (dstInUnassigned) {
    const dstPos = newUnassigned.findIndex((p) => p.id === oId)
    const originalMember = allMembers.find((m) => m.name === activeItem.name)
    const movedItem: ParticipantItem = {
      ...activeItem,
      availability: originalMember?.availability ?? 'base',
    }
    newUnassigned = [...newUnassigned]
    if (dstPos >= 0) newUnassigned.splice(dstPos, 0, movedItem)
    else newUnassigned.push(movedItem)
  } else {
    const toIdx = (dst as { stationIdx: number }).stationIdx
    const targetParts = [...newStations[toIdx].participants]
    const dstPos = targetParts.findIndex((p) => p.id === oId)
    const movedItem: ParticipantItem = {
      id: activeItem.id,
      name: activeItem.name,
      availability: 'base',
    }
    if (dstPos >= 0) targetParts.splice(dstPos, 0, movedItem)
    else targetParts.push(movedItem)
    newStations = newStations.map((s, i) => (i === toIdx ? { ...s, participants: targetParts } : s))
  }

  return { stations: newStations, unassigned: newUnassigned }
}

// Drag-end: finalize a same-container sort; cross-container moves were already applied on drag over.
export function reorderWithinContainer(prev: OrderState, aId: string, oId: string): OrderState {
  const src = findContainer(prev, aId)
  const dst = findTargetContainer(prev, oId)
  if (!src || !dst) return prev

  const srcInUnassigned = 'inUnassigned' in src
  const dstInUnassigned = 'inUnassigned' in dst
  const sameContainer =
    srcInUnassigned === dstInUnassigned &&
    (srcInUnassigned ||
      (src as { stationIdx: number }).stationIdx === (dst as { stationIdx: number }).stationIdx)

  if (!sameContainer) return prev

  if (srcInUnassigned) {
    const fromPos = prev.unassigned.findIndex((p) => p.id === aId)
    const toPos = prev.unassigned.findIndex((p) => p.id === oId)
    if (fromPos < 0 || toPos < 0 || fromPos === toPos) return prev
    return { ...prev, unassigned: arrayMove(prev.unassigned, fromPos, toPos) }
  } else {
    const stIdx = (src as { stationIdx: number }).stationIdx
    const fromPos = prev.stations[stIdx].participants.findIndex((p) => p.id === aId)
    const toPos = prev.stations[stIdx].participants.findIndex((p) => p.id === oId)
    if (fromPos < 0 || toPos < 0 || fromPos === toPos) return prev
    return {
      ...prev,
      stations: prev.stations.map((s, i) =>
        i === stIdx ? { ...s, participants: arrayMove(s.participants, fromPos, toPos) } : s,
      ),
    }
  }
}

export function shuffleStationParticipants(prev: OrderState, si: number): OrderState {
  const s = prev.stations[si]
  return {
    ...prev,
    stations: prev.stations.map((st, i) =>
      i === si ? { ...st, participants: shuffleArray(s.participants) } : st,
    ),
  }
}

const isWaiting = (p: ParticipantItem) => p.waiting === true && p.availability === 'base'

// Reshuffles the assigned participants and those the limit left out, keeping each station's count.
export function reLotteryStations(prev: OrderState): OrderState {
  const waiting = prev.unassigned.filter(isWaiting)
  const pool = shuffleArray([
    ...prev.stations.flatMap((s) => s.participants),
    ...waiting.map(({ id, name, availability }) => ({ id, name, availability })),
  ])
  let poolIdx = 0
  const newStations = prev.stations.map((s) => ({
    ...s,
    participants: s.participants.map(() => pool[poolIdx++]),
  }))
  if (waiting.length === 0) return { ...prev, stations: newStations }
  return {
    stations: newStations,
    unassigned: prev.unassigned.map((p) =>
      isWaiting(p) ? { ...pool[poolIdx++], waiting: true } : p,
    ),
  }
}

// Moves a station participant to unassigned with the group member's own availability.
export function removeFromStation(
  prev: OrderState,
  si: number,
  id: string,
  allMembers: Member[],
): OrderState {
  const station = prev.stations[si]
  const removed = station.participants.find((p) => p.id === id)
  if (!removed) return prev
  const originalMember = allMembers.find((m) => m.name === removed.name)
  const availability = originalMember?.availability ?? 'base'
  return {
    stations: prev.stations.map((s, i) =>
      i === si ? { ...s, participants: s.participants.filter((p) => p.id !== id) } : s,
    ),
    unassigned: [...prev.unassigned, { ...removed, availability }],
  }
}

// Base → Home on a station participant: move it to unassigned as 'home'.
export function sendStationParticipantHome(prev: OrderState, si: number, id: string): OrderState {
  const station = prev.stations[si]
  const item = station.participants.find((p) => p.id === id)
  if (!item) return prev
  return {
    stations: prev.stations.map((s, i) =>
      i === si ? { ...s, participants: s.participants.filter((p) => p.id !== id) } : s,
    ),
    unassigned: [...prev.unassigned, { ...item, availability: 'home' }],
  }
}

// Availability of an unassigned participant is session-only; the group is not touched.
export function setUnassignedAvailability(
  prev: OrderState,
  id: string,
  newStatus: 'base' | 'home',
): OrderState {
  return {
    ...prev,
    unassigned: prev.unassigned.map((p) => (p.id === id ? { ...p, availability: newStatus } : p)),
  }
}

export function toWizardStations(
  wizardStations: WizardStation[],
  orderStations: StationState[],
): WizardStation[] {
  return wizardStations.map((ws, si) => {
    const s = orderStations[si]
    return {
      ...ws,
      participants: s.participants.map(({ name }) => ({ name })),
    }
  })
}
