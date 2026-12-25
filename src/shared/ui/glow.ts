import { play, prefersReducedMotion } from './motion'

const GLOW_MS = 1500

/** A finish: white light runs round the edges of the screen while a soft wave falls over it, then both
 *  fade. It lies over the page, outside React, so it takes no taps and outlives a change of screen. */
export function playGlow() {
  const glow = document.createElement('div')
  glow.className = 'glow'
  glow.setAttribute('aria-hidden', 'true')
  glow.innerHTML = '<div class="glow-edge"><div></div></div><div class="glow-wave"></div>'
  document.body.append(glow)

  if (!prefersReducedMotion()) {
    const [light, wave] = glow.querySelectorAll('.glow-edge > div, .glow-wave')
    play(light, [{ transform: 'rotate(-60deg)' }, { transform: 'rotate(240deg)' }], {
      duration: GLOW_MS,
      easing: 'ease-out',
    })
    play(
      wave,
      [
        { transform: 'translateY(-100%)', opacity: 1 },
        { transform: 'translateY(100%)', opacity: 1 },
      ],
      { duration: GLOW_MS * 0.8, easing: 'cubic-bezier(0.3, 0.2, 0.4, 1)' },
    )
  }
  play(
    glow,
    [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }],
    { duration: GLOW_MS },
    () => glow.remove(),
  )
}
