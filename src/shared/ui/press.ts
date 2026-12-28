import { play } from './motion'

// Darkens in light mode and lightens in dark mode, on every button color.
const pressed = 'inset 0 0 0 100vmax rgb(var(--fg) / 0.15)'
const fade = { duration: 300, easing: 'ease-out' }

/**
 * Shows the press of a tapped button and lets it fade. When the tap also replaces the screen, a copy
 * of the button fades where it was. Call it in the click, while the button still has its place.
 */
export function showPress(button: HTMLElement): void {
  const { left, top, width, height } = button.getBoundingClientRect()
  requestAnimationFrame(() => {
    if (button.isConnected) {
      play(button, [{ boxShadow: pressed }, {}], fade)
      return
    }
    const copy = button.cloneNode(true) as HTMLElement
    copy.setAttribute('aria-hidden', 'true')
    copy.setAttribute('inert', '')
    Object.assign(copy.style, {
      position: 'fixed',
      zIndex: '41', // just above the bottom bar
      left: `${left}px`,
      top: `${top}px`,
      width: `${width}px`,
      height: `${height}px`,
      pointerEvents: 'none',
      boxShadow: pressed,
    })
    document.body.append(copy)
    play(copy, [{ opacity: 1 }, { opacity: 0 }], fade, () => copy.remove())
  })
}
