import { afterEach, describe, expect, it, vi } from 'vitest'
import { playGlow } from './glow'

const glow = () => document.querySelector('.glow')

/** Stands in for the Web Animations API, which jsdom lacks; `finish` ends what is playing. */
function fakeAnimate() {
  const played: { el: Element; animation: { onfinish?: () => void } }[] = []
  Element.prototype.animate = function (this: Element) {
    const animation = {}
    played.push({ el: this, animation })
    return animation as Animation
  }
  return { played, finish: () => played.forEach((p) => p.animation.onfinish?.()) }
}

afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'animate')
  glow()?.remove()
})

describe('playGlow', () => {
  it('lies over the page while it plays, then removes itself', () => {
    const { played, finish } = fakeAnimate()
    playGlow()
    expect(glow()?.getAttribute('aria-hidden')).toBe('true')
    expect(played).toHaveLength(3)
    finish()
    expect(glow()).toBeNull()
  })

  it('only fades when the phone asks for less motion', () => {
    vi.mocked(window.matchMedia).mockReturnValueOnce({ matches: true } as MediaQueryList)
    const { played } = fakeAnimate()
    playGlow()
    expect(played.map((p) => p.el)).toEqual([glow()])
  })

  it('leaves nothing behind where there are no animations', () => {
    playGlow()
    expect(glow()).toBeNull()
  })
})
