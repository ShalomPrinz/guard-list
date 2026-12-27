import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react'

const HOLD_MS = 500
const MOVE_TOLERANCE_PX = 10

/** Swallows what the browser still sends for a press that already did its job: a click, or the phone's own menu. */
function ignoreRestOfPress() {
  const swallow = (e: Event) => {
    e.preventDefault()
    e.stopPropagation()
  }
  const released = () => setTimeout(stop, HOLD_MS)
  const stop = () => {
    window.removeEventListener('click', swallow, true)
    window.removeEventListener('contextmenu', swallow, true)
    window.removeEventListener('pointerup', released, true)
    window.removeEventListener('pointercancel', released, true)
    window.removeEventListener('pointerdown', stop, true)
  }
  window.addEventListener('click', swallow, true)
  window.addEventListener('contextmenu', swallow, true)
  window.addEventListener('pointerup', released, true)
  window.addEventListener('pointercancel', released, true)
  window.addEventListener('pointerdown', stop, true)
}

/** A long press on a button, by touch, mouse or the keyboard's menu key; a short tap stays the button's own click. */
export function useLongPress(onLongPress: () => void, enabled: boolean) {
  const [pressing, setPressing] = useState(false)
  const press = useRef<{ x: number; y: number; timer: number } | null>(null)

  useEffect(() => () => window.clearTimeout(press.current?.timer), [])

  function cancel() {
    window.clearTimeout(press.current?.timer)
    press.current = null
    setPressing(false)
  }

  function complete() {
    cancel()
    ignoreRestOfPress()
    onLongPress()
  }

  if (!enabled) return { pressing: false, handlers: {} }

  const handlers = {
    onPointerDown(e: PointerEvent) {
      cancel()
      if (!e.isPrimary || e.button !== 0) return
      press.current = {
        x: e.clientX,
        y: e.clientY,
        timer: window.setTimeout(complete, HOLD_MS),
      }
      setPressing(true)
    },
    onPointerMove(e: PointerEvent) {
      if (!press.current) return
      const { x, y } = press.current
      if (Math.hypot(e.clientX - x, e.clientY - y) > MOVE_TOLERANCE_PX) cancel()
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    // A scroll that starts on the button ends the press this way.
    onPointerCancel: cancel,
    // The phone's own long press may come before the timer, and then no click follows it.
    onContextMenu(e: MouseEvent) {
      e.preventDefault()
      if (press.current) complete()
      else onLongPress()
    },
    onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'ContextMenu' && !(e.shiftKey && e.key === 'F10')) return
      e.preventDefault()
      onLongPress()
    },
  }
  return { pressing, handlers }
}
