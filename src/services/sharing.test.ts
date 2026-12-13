import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { GroupInvitation } from '../shared/types'

vi.mock('./cloudStorage', () => ({
  kvCrossReadGroupMember: vi.fn().mockResolvedValue(null),
  kvCrossSet: vi.fn().mockResolvedValue('ok'),
  kvDel: vi.fn().mockResolvedValue(undefined),
  kvDeleteGuestCitation: vi.fn().mockResolvedValue(undefined),
  kvGet: vi.fn().mockResolvedValue(null),
  kvGroupCreate: vi.fn().mockResolvedValue({ groupId: 'g' }),
  kvGroupGetMembers: vi.fn().mockResolvedValue(['a']),
  kvGroupJoin: vi.fn().mockResolvedValue('ok'),
  kvGroupLeave: vi.fn().mockResolvedValue('ok'),
  kvInvitationCancel: vi.fn().mockResolvedValue(undefined),
  kvInvitationDecline: vi.fn().mockResolvedValue(undefined),
  kvListGuestCitationsLatest: vi.fn().mockResolvedValue([]),
  kvSet: vi.fn().mockResolvedValue(undefined),
}))

import * as kv from './cloudStorage'
import * as s from './sharing'

const notif = { byUsername: 'a', groupId: 'g', at: 1 }

describe('sharing service', () => {
  beforeEach(() => vi.clearAllMocks())

  it('wraps group calls', async () => {
    expect(await s.createSharingGroup()).toEqual({ groupId: 'g' })
    expect(await s.joinSharingGroup('g')).toBe('ok')
    expect(await s.leaveSharingGroup('g')).toBe('ok')
    expect(await s.getSharingGroupMembers('g')).toEqual(['a'])
    expect(await s.readGroupMemberCitations('b')).toBeNull()
    expect(kv.kvGroupJoin).toHaveBeenCalledWith('g')
    expect(kv.kvCrossReadGroupMember).toHaveBeenCalledWith('b')
  })

  it('reads the cloud group id and notification keys', async () => {
    await s.getCloudGroupId()
    await s.readOwnGroupInvitation()
    await s.readAcceptNotification()
    await s.readRejectionNotification()
    const keys = vi.mocked(kv.kvGet).mock.calls.map((c) => c[0])
    expect(keys).toEqual([
      'share:groupId',
      'share:groupInvitation',
      'share:acceptNotification',
      'share:rejectionNotification',
    ])
  })

  it('cross-sets invitation and notifications under their keys', async () => {
    const inv: GroupInvitation = { groupId: 'g', fromUsername: 'a', sentAt: 1 }
    await s.inviteToSharingGroup('b', inv)
    await s.notifyInvitationAccepted('b', notif)
    await s.notifyInvitationRejected('b', notif)
    const calls = vi.mocked(kv.kvCrossSet).mock.calls
    expect(calls.map((c) => c[1])).toEqual([
      'share:groupInvitation',
      'share:acceptNotification',
      'share:rejectionNotification',
    ])
  })

  it('clears keys and invitations', async () => {
    await s.clearAcceptNotification()
    await s.clearRejectionNotification()
    await s.removeDeleteLogBackup()
    await s.backupDeleteLog(['c'])
    await s.declineOwnGroupInvitation()
    await s.cancelSentInvitation('b')
    expect(kv.kvDel).toHaveBeenCalledWith('share:acceptNotification')
    expect(kv.kvDel).toHaveBeenCalledWith('share:rejectionNotification')
    expect(kv.kvDel).toHaveBeenCalledWith('share:deleteLog')
    expect(kv.kvSet).toHaveBeenCalledWith('share:deleteLog', ['c'])
    expect(kv.kvInvitationDecline).toHaveBeenCalled()
    expect(kv.kvInvitationCancel).toHaveBeenCalledWith('b')
  })

  it('wraps the guest inbox', async () => {
    expect(await s.listLatestGuestCitations(5)).toEqual([])
    await s.deleteGuestCitation('x')
    expect(kv.kvListGuestCitationsLatest).toHaveBeenCalledWith(5)
    expect(kv.kvDeleteGuestCitation).toHaveBeenCalledWith('x')
  })
})
