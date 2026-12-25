import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('./cloudStorage', () => ({
  kvDeleteGuestCitation: vi.fn().mockResolvedValue(undefined),
  kvGet: vi.fn().mockResolvedValue(null),
  kvGroupGetMembers: vi.fn().mockResolvedValue(['a']),
  kvGroupLeave: vi.fn().mockResolvedValue('ok'),
  kvListGuestCitationsLatest: vi.fn().mockResolvedValue([]),
}))

import * as kv from './cloudStorage'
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

  it('wraps the guest inbox', async () => {
    expect(await s.listLatestGuestCitations(5)).toEqual([])
    await s.deleteGuestCitation('x')
    expect(kv.kvListGuestCitationsLatest).toHaveBeenCalledWith(5)
    expect(kv.kvDeleteGuestCitation).toHaveBeenCalledWith('x')
  })
})
