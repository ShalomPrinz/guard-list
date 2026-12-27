import type { Member } from '../../../shared/types'
import { isWarrior } from '../../groups/logic/roles'

export type Availability = Member['availability']
export type AvailabilityOverrides = Record<string, Availability>

/** A session override wins over the member's saved availability. */
export function effectiveAvailability(
  member: Member,
  overrides: AvailabilityOverrides,
): Availability {
  return overrides[member.id] ?? member.availability
}

/** Names preselected for a group: warriors whose saved availability is base. */
export function initialSelectedNames(members: Member[]): string[] {
  return members.filter((m) => isWarrior(m) && m.availability === 'base').map((m) => m.name)
}

/** Selected base warriors' names, in group member order. */
export function orderedSelectedWarriorNames(
  members: Member[],
  overrides: AvailabilityOverrides,
  selectedNames: Set<string>,
): string[] {
  return members
    .filter(
      (m) =>
        isWarrior(m) && effectiveAvailability(m, overrides) === 'base' && selectedNames.has(m.name),
    )
    .map((m) => m.name)
}

export function areAllSelected(baseWarriors: Member[], selectedNames: Set<string>): boolean {
  return baseWarriors.length > 0 && baseWarriors.every((m) => selectedNames.has(m.name))
}
