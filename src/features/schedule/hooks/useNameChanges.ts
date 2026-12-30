import { useLayoutEffect, useRef } from 'react'
import type { Group } from '../../../shared/types'
import { nameChanges, type NameChanges } from '../logic/nameChanges'

/** Tells when people of the group are renamed or removed while it is open, as someone who shares it may do. */
export function useNameChanges(
  group: Group | undefined,
  onChange: (changes: NameChanges) => void,
): void {
  const before = useRef(group)
  useLayoutEffect(() => {
    const was = before.current
    before.current = group
    if (!was || !group || was === group || was.id !== group.id) return
    const changes = nameChanges(was.members, group.members)
    if (changes.size > 0) onChange(changes)
  })
}
