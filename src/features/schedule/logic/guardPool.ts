import type { CommanderChoice, CommanderRank, Member } from '../../../shared/types'
import { commanderRank } from '../../groups/logic/roles'

/** The ranks that don't guard until Step 2's switches say otherwise. */
const DEFAULT_COMMANDERS_OUT: CommanderRank[] = ['platoon-commander']

const atBase = (members: ReadonlyArray<Member>) => members.filter((m) => m.availability === 'base')

const rankGuards = (rank: CommanderRank, { commandersOut }: CommanderChoice) =>
  !(commandersOut ?? DEFAULT_COMMANDERS_OUT).includes(rank)

/** Whether `member` guards when at base: a commander by their own choice, or else their rank's. */
export function guards(member: Member, choice: CommanderChoice): boolean {
  const rank = commanderRank(member)
  return rank === null || (choice.commanderGuards?.[member.id] ?? rankGuards(rank, choice))
}

/** Who the round deals out: everyone at base but the commanders left out of it. */
export function guardPool(members: ReadonlyArray<Member>, choice: CommanderChoice = {}): Member[] {
  return atBase(members).filter((m) => guards(m, choice))
}

export function commandersAtBase(members: ReadonlyArray<Member>, rank: CommanderRank): Member[] {
  return atBase(members).filter((m) => commanderRank(m) === rank)
}

/** Whether a rank's switch is on: also over a rank left out, once one of its commanders guards. */
export function isRankOn(
  members: ReadonlyArray<Member>,
  rank: CommanderRank,
  choice: CommanderChoice,
): boolean {
  return rankGuards(rank, choice) || commandersAtBase(members, rank).some((m) => guards(m, choice))
}

/** Turns a whole rank on or off, dropping what was chosen for each of its commanders. */
export function chooseRank(
  members: ReadonlyArray<Member>,
  rank: CommanderRank,
  on: boolean,
  choice: CommanderChoice,
): CommanderChoice {
  const others = (choice.commandersOut ?? DEFAULT_COMMANDERS_OUT).filter((r) => r !== rank)
  const ids = members.filter((m) => commanderRank(m) === rank).map((m) => m.id)
  return {
    commandersOut: on ? others : [...others, rank],
    commanderGuards: Object.fromEntries(
      Object.entries(choice.commanderGuards ?? {}).filter(([id]) => !ids.includes(id)),
    ),
  }
}

/** Turns one commander on or off; the rest of the rank, whoever is home included, stays as it was. */
export function chooseCommander(id: string, on: boolean, choice: CommanderChoice): CommanderChoice {
  return { ...choice, commanderGuards: { ...choice.commanderGuards, [id]: on } }
}
