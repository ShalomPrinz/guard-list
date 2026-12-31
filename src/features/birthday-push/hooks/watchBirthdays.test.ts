import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

vi.mock('../storage/pushSync', () => ({ syncBirthdayPush: vi.fn(), getSwitching: () => null }))

import { updateGroup, upsertGroup } from '../../groups/storage/groups'
import { saveBirthdayPush } from '../storage/birthdayPush'
import { syncBirthdayPush } from '../storage/pushSync'
import { useBirthdayPushSync } from './useBirthdayPush'

const sync = vi.mocked(syncBirthdayPush)
const rename = (name: string) => updateGroup('g1', (g) => ({ ...g, name }))

function show(state: 'visible' | 'hidden') {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
  document.dispatchEvent(new Event('visibilitychange'))
}

let unmount: () => void

beforeEach(() => {
  vi.useFakeTimers()
  sync.mockReset().mockResolvedValue()
  upsertGroup({ id: 'g1', name: 'א', members: [], createdAt: '' })
  unmount = renderHook(() => useBirthdayPushSync()).unmount
})
afterEach(() => {
  unmount()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const switchOn = () => act(() => saveBirthdayPush({ on: true, endpoint: 'E' }))

it('does nothing until it is switched on, then checks at once', () => {
  rename('ב')
  show('visible')
  vi.advanceTimersByTime(5000)
  expect(sync).not.toHaveBeenCalled()
  switchOn()
  expect(sync).toHaveBeenCalledTimes(1)
})

it('sends once for several changes in a row, and at once when the app is left', () => {
  switchOn()
  sync.mockClear()
  rename('ב')
  vi.advanceTimersByTime(1000)
  rename('בג')
  vi.advanceTimersByTime(1900)
  expect(sync).not.toHaveBeenCalled()
  vi.advanceTimersByTime(100)
  expect(sync).toHaveBeenCalledTimes(1)

  show('hidden')
  expect(sync).toHaveBeenCalledTimes(1) // nothing waits
  rename('ד')
  show('hidden')
  expect(sync).toHaveBeenLastCalledWith(true)
  vi.advanceTimersByTime(5000)
  expect(sync).toHaveBeenCalledTimes(2)
})

it('checks on coming back and when the connection returns, until it is over', () => {
  switchOn()
  sync.mockClear()
  show('visible')
  window.dispatchEvent(new Event('online'))
  expect(sync).toHaveBeenCalledTimes(2)
  unmount()
  window.dispatchEvent(new Event('online'))
  expect(sync).toHaveBeenCalledTimes(2)
})
