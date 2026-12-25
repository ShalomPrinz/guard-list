import { useState } from 'react'
import { visiblyBusy } from '../../../shared/logic/busy'

/** A "try again" that says it is running, long enough to be seen even when it fails at once. */
export function useRetry(action: () => Promise<unknown>) {
  const [retrying, setRetrying] = useState(false)

  async function retry() {
    setRetrying(true)
    await visiblyBusy(action())
    setRetrying(false)
  }

  return { retrying, retry: () => void retry() }
}
