import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useFieldAboveKeyboard } from './useFieldAboveKeyboard'

const FULL = 800

class FakeViewport extends EventTarget {
  height = FULL
  offsetTop = 0
  scale = 1
}

let viewport: FakeViewport
let scroller: HTMLElement
let field: HTMLInputElement
let fieldBottom: number
const scrollIntoView = vi.fn(() => {
  scroller.scrollTop = 300
})

function resize(height: number, innerHeight = height) {
  viewport.height = height
  vi.stubGlobal('innerHeight', innerHeight)
  viewport.dispatchEvent(new Event('resize'))
}

const keyboardVar = () => document.documentElement.style.getPropertyValue('--keyboard')

beforeEach(() => {
  viewport = new FakeViewport()
  vi.stubGlobal('visualViewport', viewport)
  vi.stubGlobal('innerWidth', 400)
  vi.stubGlobal('innerHeight', FULL)
  document.body.innerHTML = '<div><input /></div><button></button>'
  scroller = document.querySelector('div')!
  field = document.querySelector('input')!
  fieldBottom = 200
  field.getBoundingClientRect = () => ({ bottom: fieldBottom }) as DOMRect
  field.scrollIntoView = scrollIntoView
  scrollIntoView.mockClear()
  window.history.replaceState(null, '', '/a')
})

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('useFieldAboveKeyboard', () => {
  it('reveals the focused field when the keyboard opens and restores the scroll when it closes', () => {
    const { unmount } = renderHook(() => useFieldAboveKeyboard())
    scroller.scrollTop = 40
    field.focus()
    expect(scrollIntoView).not.toHaveBeenCalled()
    resize(500)
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', behavior: 'instant' })
    expect(scroller.scrollTop).toBe(300)
    field.blur()
    resize(FULL)
    expect(scroller.scrollTop).toBe(40)
    unmount()
  })

  it('restores again when the keyboard reopens on a field that kept the focus', () => {
    const { unmount } = renderHook(() => useFieldAboveKeyboard())
    field.focus()
    resize(500)
    resize(FULL)
    scroller.scrollTop = 70
    resize(500)
    expect(scroller.scrollTop).toBe(300)
    resize(FULL)
    expect(scroller.scrollTop).toBe(70)
    unmount()
  })

  it.each(['touchmove', 'wheel'])(
    'leaves the scroll alone after the user moved it (%s)',
    (type) => {
      const { unmount } = renderHook(() => useFieldAboveKeyboard())
      field.focus()
      resize(500)
      document.dispatchEvent(new Event(type))
      scroller.scrollTop = 150
      resize(FULL)
      expect(scroller.scrollTop).toBe(150)
      unmount()
    },
  )

  it('leaves the scroll of the next screen alone', () => {
    const { unmount } = renderHook(() => useFieldAboveKeyboard())
    scroller.scrollTop = 40
    field.focus()
    resize(500)
    window.history.replaceState(null, '', '/b')
    scroller.scrollTop = 0
    resize(FULL)
    expect(scroller.scrollTop).toBe(0)
    unmount()
  })

  it('ignores an address bar, a pinch zoom and a resize with no field focused', () => {
    const { unmount } = renderHook(() => useFieldAboveKeyboard())
    resize(500)
    resize(FULL)
    field.focus()
    resize(FULL - 60)
    viewport.scale = 2
    resize(FULL / 2)
    expect(scrollIntoView).not.toHaveBeenCalled()
    unmount()
  })

  it('makes room only for a keyboard that covers the page', () => {
    const { unmount } = renderHook(() => useFieldAboveKeyboard())
    field.focus()
    resize(500)
    expect(keyboardVar()).toBe('')
    fieldBottom = 600
    resize(500, FULL)
    expect(keyboardVar()).toBe('300px')
    resize(FULL)
    expect(keyboardVar()).toBe('')
    unmount()
  })
})
