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
