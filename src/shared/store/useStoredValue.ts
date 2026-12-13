import { useMemo, useSyncExternalStore } from 'react'
import { subscribeStorage } from './store'

// Live value of one localStorage key: the raw string is the snapshot, so `parse` reruns only when it changes.
export function useStoredValue<T>(key: string, parse: (raw: string | null) => T): T {
  const raw = useSyncExternalStore(subscribeStorage, () => window.localStorage.getItem(key))
  return useMemo(() => parse(raw), [raw, parse])
}
