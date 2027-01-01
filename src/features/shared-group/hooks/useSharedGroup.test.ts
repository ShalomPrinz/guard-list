import { act, renderHook } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'

vi.mock('../../../services/sharedGroup')

import * as server from '../../../services/sharedGroup'
import { updateGroup, upsertGroup } from '../../groups/storage/groups'
import { putShare } from '../storage/shares'
import { leaveSharedGroup } from '../storage/shareSync'
import { useNewsOnOpening, useSharedGroup, useSharedGroupSync } from './useSharedGroup'

const LINK = 'a'.repeat(43)

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.setItem('username', 'dana')
  vi.mocked(server.syncSharedGroup).mockResolvedValue({ rev: 1, full: false, items: [] })
  vi.mocked(server.newSharedGroupInvite).mockResolvedValue(LINK)
  upsertGroup({ id: 'g1', name: 'א', members: [], createdAt: '' })
})

it('goes from not shared, through a link and a change that waits, to deleted', async () => {
  const { result } = renderHook(() => useSharedGroup('g1'))
  expect(result.current).toMatchObject({ isShared: false, people: [], waiting: 0 })
  expect(result.current.status).toBe('unknown')

  let making: Promise<unknown>
  act(() => void (making = result.current.makeInvite()))
  expect(result.current.loadingAction).toBe('invite')
  await act(async () => expect(await making).toEqual({ invite: LINK }))
  expect(result.current).toMatchObject({
    isShared: true,
    people: ['dana'],
    invite: LINK,
    isOut: false,
    waiting: 0,
    status: 'synced',
    loadingAction: null,
  })

  vi.mocked(server.syncSharedGroup).mockRejectedValue(new Error('no answer'))
  act(() => void updateGroup('g1', (g) => ({ ...g, name: 'ב' })))
  await act(async () => expect(await result.current.sync()).toBe('unreachable'))
  expect(result.current).toMatchObject({ waiting: 1, status: 'unreachable' })
  expect(result.current.unansweredSince).not.toBeNull()

  const news = { rev: 3, full: false, items: [], people: ['dana', 'avi'] }
  vi.mocked(server.syncSharedGroup).mockResolvedValue(news)
  await act(async () => expect(await result.current.sync()).toBe('synced'))
  expect(result.current).toMatchObject({ people: ['dana', 'avi'], invite: undefined, waiting: 0 })

  vi.mocked(server.syncSharedGroup).mockResolvedValue(null)
  await act(async () => expect(await result.current.sync()).toBe('out'))
  expect(result.current.isOut).toBe(true)
  act(() => leaveSharedGroup('g1'))
  expect(result.current.isShared).toBe(false)
})

it('asks once when the app opens straight on the page of a group, and never for a private one', async () => {
  for (const id of ['g0', 'g1', 'g2']) {
    upsertGroup({ id, name: id, members: [], createdAt: '' })
    const nothing = { pending: {}, places: {}, uncounted: [] }
    const shareId = id.padEnd(43, 's')
    if (id !== 'g2')
      putShare(id, { shareId, joined: false, rev: 1, people: [], ...nothing }, localStorage)
  }
  const open = (page: string) =>
    renderHook(() => {
      useSharedGroupSync()
      useNewsOnOpening(page)
    })
  const first = open('g1')
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
  const asked = vi.mocked(server.syncSharedGroup).mock.calls.map(([{ shareId }]) => shareId)
  expect(asked.sort()).toEqual(['g0', 'g1'].map((id) => id.padEnd(43, 's')))
  first.unmount()

  vi.mocked(server.syncSharedGroup).mockClear()
  renderHook(() => useNewsOnOpening('g2'))
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
  expect(server.syncSharedGroup).not.toHaveBeenCalled()
})
