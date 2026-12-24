import { useLayoutEffect, useRef, type RefObject } from 'react'
import { play, prefersReducedMotion } from '../ui/motion'

/** `delete` turns red, slides out and closes up; `swap` keeps its place for the row that replaces it;
 *  `fold` only closes up, as its item moves into that place. */
export type RowExit = 'delete' | 'swap' | 'fold'
/** `replace` rises into a swapped row's place; `open` makes room, in step with a `delete` or a `fold`. */
export type RowEnter = 'replace' | 'open-with-delete' | 'open-with-fold'

const HOLD_MS = 120 // red and still, so the eye finds the row before it moves
const SLIDE_MS = 220
const FOLD_MS = 180
const RISE_MS = 260
const GONE_MS = HOLD_MS + SLIDE_MS

interface RowMotion {
  exit?: RowExit
  /** Read once, when the row mounts. */
  enter?: RowEnter
  onExited?: () => void
}

/** Plays a list row's way out and in; the caller keeps a leaving row mounted until `onExited`. */
export function useRowMotion(
  ref: RefObject<HTMLElement>,
  { exit, enter, onExited }: RowMotion,
): void {
  const enterOnMount = useRef(enter)
  const onExitedRef = useRef(onExited)
  useLayoutEffect(() => {
    onExitedRef.current = onExited
  })

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !enterOnMount.current) return
    const animations = playEnter(el, enterOnMount.current)
    return () => animations.forEach((a) => a?.cancel())
  }, [ref])

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !exit) return
    // A second tap on a row that is on its way out must do nothing
    el.setAttribute('inert', '')
    const animation = playExit(el, exit, () => onExitedRef.current?.())
    return () => {
      animation?.cancel()
      el.removeAttribute('inert')
    }
  }, [ref, exit])
}

function playExit(el: HTMLElement, exit: RowExit, onEnd: () => void): Animation | null {
  const options = { fill: 'forwards' as const }
  if (prefersReducedMotion()) {
    const fade = [{ opacity: 1 }, { opacity: 0 }]
    return play(el, fade, { ...options, delay: HOLD_MS, duration: SLIDE_MS }, onEnd)
  }
  const open = { height: `${el.offsetHeight}px`, overflow: 'hidden' }
  const closed = { height: '0px', borderTopWidth: '0px', overflow: 'hidden' }
  if (exit === 'fold') {
    const timing = { ...options, delay: GONE_MS - FOLD_MS, duration: FOLD_MS }
    return play(el, [open, closed], { ...timing, easing: 'ease-in-out' }, onEnd)
  }
  const still = { transform: 'none', opacity: 1 }
  const out = { transform: 'translateX(-100%)', opacity: 0 }
  if (exit === 'swap') {
    const timing = { ...options, delay: HOLD_MS, duration: SLIDE_MS }
    return play(el, [still, out], { ...timing, easing: 'ease-in' }, onEnd)
  }
  const duration = SLIDE_MS + FOLD_MS
  const frames = [
    { ...still, ...open, easing: 'ease-in' },
    { ...out, ...open, offset: SLIDE_MS / duration, easing: 'ease-in-out' },
    { ...out, ...closed },
  ]
  return play(el, frames, { ...options, delay: HOLD_MS, duration }, onEnd)
}

function playEnter(el: HTMLElement, enter: RowEnter): (Animation | null)[] {
  const reduced = prefersReducedMotion()
  if (enter === 'replace') {
    const from = reduced ? { opacity: 0 } : { opacity: 0, transform: 'translateY(70%)' }
    const tint = { backgroundColor: 'rgb(var(--accent-soft))' }
    return [
      play(el, [from, {}], { duration: RISE_MS, easing: 'ease-out' }),
      play(el, [tint, tint, {}], { duration: RISE_MS * 3 }),
    ]
  }
  const delay = enter === 'open-with-delete' ? GONE_MS : GONE_MS - FOLD_MS
  const closed = { height: '0px', borderTopWidth: '0px', opacity: 0, overflow: 'hidden' }
  const open = { height: `${el.offsetHeight}px`, overflow: 'hidden' }
  return [
    play(el, reduced ? [{ opacity: 0 }, {}] : [closed, open], {
      delay,
      duration: FOLD_MS,
      easing: 'ease-in-out',
      fill: 'backwards',
    }),
  ]
}
