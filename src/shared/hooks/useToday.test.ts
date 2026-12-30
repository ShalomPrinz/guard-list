import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useToday } from './useToday'

describe('useToday', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59))
  })
  afterEach(() => vi.useRealTimers())

  it('changes at midnight, every midnight', () => {
    const { result } = renderHook(() => useToday())
    expect(result.current).toBe('2026-12-31')
    act(() => vi.advanceTimersByTime(2 * 60 * 1000))
    expect(result.current).toBe('2027-01-01')
    act(() => vi.advanceTimersByTime(24 * 60 * 60 * 1000))
    expect(result.current).toBe('2027-01-02')
  })

  it('catches up when the app comes back after the timers slept', () => {
    const { result } = renderHook(() => useToday())
    vi.setSystemTime(new Date(2027, 0, 3, 8))
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    expect(result.current).toBe('2027-01-03')
  })
})
