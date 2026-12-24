import { describe, it, expect } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useLeavingItems } from './useLeavingItems'

const items = (...ids: string[]) => ids.map((id) => ({ id }))

describe('useLeavingItems', () => {
  it('keeps deleted items in their places until each has left', () => {
    const { result, rerender } = renderHook((list) => useLeavingItems(list), {
      initialProps: items('a', 'b', 'c', 'd'),
    })
    const shown = () => result.current.shown.map((i) => i.id).join('')

    act(() => result.current.startLeaving('b'))
    rerender(items('a', 'c', 'd'))
    act(() => result.current.startLeaving('a'))
    rerender(items('c', 'd'))
    expect(shown()).toBe('abcd')
    expect(result.current.leavingCount).toBe(2)
    expect(result.current.isLeaving('b')).toBe(true)
    expect(result.current.isLeaving('c')).toBe(false)

    act(() => result.current.finishLeaving('b'))
    expect(shown()).toBe('acd')
    act(() => result.current.finishLeaving('a'))
    expect(shown()).toBe('cd')
  })

  it('never shows an item twice when it was not deleted after all', () => {
    const { result } = renderHook(() => useLeavingItems(items('a', 'b')))
    act(() => result.current.startLeaving('a'))
    act(() => result.current.startLeaving('missing'))
    expect(result.current.shown.map((i) => i.id)).toEqual(['a', 'b'])
    expect(result.current.leavingCount).toBe(1)
  })
})
