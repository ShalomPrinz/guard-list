import type { CommanderRank, Member } from '../../../shared/types'
import { commanderRank } from '../../groups/logic/roles'

/** The ranks that don't guard until Step 2's switches say otherwise. */
export const DEFAULT_COMMANDERS_OUT: CommanderRank[] = ['platoon-commander']

const atBase = (members: ReadonlyArray<Member>) => members.filter((m) => m.availability === 'base')

/** Who the round deals out: everyone at base but the commander ranks left out of it. */
export function guardPool(
  members: ReadonlyArray<Member>,
  commandersOut: CommanderRank[] = DEFAULT_COMMANDERS_OUT,
): Member[] {
  return atBase(members).filter((m) => {
    const rank = commanderRank(m)
    return rank === null || !commandersOut.includes(rank)
  })
}

/** How many commanders of `rank` are at base. */
export function countAtBase(members: ReadonlyArray<Member>, rank: CommanderRank): number {
  return atBase(members).filter((m) => commanderRank(m) === rank).length
}
