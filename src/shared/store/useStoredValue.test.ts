import { describe, it, expect, beforeEach, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { createLocalStorageMock } from '../testing/localStorageMock'
import { notifyStorageChange } from './store'
import { useStoredValue } from './useStoredValue'

beforeEach(() => {
  vi.stubGlobal('localStorage', createLocalStorageMock())
})

describe('useStoredValue', () => {
  it('returns the parsed value of the key', () => {
    localStorage.setItem('k', '1')
    const { result } = renderHook(() => useStoredValue('k', Number))
    expect(result.current).toBe(1)
  })

  it('updates after a write is notified', () => {
    localStorage.setItem('k', '1')
    const { result } = renderHook(() => useStoredValue('k', Number))
    act(() => {
      localStorage.setItem('k', '2')
      notifyStorageChange()
    })
    expect(result.current).toBe(2)
  })

  it('re-parses only when the raw value changes', () => {
    localStorage.setItem('k', '[1]')
    const parse = vi.fn((raw: string | null) => JSON.parse(raw ?? '[]') as number[])
    const { result } = renderHook(() => useStoredValue('k', parse))
    const first = result.current
    act(() => {
      localStorage.setItem('other', 'x')
      notifyStorageChange()
    })
    expect(result.current).toBe(first)
    expect(parse).toHaveBeenCalledTimes(1)
  })
})
