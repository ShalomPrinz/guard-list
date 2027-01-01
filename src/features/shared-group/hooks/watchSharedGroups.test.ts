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

  it('never asks again by itself, also after a touch or news', async () => {
    await wait(10 * MINUTE)
    document.dispatchEvent(new Event('pointerdown'))
    put('g1', share({ rev: 2 }))
    notifyStorageChange()
    await wait(60 * MINUTE)
    expect(sync).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('asks on coming back to the app and when the connection returns', async () => {
    show('hidden')
    window.dispatchEvent(new Event('online'))
    await wait(MINUTE)
    expect(sync).not.toHaveBeenCalled()
    show('visible')
    await wait(0)
    expect(sync).toHaveBeenCalledTimes(1)
    window.dispatchEvent(new Event('online'))
    await wait(MINUTE)
    expect(sync).toHaveBeenCalledTimes(2)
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

  it('sends a change of one group without asking about the others', async () => {
    put('g2', share())
    rename('ב')
    await wait(SECOND)
    expect(sync.mock.calls).toEqual([['g1']])
  })

  it('tries a change that waits again every minute until it has gone through', async () => {
    sync.mockResolvedValue('unreachable')
    rename('ב')
    await wait(SECOND)
    expect(sync).toHaveBeenCalledTimes(1)
    await wait(2 * MINUTE)
    expect(sync).toHaveBeenCalledTimes(3)
    sync.mockImplementation(async () => {
      put('g1', share())
      return 'synced'
    })
    await wait(10 * MINUTE)
    expect(sync).toHaveBeenCalledTimes(4)
  })

  it('sends what the server never takes once, and not again on a timer', async () => {
    rename('ב')
    await wait(60 * MINUTE)
    expect(Object.keys(getShare('g1')!.pending)).toEqual(['group'])
    expect(sync).toHaveBeenCalledTimes(1)
  })

  it('sends a change also when the clock was set back', async () => {
    rename('ב')
    await wait(SECOND)
    put('g1', share())
    vi.setSystemTime(Date.now() - 60 * MINUTE)
    rename('ג')
    await wait(SECOND)
    expect(sync).toHaveBeenCalledTimes(2)
  })

  it('does not ask again for news that got no answer', async () => {
    sync.mockResolvedValue('unreachable')
    show('visible')
    await wait(10 * MINUTE)
    expect(sync).toHaveBeenCalledTimes(1)
  })

  it('sends what waits on hiding, and then nothing until it is shown', async () => {
    rename('ב')
    show('hidden')
    expect(sync).toHaveBeenCalledTimes(1)
    await wait(10 * MINUTE)
    expect(sync).toHaveBeenCalledTimes(1)
  })

  it('asks for a group it is out of, and for none that was deleted here', async () => {
    put('g1', share({ out: true }))
    put('g2', share())
    put('g3', share({ left: true }))
    show('visible')
    await wait(0)
    expect(sync.mock.calls).toEqual([['g1'], ['g2']])
  })

  it('tells of a deleted group until there is an answer, and never syncs it', async () => {
    finish.mockResolvedValue(false)
    put('g1', share({ left: true, leaving: { group: null, lists: [] } }))
    notifyStorageChange()
    await wait(MINUTE)
    expect(finish.mock.calls).toEqual([['g1']])
    await wait(MINUTE)
    expect(finish).toHaveBeenCalledTimes(2)
    window.dispatchEvent(new Event('online'))
    await wait(0)
    expect(finish).toHaveBeenCalledTimes(3)
    put('g1', share({ left: true }))
    await wait(10 * MINUTE)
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
