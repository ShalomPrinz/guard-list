import type { Member } from '../../../shared/types'

/** What became of each name that isn't in the group any more: its new name, or null when the person was removed. */
export type NameChanges = ReadonlyMap<string, string | null>

export function nameChanges(
  before: ReadonlyArray<Member>,
  after: ReadonlyArray<Member>,
): NameChanges {
  const now = new Map(after.map((m) => [m.id, m.name]))
  const names = new Set(now.values())
  return new Map(
    before.filter((m) => !names.has(m.name)).map((m) => [m.name, now.get(m.id) ?? null]),
  )
}

/** The same people under their new names, less whoever was removed. */
export function followNames<T extends { name: string }>(people: T[], changes: NameChanges): T[] {
  return people.flatMap((person) => {
    const name = changes.get(person.name)
    if (name === undefined) return person
    return name === null ? [] : { ...person, name }
  })
}
