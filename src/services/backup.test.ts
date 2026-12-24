import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { Group, Schedule, Citation, StationConfig, AppErrorReport } from '../shared/types'

vi.mock('./cloudStorage', () => ({
  kvSet: vi.fn().mockResolvedValue(undefined),
  kvDel: vi.fn().mockResolvedValue(undefined),
  kvClearUserData: vi.fn().mockResolvedValue(undefined),
  kvGetBackupSuspension: vi.fn().mockResolvedValue(123),
  kvSetBackupSuspension: vi.fn().mockResolvedValue(undefined),
  kvClearBackupSuspension: vi.fn().mockResolvedValue(undefined),
}))

import * as kv from './cloudStorage'
import * as backup from './backup'

const asT = <T>(v: unknown) => v as T

describe('backup service key names', () => {
  beforeEach(() => vi.clearAllMocks())

  it('writes per-entity keys', async () => {
    await backup.backupGroup(asT<Group>({ id: 'g1' }))
    await backup.backupStationConfig(asT<StationConfig>({ id: 's1' }))
    await backup.backupSchedule(asT<Schedule>({ id: 'x', groupId: 'g1' }))
    await backup.backupCitation(asT<Citation>({ id: 'c1' }))
    await backup.backupParticipantStats('דני', asT({}))
    expect(kv.kvSet).toHaveBeenCalledWith('groups:g1', { id: 'g1' })
    expect(kv.kvSet).toHaveBeenCalledWith('stationConfigs:s1', { id: 's1' })
    expect(kv.kvSet).toHaveBeenCalledWith('schedules:g1:x', { id: 'x', groupId: 'g1' })
    expect(kv.kvSet).toHaveBeenCalledWith('citations:c1', { id: 'c1' })
    expect(kv.kvSet).toHaveBeenCalledWith('statistics:דני', {})
  })

  it('deletes per-entity keys', async () => {
    await backup.removeGroupBackup('g1')
    await backup.removeScheduleBackup('g1', 'x')
    await backup.removeCitationBackup('c1')
    await backup.removeParticipantStatsBackup('דני')
    await backup.clearNoBackupFlag()
    expect(kv.kvDel).toHaveBeenCalledWith('groups:g1')
    expect(kv.kvDel).toHaveBeenCalledWith('statistics:דני')
    expect(kv.kvDel).toHaveBeenCalledWith('schedules:g1:x')
    expect(kv.kvDel).toHaveBeenCalledWith('citations:c1')
    expect(kv.kvDel).toHaveBeenCalledWith('prefs:noBackup')
  })

  it('writes an error report under errors:{ts}', async () => {
    await backup.backupErrorReport(asT<AppErrorReport>({ message: 'm' }))
    expect(vi.mocked(kv.kvSet).mock.calls[0][0]).toMatch(/^errors:\d+$/)
  })

  it('delegates removal and suspension', async () => {
    await backup.removeAllBackup()
    expect(kv.kvClearUserData).toHaveBeenCalled()
    expect(await backup.getBackupSuspension()).toBe(123)
    await backup.suspendBackupUntil(5)
    expect(kv.kvSetBackupSuspension).toHaveBeenCalledWith(5)
    await backup.clearBackupSuspension()
    expect(kv.kvClearBackupSuspension).toHaveBeenCalled()
  })
})
