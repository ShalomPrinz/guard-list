import { useLayoutEffect, useRef } from 'react'

/**
 * Calls `onGone` when what a screen or a dialog shows disappears under it, as someone who shares the group
 * may delete it meanwhile; not when it was missing from the start. Runs before the empty screen is painted.
 */
export function useWhenGone(isHere: boolean, onGone: () => void): void {
  const wasHere = useRef(isHere)
  useLayoutEffect(() => {
    const isGone = wasHere.current && !isHere
    wasHere.current = isHere
    if (isGone) onGone()
  })
}
