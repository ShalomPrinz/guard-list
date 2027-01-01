import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { AppErrorReport } from '../shared/types'

vi.mock('./cloudStorage', () => ({
  kvSet: vi.fn().mockResolvedValue('done'),
  kvDel: vi.fn().mockResolvedValue('done'),
  kvClearUserData: vi.fn().mockResolvedValue(true),
  kvGetBackupSuspension: vi.fn().mockResolvedValue(123),
  kvClearBackupSuspension: vi.fn().mockResolvedValue(undefined),
}))

import * as kv from './cloudStorage'
import * as backup from './backup'
import { queuedKeys } from './backupQueue'

describe('backup service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.setItem('username', 'dana')
  })

  it('queues each kind of item under its key', () => {
    backup.backupGroup('g1')
    backup.backupStationConfig('s1')
    backup.backupSchedule('g1', 'x')
    backup.backupCitation('c1')
    backup.backupParticipantStats('דני')
    backup.backupTheme()
    backup.removeGuestCitation('q')
    expect(queuedKeys()).toEqual([
      'groups:g1',
      'stationConfigs:s1',
      'schedules:g1:x',
      'citations:c1',
      'statistics:דני',
      'prefs:global',
      'guestCitations:q',
    ])
    expect(backup.answeredGuestCitations()).toEqual(new Set(['q']))
  })

  it('writes an error report under errors:{ts}', async () => {
    await backup.backupErrorReport({ message: 'm' } as AppErrorReport)
    expect(vi.mocked(kv.kvSet).mock.calls[0][0]).toMatch(/^errors:\d+$/)
  })

  it('removing the backup stops it here and forgets what waited, and a failure changes nothing', async () => {
    backup.backupGroup('g1')
    vi.mocked(kv.kvClearUserData).mockResolvedValueOnce(false)
    expect(await backup.removeAllBackup()).toBe(false)
    expect(queuedKeys()).toEqual(['groups:g1'])
    expect(localStorage.getItem('noBackup')).toBeNull()

    expect(await backup.removeAllBackup()).toBe(true)
    expect(queuedKeys()).toEqual([])
    expect(localStorage.getItem('noBackup')).toBe('1')
  })

  it('delegates the removal flag and the suspension', async () => {
    expect(await backup.clearNoBackupFlag()).toBe(true)
    expect(kv.kvDel).toHaveBeenCalledWith('prefs:noBackup')
    expect(await backup.getBackupSuspension()).toBe(123)
    await backup.clearBackupSuspension()
    expect(kv.kvClearBackupSuspension).toHaveBeenCalled()
  })
})
