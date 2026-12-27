import { useState } from 'react'
import type { RoundLimit, TimeInputMode } from '../../../shared/types'

/** Step 2's optional limit on the round. What was typed stays while the option is closed or switched. */
export default function useRoundLimit(saved: RoundLimit | undefined, timeMode: TimeInputMode) {
  const [open, setOpen] = useState(saved !== undefined)
  const [by, setBy] = useState<RoundLimit['by']>(saved?.by ?? 'hour')
  const [stopTime, setStopTime] = useState(saved?.stopTime ?? '')
  const [count, setCount] = useState(saved?.warriorCount ? String(saved.warriorCount) : '')

  const limit: RoundLimit | undefined = !open
    ? undefined
    : by === 'hour'
      ? { by, stopTime: (timeMode === 'fixed-duration' && stopTime) || undefined }
      : { by, warriorCount: Number(count) || undefined }

  return { limit, open, setOpen, by, setBy, stopTime, setStopTime, count, setCount }
}
