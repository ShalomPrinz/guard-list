import { useLayoutEffect, useRef } from 'react'
import { play, prefersReducedMotion } from '../../../shared/ui/motion'

const MOVE_MS = 450
const SWAY_PX = 10
const STEPS = 12

const rowOf = (id: string) =>
  [...document.querySelectorAll<HTMLElement>('[data-participant-id]')].find(
    (row) => row.dataset.participantId === id,
  )

/** A smooth way from (dx, dy) to the row's own place, bowing sideways by `sway` halfway. */
function moveFrames(dx: number, dy: number, sway: number): Keyframe[] {
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const angle = (Math.PI * i) / STEPS
    const left = (1 + Math.cos(angle)) / 2
    return { transform: `translate(${dx * left + sway * Math.sin(angle)}px, ${dy * left}px)` }
  })
}

/** Moves shuffled rows from their old place to the new one. Every row sways on the way, so a shuffle
 *  that lands on the same order still shows. `board` is any value that is new after each shuffle. */
export function useShuffleMotion(board: unknown) {
  const before = useRef<{ id: string; rect: DOMRect }[]>([])
  const running = useRef<(Animation | null)[]>([])

  /** Ends the motion at once: a drag needs the rows' own places. */
  function settle() {
    running.current.forEach((a) => a?.cancel())
    running.current = []
  }

  /** Call right before the shuffle, with the rows it may move. */
  function rememberPlaces(ids: string[]) {
    before.current = ids.flatMap((id) => {
      const row = rowOf(id)
      return row ? [{ id, rect: row.getBoundingClientRect() }] : []
    })
  }

  useLayoutEffect(() => {
    if (before.current.length === 0) return
    const places = before.current
    before.current = []
    settle()
    running.current = places.map(({ id, rect }, i) => {
      const row = rowOf(id)
      if (!row) return null
      if (prefersReducedMotion()) return play(row, [{ opacity: 0.2 }, {}], { duration: MOVE_MS })
      const now = row.getBoundingClientRect()
      const sway = i % 2 ? SWAY_PX : -SWAY_PX
      return play(row, moveFrames(rect.left - now.left, rect.top - now.top, sway), {
        duration: MOVE_MS,
      })
    })
  }, [board])

  return { rememberPlaces, settle }
}
