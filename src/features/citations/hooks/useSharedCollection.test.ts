import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../services/sharing', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  createSharedCollection: vi.fn(),
  joinSharedCollection: vi.fn(),
  leaveSharedCollection: vi.fn(),
  migrateSharingGroup: vi.fn(),
  syncSharedCollection: vi.fn(),
}))

import * as sharing from '../../../services/sharing'
import { setLocalGroup } from '../storage/citationShare'
import { upsertCitation } from '../storage/citations'
import { useAllCitations } from './useCitationsStore'
import { useCollectionAutoSync, useSharedCollection } from './useSharedCollection'

const TOKEN = 'a'.repeat(43)
const theirs = { id: 't1', text: 'שלום', author: 'א', createdByUsername: 'avi' }
const sync = vi.mocked(sharing.syncSharedCollection)

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.setItem('username', 'dana')
  sync.mockResolvedValue({ citations: [theirs], members: ['dana', 'avi'] })
  vi.mocked(sharing.createSharedCollection).mockResolvedValue(TOKEN)
  vi.mocked(sharing.joinSharedCollection).mockResolvedValue({ citations: [], members: ['dana'] })
  vi.mocked(sharing.leaveSharedCollection).mockResolvedValue()
  vi.mocked(sharing.migrateSharingGroup).mockResolvedValue(TOKEN)
})

describe('useSharedCollection', () => {
  it('goes from none, through create and its sync, to leaving', async () => {
    const { result } = renderHook(() => ({ ...useSharedCollection(), all: useAllCitations() }))
    expect(result.current.collection).toBeNull()

    await act(async () => expect(await result.current.create()).toBe('created'))
    await waitFor(() => expect(result.current.syncStatus).toBe('synced'))
    expect(result.current.collection!.members).toEqual(['dana', 'avi'])
    expect(result.current.all.map((c) => c.id)).toEqual(['t1'])

    await act(async () => expect(await result.current.leave()).toBe('left'))
    expect(result.current).toMatchObject({ collection: null, syncStatus: 'idle', all: [] })
  })

  it('shows which action runs, and a server that gives no answer', async () => {
    const { result } = renderHook(() => useSharedCollection())
    await act(async () => void (await result.current.join(TOKEN)))
    sync.mockRejectedValue(new Error('offline'))
    await act(async () => void (await result.current.sync()))
    expect(result.current.syncStatus).toBe('unreachable')

    let answer = () => {}
    vi.mocked(sharing.leaveSharedCollection).mockReturnValue(new Promise((r) => (answer = r)))
    act(() => void result.current.leave())
    expect(result.current.loadingAction).toBe('leave')
    await waitFor(() => expect(sharing.leaveSharedCollection).toHaveBeenCalled())
    await act(async () => answer())
    await waitFor(() => expect(result.current.loadingAction).toBeNull())
  })
})

describe('useCollectionAutoSync', () => {
  it('asks the server nothing outside a collection', () => {
    renderHook(() => useCollectionAutoSync())
    act(() => upsertCitation({ id: 'd1', text: 'x', author: '', usedInListIds: [] }))
    expect(sync).not.toHaveBeenCalled()
  })

  it('moves an old group at start and then sends each own change, with no retry loop', async () => {
    setLocalGroup({ groupId: 'g1', members: ['dana', 'avi'], joinedAt: 1 })
    const { result } = renderHook(() => {
      useCollectionAutoSync()
      return useSharedCollection()
    })
    expect(result.current.awaitingMove).toBe(true)
    await waitFor(() => expect(result.current.syncStatus).toBe('synced'))
    expect(result.current.awaitingMove).toBe(false)

    await act(async () => {})
    sync.mockClear()
    sync.mockRejectedValue(new Error('offline'))
    act(() => upsertCitation({ id: 'd1', text: 'x', author: '', usedInListIds: [] }))
    await waitFor(() => expect(result.current.syncStatus).toBe('unreachable'))
    await act(() => new Promise((r) => setTimeout(r, 30)))
    expect(sync).toHaveBeenCalledTimes(1)
    expect(sync.mock.calls[0][1].upserts).toEqual([{ id: 'd1', text: 'x', author: '' }])
  })
})
