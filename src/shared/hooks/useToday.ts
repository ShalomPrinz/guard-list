import { useSyncExternalStore } from 'react'
import { localToday } from '../logic/formatting'

/** Tells when the day may have changed: just after midnight, and on coming back to the app, as a sleeping phone stops timers. */
function subscribe(onChange: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>
  function armForMidnight() {
    clearTimeout(timer)
    const now = new Date()
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
    timer = setTimeout(check, midnight.getTime() - now.getTime() + 1000)
  }
  function check() {
    onChange()
    armForMidnight()
  }
  armForMidnight()
  document.addEventListener('visibilitychange', check)
  return () => {
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', check)
  }
}

/** Today as "YYYY-MM-DD", kept right while the app stays open. */
export function useToday(): string {
  return useSyncExternalStore(subscribe, localToday)
}
