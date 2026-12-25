import { useEffect } from 'react'

// More than an address bar takes when it slides in, less than any on-screen keyboard.
const MIN_KEYBOARD_HEIGHT = 120

interface ScrollSnapshot {
  path: string
  tops: [Element, number][]
}

function focusedField(): Element | null {
  const el = document.activeElement
  return el?.matches('input, textarea, select') ? el : null
}

function snapshotScroll(field: Element): ScrollSnapshot {
  const tops: ScrollSnapshot['tops'] = []
  for (let el = field.parentElement; el; el = el.parentElement) tops.push([el, el.scrollTop])
  return { path: window.location.pathname, tops }
}

function restoreScroll({ path, tops }: ScrollSnapshot): void {
  if (path !== window.location.pathname) return
  for (const [el, top] of tops) el.scrollTop = top
}

/** The keyboard makes a text box shorter, which would leave a cursor at its end below the edge. */
function keepEndInView(field: Element): void {
  if (!(field instanceof HTMLTextAreaElement)) return
  const { selectionStart, value } = field
  if (selectionStart === value.length) field.scrollTop = field.scrollHeight
}

/** Scrolls as little as needed; how close to the bars it stops is the scroll-padding in index.css. */
function reveal(field: Element, viewport: VisualViewport): void {
  field.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  const visibleBottom = viewport.offsetTop + viewport.height
  if (field.getBoundingClientRect().bottom <= visibleBottom) return keepEndInView(field)
  // This browser lays the keyboard over the page instead of shrinking it: make room for it ourselves.
  const covered = Math.round(window.innerHeight - visibleBottom)
  document.documentElement.style.setProperty('--keyboard', `${covered}px`)
  field.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  keepEndInView(field)
}

/**
 * Keeps the focused field in view while the on-screen keyboard is open, and puts the scroll back
 * when it closes unless the user scrolled meanwhile. Mounted once, for every field in the app.
 */
export function useFieldAboveKeyboard(): void {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return

    // Pinch zoom shrinks the visual viewport too, so heights are compared at scale 1.
    const currentHeight = () => viewport.height * viewport.scale
    let width = window.innerWidth
    let fullHeight = currentHeight()
    let isOpen = false
    let before: ScrollSnapshot | null = null

    function onResize() {
      const field = focusedField()
      const height = currentHeight()
      if (window.innerWidth !== width) {
        width = window.innerWidth
        fullHeight = height
        before = null
      } else if (!field && !isOpen) {
        fullHeight = height
      }
      fullHeight = Math.max(fullHeight, height)

      if (fullHeight - height > MIN_KEYBOARD_HEIGHT) {
        if (!isOpen && field) before ??= snapshotScroll(field)
        isOpen = true
        if (field) reveal(field, viewport!)
      } else if (isOpen) {
        isOpen = false
        document.documentElement.style.removeProperty('--keyboard')
        if (before) restoreScroll(before)
        before = null
      }
    }

    function onFocusIn() {
      const field = focusedField()
      if (!field) return
      if (!isOpen) {
        before = snapshotScroll(field)
        return
      }
      // After the browser has placed the caret, which it does from where the tap landed.
      requestAnimationFrame(() => {
        const current = focusedField()
        if (isOpen && current) reveal(current, viewport!)
      })
    }

    function onUserScroll() {
      before = null
    }

    viewport.addEventListener('resize', onResize)
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('touchmove', onUserScroll, { passive: true })
    document.addEventListener('wheel', onUserScroll, { passive: true })
    return () => {
      viewport.removeEventListener('resize', onResize)
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('touchmove', onUserScroll)
      document.removeEventListener('wheel', onUserScroll)
      document.documentElement.style.removeProperty('--keyboard')
    }
  }, [])
}
