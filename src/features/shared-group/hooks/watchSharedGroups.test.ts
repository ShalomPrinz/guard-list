import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../storage/shareSync', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  syncShare: vi.fn(),
  finishLeaving: vi.fn(),
  requestFullReads: vi.fn(),
}))

import type { GroupShare } from '../../../shared/types'
import { notifyStorageChange } from '../../../shared/store/store'
import { updateGroup, upsertGroup } from '../../groups/storage/groups'
import { getShare, putShare } from '../storage/shares'
import { finishLeaving, requestFullReads, syncShare } from '../storage/shareSync'
import { useSharedGroupSync } from './useSharedGroup'
import { watchSharedGroups } from './watchSharedGroups'

const sync = vi.mocked(syncShare)
const finish = vi.mocked(finishLeaving)
const SECOND = 1000
const MINUTE = 60 * SECOND

const share = (more: Partial<GroupShare> = {}): GroupShare => ({
  shareId: 's'.repeat(43),
  joined: false,
  rev: 1,
  people: ['dana', 'avi'],
  pending: {},
  places: {},
  uncounted: [],
  ...more,
})
const put = (id: string, s: GroupShare | null) => putShare(id, s, localStorage)
const rename = (name: string) => updateGroup('g1', (g) => ({ ...g, name }))
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)

function show(state: 'visible' | 'hidden') {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
  document.dispatchEvent(new Event('visibilitychange'))
}

let stop: () => void

beforeEach(() => {
  vi.useFakeTimers()
  sync.mockReset().mockResolvedValue('synced')
  finish.mockReset().mockResolvedValue(true)
  vi.mocked(requestFullReads).mockClear()
  upsertGroup({ id: 'g1', name: 'א', members: [], createdAt: '' })
})
afterEach(() => {
  stop?.()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('watchSharedGroups', () => {
  beforeEach(async () => {
    put('g1', share())
    stop = watchSharedGroups()
    await wait(0)
    expect(sync).toHaveBeenCalledTimes(1)
    sync.mockClear()
  })

  it('asks every 5 seconds, and every 15 after two quiet minutes until a touch', async () => {
    await wait(MINUTE)
    expect(sync).toHaveBeenCalledTimes(12)
    await wait(MINUTE + 5 * SECOND)
    sync.mockClear()
    await wait(MINUTE)
    expect(sync).toHaveBeenCalledTimes(4)
    sync.mockClear()
    document.dispatchEvent(new Event('pointerdown'))
    await wait(0)
    expect(sync).toHaveBeenCalledTimes(1)
    await wait(10 * SECOND)
    expect(sync).toHaveBeenCalledTimes(3)
  })

  it('stays quick while news come in', async () => {
    sync.mockImplementation(async () => {
      const current = getShare('g1')!
      put('g1', { ...current, rev: current.rev + 1 })
      return 'synced'
    })
    await wait(5 * MINUTE)
    sync.mockClear()
    await wait(MINUTE)
    expect(sync).toHaveBeenCalledTimes(12)
  })

  it('sends once, 0.8 seconds after the last of several changes', async () => {
    for (const name of ['אב', 'אבג', 'אבגד']) {
      rename(name)
      await wait(500)
    }
    expect(sync).not.toHaveBeenCalled()
    await wait(300)
    expect(sync).toHaveBeenCalledTimes(1)
  })

  it('asks less often while the server does not answer, and at once when the network is back', async () => {
    sync.mockResolvedValue('unreachable')
    await wait(5 * SECOND)
    sync.mockClear()
    await wait(14 * SECOND)
    expect(sync).not.toHaveBeenCalled()
    window.dispatchEvent(new Event('online'))
    await wait(0)
    expect(sync).toHaveBeenCalledTimes(1)
  })

  it('asks nothing while hidden, sends what waits on hiding, and asks at once when shown', async () => {
    show('hidden')
    await wait(MINUTE)
    expect(sync).not.toHaveBeenCalled()
    show('visible')
    await wait(0)
    expect(sync).toHaveBeenCalledTimes(1)
    sync.mockClear()
    rename('ב')
    show('hidden')
    expect(sync).toHaveBeenCalledTimes(1)
    await wait(MINUTE)
    expect(sync.mock.calls.length).toBeLessThanOrEqual(2)
  })

  it('asks for a group it is out of only when the app opens or is shown', async () => {
    put('g1', share({ out: true }))
    put('g2', share())
    put('g3', share({ left: true }))
    await wait(5 * SECOND)
    expect(sync.mock.calls).toEqual([['g2']])
    sync.mockClear()
    show('visible')
    await wait(0)
    expect(sync.mock.calls).toEqual([['g1'], ['g2']])
  })

  it('tells of a deleted group until there is an answer, and never syncs it', async () => {
    put('g1', share({ left: true, leaving: { group: null, lists: [] } }))
    finish.mockResolvedValue(false)
    await wait(5 * SECOND)
    expect(finish.mock.calls).toEqual([['g1']])
    await wait(15 * SECOND)
    expect(finish).toHaveBeenCalledTimes(2)
    window.dispatchEvent(new Event('online'))
    await wait(0)
    expect(finish).toHaveBeenCalledTimes(3)
    put('g1', share({ left: true }))
    await wait(MINUTE)
    expect(finish).toHaveBeenCalledTimes(3)
    expect(sync).not.toHaveBeenCalled()
  })

  it('reads everything again after another tab saved groups or lists', () => {
    window.dispatchEvent(new StorageEvent('storage', { key: 'theme' }))
    expect(requestFullReads).not.toHaveBeenCalled()
    window.dispatchEvent(new StorageEvent('storage', { key: 'groups' }))
    window.dispatchEvent(new StorageEvent('storage', { key: 'schedules' }))
    expect(requestFullReads).toHaveBeenCalledTimes(2)
  })

  it('does nothing more once stopped', async () => {
    stop()
    rename('ב')
    document.dispatchEvent(new Event('visibilitychange'))
    await wait(MINUTE)
    expect(sync).not.toHaveBeenCalled()
  })
})

describe('useSharedGroupSync', () => {
  it('sets nothing up on a phone that shares no group, and starts once one is shared', async () => {
    const timers = vi.getTimerCount()
    const listen = vi.spyOn(document, 'addEventListener')
    const { unmount } = renderHook(() => useSharedGroupSync())
    act(() => void rename('ב'))
    await wait(MINUTE)
    expect(sync).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(timers)
    expect(listen.mock.calls.map(([type]) => type)).not.toContain('visibilitychange')

    put('g1', share())
    act(() => void rename('ג'))
    await act(() => wait(0))
    expect(sync).toHaveBeenCalledWith('g1')
    unmount()
    sync.mockClear()
    await wait(MINUTE)
    expect(sync).not.toHaveBeenCalled()
  })

  it('starts on a phone whose only shared group was deleted, until the server was told', async () => {
    put('g1', share({ left: true, leaving: { group: null, lists: [] } }))
    finish.mockImplementation(async () => {
      put('g1', null)
      notifyStorageChange()
      return true
    })
    const { unmount } = renderHook(() => useSharedGroupSync())
    await act(() => wait(0))
    expect(finish).toHaveBeenCalledTimes(1)
    await act(() => wait(MINUTE))
    expect(finish).toHaveBeenCalledTimes(1)
    unmount()
  })
})
