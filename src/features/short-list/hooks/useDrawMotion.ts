import { useLayoutEffect, useRef, type RefObject } from 'react'
import { play, prefersReducedMotion } from '../../../shared/ui/motion'

const DROP_MS = 260
const SPREAD_MS = 240

/**
 * Drops names into their rows one after another: all of them when `draw` changes, so a draw that
 * lands on the same names still shows, or only the rows added since. Opening the page plays nothing.
 */
export function useDrawMotion(list: RefObject<HTMLElement>, draw: number, count: number): void {
  const shown = useRef({ draw, count })

  useLayoutEffect(() => {
    const before = shown.current
    shown.current = { draw, count }
    const names = [...(list.current?.querySelectorAll('[data-drawn-name]') ?? [])]
    const fresh = before.draw === draw ? names.slice(before.count) : names
    const from = prefersReducedMotion()
      ? { opacity: 0 }
      : { opacity: 0, transform: 'translateY(-70%)' }
    fresh.forEach((name, i) =>
      play(name, [from, {}], {
        duration: DROP_MS,
        delay: (SPREAD_MS / fresh.length) * i,
        easing: 'ease-out',
        fill: 'backwards',
      }),
    )
  }, [list, draw, count])
}
