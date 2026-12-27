import type { CommanderRank, Member } from '../../../shared/types'

/** Every commander rank, highest first, with its name on screen. */
export const COMMANDER_RANKS: { value: CommanderRank; label: string }[] = [
  { value: 'platoon-commander', label: 'מפקד מחלקה' },
  { value: 'sergeant', label: 'סמל' },
]

export function isCommander(member: Member): boolean {
  return (member.role ?? 'warrior') === 'commander'
}

export function isWarrior(member: Member): boolean {
  return !isCommander(member)
}

/** A commander's rank, or null for a warrior. Without one saved it is the rank that guards. */
export function commanderRank(member: Member): CommanderRank | null {
  return isCommander(member) ? (member.commanderRank ?? 'sergeant') : null
}

export function rankLabel(member: Member): string | undefined {
  return COMMANDER_RANKS.find((r) => r.value === commanderRank(member))?.label
}
