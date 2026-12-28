import { guardPool } from './guardPool'
import type { CommanderChoice, Member, ScheduleStation } from '../../../shared/types'

type Stations = ReadonlyArray<{ participants: ReadonlyArray<{ name: string }> }>

/** Who could take a warrior's place: the round's pool at base, in no station and not `excluded`. */
export function swapCandidates(
  stations: Stations,
  members: ReadonlyArray<Member>,
  choice: CommanderChoice,
  excluded: ReadonlySet<string> = new Set(),
): string[] {
  const assigned = new Set(stations.flatMap((st) => st.participants.map((p) => p.name)))
  return guardPool(members, choice)
    .map((m) => m.name)
    .filter((name) => !assigned.has(name) && !excluded.has(name))
}

/** Puts `name` in one warrior's place, hours and all. */
export function swapWarrior(
  stations: ReadonlyArray<ScheduleStation>,
  si: number,
  pi: number,
  name: string,
): ScheduleStation[] {
  return stations.map((st, i) =>
    i !== si
      ? st
      : { ...st, participants: st.participants.map((p, j) => (j === pi ? { ...p, name } : p)) },
  )
}

/** Takes a warrior out: everyone after him at that station moves one slot earlier, and the last slot goes. */
export function removeWarrior(
  stations: ReadonlyArray<ScheduleStation>,
  si: number,
  pi: number,
): ScheduleStation[] {
  return stations.map((st, i) => {
    if (i !== si) return st
    const names = st.participants.map((p) => p.name).filter((_, j) => j !== pi)
    return { ...st, participants: names.map((name, j) => ({ ...st.participants[j], name })) }
  })
}
