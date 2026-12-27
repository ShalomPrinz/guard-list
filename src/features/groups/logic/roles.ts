import type { Member } from '../../../shared/types'

export function isCommander(member: Member): boolean {
  return (member.role ?? 'warrior') === 'commander'
}

export function isWarrior(member: Member): boolean {
  return !isCommander(member)
}
