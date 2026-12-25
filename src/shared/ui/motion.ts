/** Whether the phone asks for less motion: signs then fade in place instead of moving. */
export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Plays a Web Animation, then `onEnd`. Where there is none to play (an old browser, jsdom) it ends at once. */
export function play(
  el: Element,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions,
  onEnd?: () => void,
): Animation | null {
  if (typeof el.animate !== 'function') {
    onEnd?.()
    return null
  }
  const animation = el.animate(keyframes, options)
  if (onEnd) animation.onfinish = onEnd
  return animation
}

/** A short blue glow on something a tap acted on, when nothing else may look different. */
export function flash(el: Element): void {
  const color = 'rgb(var(--accent) / 0.18)'
  const glow = { backgroundColor: color, boxShadow: `0 0 0 6px ${color}` }
  play(el, [{ ...glow, easing: 'ease-in' }, {}], { duration: 700 })
}
