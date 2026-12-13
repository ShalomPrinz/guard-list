import { describe, it, expect, beforeEach, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { createLocalStorageMock } from '../../../shared/testing/localStorageMock'
import { upsertGroup } from '../storage/groups'
import { useGroup, useGroups } from './useGroups'
import type { Group } from '../../../shared/types'

const group = (id: string, name: string): Group => ({ id, name, members: [], createdAt: '' })

beforeEach(() => {
  vi.stubGlobal('localStorage', createLocalStorageMock())
})

describe('useGroups', () => {
  // Regression: screens read groups once on mount and stayed stale after the startup sync wrote more
  it('shows a group written after mount', () => {
    const { result } = renderHook(() => useGroups())
    expect(result.current).toEqual([])
    act(() => upsertGroup(group('g1', 'A')))
    expect(result.current.map((g) => g.id)).toEqual(['g1'])
  })

  it('useGroup follows edits to one group', () => {
    upsertGroup(group('g1', 'A'))
    const { result } = renderHook(() => useGroup('g1'))
    act(() => upsertGroup(group('g1', 'B')))
    expect(result.current?.name).toBe('B')
  })
})
