import { useMemo } from 'react'
import { useStoredValue } from '../../../shared/store/useStoredValue'
import { GROUPS_KEY, parseGroups } from '../storage/groups'

export function useGroups() {
  return useStoredValue(GROUPS_KEY, parseGroups)
}

export function useGroup(id: string | undefined) {
  const groups = useGroups()
  return useMemo(() => groups.find((g) => g.id === id), [groups, id])
}
