import { useState } from 'react'
import type { RoundLimit, TimeInputMode } from '../../../shared/types'

/** Step 2's optional limit on the round. What was typed stays while the option is closed or switched. */
export default function useRoundLimit(saved: RoundLimit | undefined, timeMode: TimeInputMode) {
  const [open, setOpen] = useState(saved !== undefined)
  const [chosenBy, setBy] = useState<RoundLimit['by']>(saved?.by ?? 'hour')
  const [stopTime, setStopTime] = useState(saved?.stopTime ?? '')
  const [count, setCount] = useState(saved?.warriorCount ? String(saved.warriorCount) : '')

  // With an end time the hour is already set, so only the number of warriors is left to choose
  const by = timeMode === 'end-time' ? 'count' : chosenBy
  const limit: RoundLimit | undefined = !open
    ? undefined
    : by === 'hour'
      ? { by, stopTime: stopTime || undefined }
      : { by, warriorCount: Number(count) || undefined }

  return { limit, open, setOpen, by, setBy, stopTime, setStopTime, count, setCount }
}
