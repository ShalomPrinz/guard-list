import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('./cloudStorage', () => ({
  kvGet: vi.fn().mockResolvedValue(null),
  kvGroupGetMembers: vi.fn().mockResolvedValue(['a']),
  kvGroupLeave: vi.fn().mockResolvedValue('ok'),
  kvListGuestCitationsLatest: vi.fn().mockResolvedValue([]),
}))

import * as kv from './cloudStorage'
import { queuedKeys } from './backupQueue'
import * as s from './sharing'

describe('sharing service', () => {
  beforeEach(() => vi.clearAllMocks())

  it('wraps group calls', async () => {
    expect(await s.leaveSharingGroup('g')).toBe('ok')
    expect(await s.getSharingGroupMembers('g')).toEqual(['a'])
    expect(kv.kvGroupLeave).toHaveBeenCalledWith('g')
  })

  it('reads the cloud group id', async () => {
    await s.getCloudGroupId()
    expect(kv.kvGet).toHaveBeenCalledWith('share:groupId')
  })

  it('leaves out a guest submission that was answered and is still on the server', async () => {
    localStorage.setItem('username', 'dana')
    const sent = ['x', 'y'].map((id) => ({ id, text: id, author: 'אבי', submittedAt: 1 }))
    vi.mocked(kv.kvListGuestCitationsLatest).mockResolvedValue(sent)
    s.deleteGuestCitation('x')
    expect(queuedKeys()).toEqual(['guestCitations:x'])
    expect(await s.listLatestGuestCitations(5)).toEqual([sent[1]])
    expect(kv.kvListGuestCitationsLatest).toHaveBeenCalledWith(5)
  })
})
