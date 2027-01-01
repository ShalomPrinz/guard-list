import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createLocalStorageMock } from '../shared/testing/localStorageMock'
import type { Group, Citation, ParticipantStats, StationConfig, Schedule } from '../shared/types'

// Override the global setup mock with a controllable version for this file.
vi.mock('./cloudStorage', () => ({
  kvGet: vi.fn().mockResolvedValue(null),
  kvSet: vi.fn().mockResolvedValue('done'),
  kvDel: vi.fn().mockResolvedValue('done'),
  kvDelAll: vi.fn().mockResolvedValue(undefined),
  kvList: vi.fn().mockResolvedValue([]),
  kvMGet: vi.fn().mockResolvedValue([]),
  kvGroupGetMembers: vi.fn().mockResolvedValue(null),
  kvGetNoBackup: vi.fn().mockResolvedValue(false),
  kvGetRaw: vi.fn().mockResolvedValue('existing-token'),
  kvSetRaw: vi.fn().mockResolvedValue(undefined),
  isKvAvailable: true,
}))

import {
  kvDelAll,
  kvGet,
  kvGetNoBackup,
  kvList,
  kvMGet,
  kvSet,
  kvGroupGetMembers,
  kvGetRaw,
  kvSetRaw,
} from './cloudStorage'
import { queuedKeys } from './backupQueue'
import { syncFromCloud, pushLocalToCloud, restoreAtLogin } from './syncFromCloud'

const mockedKvList = vi.mocked(kvList)
const mockedKvGet = vi.mocked(kvGet)
const mockedKvMGet = vi.mocked(kvMGet)
const mockedKvSet = vi.mocked(kvSet)
const mockedKvGroupGetMembers = vi.mocked(kvGroupGetMembers)
const mockedKvGetRaw = vi.mocked(kvGetRaw)
const mockedKvSetRaw = vi.mocked(kvSetRaw)

function makeGroup(overrides: Partial<Group> = {}): Group {
  return {
    id: 'g1',
    name: 'Test Group',
    members: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('syncFromCloud', () => {
  let storage: Storage

  beforeEach(() => {
    storage = createLocalStorageMock()
    // Set a username so syncFromCloud doesn't return early
    storage.setItem('username', 'testuser')
    // Suppress heal by default so tests focus on sync behaviour
    storage.setItem('deviceKeyHealed', '1')
    vi.stubGlobal('localStorage', storage)
    vi.clearAllMocks()
    mockedKvList.mockResolvedValue([])
    mockedKvGet.mockResolvedValue(null)
    mockedKvMGet.mockResolvedValue([])
    mockedKvGroupGetMembers.mockResolvedValue(null)
    mockedKvGetRaw.mockResolvedValue('existing-token')
    mockedKvSetRaw.mockResolvedValue(undefined)
  })

  it('skips entire sync body when both synced and deviceKeyHealed flags are present', async () => {
    storage.setItem('synced', '1')

    await syncFromCloud()

    expect(mockedKvList).not.toHaveBeenCalled()
    expect(mockedKvGet).not.toHaveBeenCalled()
    expect(mockedKvMGet).not.toHaveBeenCalled()
    expect(mockedKvGetRaw).not.toHaveBeenCalled()
  })

  it('sets synced flag after successful sync', async () => {
    await syncFromCloud()

    expect(storage.getItem('synced')).toBe('1')
  })

  it('writes a group from KV when not in localStorage', async () => {
    const group = makeGroup()
    mockedKvList.mockImplementation(async (prefix) => {
      if (prefix === 'groups:') return ['groups:g1']
      return []
    })
    mockedKvMGet.mockImplementation(async (keys) => {
      if (keys.includes('groups:g1')) return [group]
      return keys.map(() => null)
    })

    await syncFromCloud()

    const stored = JSON.parse(storage.getItem('groups') ?? '[]') as Group[]
    expect(stored).toContainEqual(expect.objectContaining({ id: 'g1', name: 'Test Group' }))
  })

  it('does not overwrite a group already in localStorage', async () => {
    const existing = makeGroup({ name: 'Local Version' })
    storage.setItem('groups', JSON.stringify([existing]))

    mockedKvList.mockImplementation(async (prefix) => {
      if (prefix === 'groups:') return ['groups:g1']
      return []
    })
    // kvMGet should not be called for already-local items — no missing keys

    await syncFromCloud()

    const stored = JSON.parse(storage.getItem('groups') ?? '[]') as Group[]
    expect(stored[0].name).toBe('Local Version')
    expect(mockedKvMGet).not.toHaveBeenCalledWith(expect.arrayContaining(['groups:g1']))
  })

  it('calls kvMGet for namespace with missing items', async () => {
    const group = makeGroup()
    mockedKvList.mockImplementation(async (prefix) => {
      if (prefix === 'groups:') return ['groups:g1']
      return []
    })
    mockedKvMGet.mockImplementation(async (keys) => {
      if (keys.includes('groups:g1')) return [group]
      return keys.map(() => null)
    })

    await syncFromCloud()

    expect(mockedKvMGet).toHaveBeenCalledWith(['groups:g1'])
  })

  it('writes a citation from KV when not in localStorage', async () => {
    const citation: Citation = { id: 'c1', text: 'Hello', author: 'A. Author', usedInListIds: [] }
    mockedKvList.mockImplementation(async (prefix) => {
      if (prefix === 'citations:') return ['citations:c1']
      return []
    })
    mockedKvMGet.mockImplementation(async (keys) => {
      if (keys.includes('citations:c1')) return [citation]
      return keys.map(() => null)
    })

    await syncFromCloud()

    const stored = JSON.parse(storage.getItem('citations') ?? '[]') as Citation[]
    expect(stored).toContainEqual(expect.objectContaining({ id: 'c1', text: 'Hello' }))
  })

  it('writes prefs from KV when theme not in localStorage', async () => {
    const prefs = { theme: 'dark' as const }
    mockedKvGet.mockImplementation(async (key) => {
      if (key === 'prefs:global') return prefs
      return null
    })

    await syncFromCloud()

    expect(storage.getItem('theme')).toBe('dark')
  })

  it('does not write prefs when theme already in localStorage', async () => {
    storage.setItem('theme', 'light')
    mockedKvGet.mockResolvedValue({ theme: 'dark' })

    await syncFromCloud()

    expect(storage.getItem('theme')).toBe('light')
  })

  it('writes participant stats from KV when not in localStorage', async () => {
    const participantStats: ParticipantStats = {
      totalShifts: 3,
      totalMinutes: 180,
      history: [],
    }
    mockedKvList.mockImplementation(async (prefix) => {
      if (prefix === 'statistics:') return ['statistics:Alice']
      return []
    })
    mockedKvMGet.mockImplementation(async (keys) => {
      if (keys.includes('statistics:Alice')) return [participantStats]
      return keys.map(() => null)
    })

    await syncFromCloud()

    const stored = JSON.parse(storage.getItem('statistics') ?? '{"participants":{}}') as {
      participants: Record<string, ParticipantStats>
    }
    expect(stored.participants['Alice']).toEqual(participantStats)
  })

  it('finishes a pending statistics reset even when already synced', async () => {
    storage.setItem('statisticsResetPending', '1')
    storage.setItem('synced', '1')

    await syncFromCloud()

    expect(kvDelAll).toHaveBeenCalledWith('statistics:')
    expect(storage.getItem('statisticsResetPending')).toBeNull()
  })

  it('does not restore the old statistics while their reset is still pending', async () => {
    storage.setItem('statisticsResetPending', '1')
    vi.mocked(kvDelAll).mockRejectedValueOnce(new Error('down'))
    mockedKvList.mockResolvedValue(['statistics:Alice'])
    mockedKvMGet.mockResolvedValue([{ totalShifts: 3, totalMinutes: 180, history: [] }])

    await syncFromCloud()

    expect(storage.getItem('statistics')).toBeNull()
    expect(mockedKvList).not.toHaveBeenCalledWith('statistics:')
  })

  it('writes a station config from KV when not in localStorage', async () => {
    const config: StationConfig = { id: 'sc1', name: 'Gate', type: 'time-based' }
    mockedKvList.mockImplementation(async (prefix) => {
      if (prefix === 'stationConfigs:') return ['stationConfigs:sc1']
      return []
    })
    mockedKvMGet.mockImplementation(async (keys) => {
      if (keys.includes('stationConfigs:sc1')) return [config]
      return keys.map(() => null)
    })

    await syncFromCloud()

    const stored = JSON.parse(storage.getItem('stations_config') ?? '[]') as StationConfig[]
    expect(stored).toContainEqual(expect.objectContaining({ id: 'sc1', name: 'Gate' }))
  })

  it('writes a schedule from KV when not in localStorage', async () => {
    const schedule: Schedule = {
      id: 'sched1',
      name: 'Test Schedule',
      groupId: 'g1',
      createdAt: '2026-01-01T00:00:00.000Z',
      date: '2026-01-01',
      stations: [],
      unevenDistributionMode: 'equal-duration',
    }
    mockedKvList.mockImplementation(async (prefix) => {
      if (prefix === 'schedules:') return ['schedules:g1:sched1']
      return []
    })
    mockedKvMGet.mockImplementation(async (keys) => {
      if (keys.includes('schedules:g1:sched1')) return [schedule]
      return keys.map(() => null)
    })

    await syncFromCloud()

    const stored = JSON.parse(storage.getItem('schedules') ?? '[]') as Schedule[]
    expect(stored).toContainEqual(expect.objectContaining({ id: 'sched1' }))
  })

  it('does not throw when KV throws on all namespaces', async () => {
    mockedKvList.mockRejectedValue(new Error('Network error'))

    await expect(syncFromCloud()).resolves.toBe(false)

    expect(storage.getItem('groups')).toBeNull()
    expect(storage.getItem('citations')).toBeNull()
    expect(storage.getItem('statistics')).toBeNull()
  })

  it('resolves true when everything was read', async () => {
    await expect(syncFromCloud()).resolves.toBe(true)
  })

  it('resolves false and leaves synced unset when one part gets no answer, so it runs again', async () => {
    const group = makeGroup()
    mockedKvList.mockImplementation(async (prefix: string) => {
      if (prefix === 'citations:') throw new Error('KV HTTP 429')
      return prefix === 'groups:' ? ['groups:g1'] : []
    })
    mockedKvMGet.mockResolvedValue([group])

    await expect(syncFromCloud()).resolves.toBe(false)

    // The parts that answered are still kept.
    expect(JSON.parse(storage.getItem('groups') ?? '[]')).toEqual([group])
    expect(storage.getItem('synced')).toBeNull()
  })

  it('with no connection stops at the first call, and does not count this device as registered', async () => {
    storage.removeItem('deviceKeyHealed')
    vi.mocked(kvGetNoBackup).mockRejectedValueOnce(new Error('no answer'))

    expect(await syncFromCloud()).toBe(false)
    expect(mockedKvList).not.toHaveBeenCalled()
    expect(mockedKvGetRaw).not.toHaveBeenCalled()
    expect(storage.getItem('deviceKeyHealed')).toBeNull()
    expect(storage.getItem('synced')).toBeNull()
  })

  it('returns early and calls no KV helpers when username is null', async () => {
    storage.removeItem('username')

    await syncFromCloud()

    expect(mockedKvList).not.toHaveBeenCalled()
    expect(mockedKvGet).not.toHaveBeenCalled()
    expect(mockedKvMGet).not.toHaveBeenCalled()
  })

  describe('citation sharing', () => {
    const token = 'a'.repeat(43)
    const collection = JSON.stringify({ token, members: ['testuser'], syncedAt: 1 })
    const backup = (...citations: Citation[]) => {
      mockedKvList.mockImplementation(async (prefix) =>
        prefix === 'citations:' ? citations.map((c) => `citations:${c.id}`) : [],
      )
      mockedKvMGet.mockResolvedValue(citations)
    }
    const cite = (id: string, createdByUsername?: string): Citation => ({
      id,
      text: id,
      author: 'A',
      usedInListIds: [],
      createdByUsername,
    })
    const stored = () => JSON.parse(storage.getItem('citations') ?? '[]') as Citation[]

    it("restores the user's own citations, not others' old copies in their backup", async () => {
      backup(cite('mine', 'TestUser'), cite('legacy'), cite('theirs', 'bob'))
      await syncFromCloud()
      expect(stored().map((c) => c.id)).toEqual(['mine', 'legacy'])
    })

    it('never replaces a citation that arrived while the backup was read', async () => {
      backup(cite('c1', 'testuser'))
      const newer = { ...cite('c1', 'testuser'), text: 'edited elsewhere' }
      mockedKvMGet.mockImplementation(async () => {
        storage.setItem('citations', JSON.stringify([newer]))
        return [cite('c1', 'testuser')]
      })
      await syncFromCloud()
      expect(stored()).toEqual([newer])
    })

    it('restores the old group of a phone that lost its data', async () => {
      mockedKvGet.mockImplementation(async (key) => (key === 'share:groupId' ? 'grp_1' : null))
      mockedKvGroupGetMembers.mockResolvedValue(['testuser', 'bob'])
      await syncFromCloud()
      expect(JSON.parse(storage.getItem('share:group')!)).toMatchObject({
        groupId: 'grp_1',
        members: ['testuser', 'bob'],
      })
    })

    it('leaves the group out for a phone already in a collection, or that joined one meanwhile', async () => {
      mockedKvGet.mockImplementation(async (key) => (key === 'share:groupId' ? 'grp_1' : null))
      mockedKvGroupGetMembers.mockImplementation(async () => {
        storage.setItem('share:collection', collection)
        return ['testuser', 'bob']
      })
      await syncFromCloud()
      expect(storage.getItem('share:group')).toBeNull()

      storage.removeItem('synced')
      mockedKvGet.mockClear()
      await syncFromCloud()
      expect(mockedKvGet).not.toHaveBeenCalledWith('share:groupId')
    })
  })

  describe('deviceKeyHealed — startup device key heal', () => {
    beforeEach(() => {
      // Remove the flag suppressed in the outer beforeEach so heal can run
      storage.removeItem('deviceKeyHealed')
    })

    it('sets deviceKeyHealed flag after heal completes', async () => {
      await syncFromCloud()
      expect(storage.getItem('deviceKeyHealed')).toBe('1')
    })

    it('does not call kvSetRaw when device key already exists in KV', async () => {
      mockedKvGetRaw.mockResolvedValue('existing-device-id')
      await syncFromCloud()
      expect(mockedKvSetRaw).not.toHaveBeenCalled()
    })

    it('calls kvSetRaw when device key is missing in KV', async () => {
      mockedKvGetRaw.mockResolvedValue(null)
      await syncFromCloud()
      expect(mockedKvSetRaw).toHaveBeenCalledWith('device:testuser', expect.any(String))
    })

    it('runs heal even when synced flag is already set', async () => {
      storage.setItem('synced', '1')
      mockedKvGetRaw.mockResolvedValue(null)
      await syncFromCloud()
      expect(mockedKvGetRaw).toHaveBeenCalledWith('device:testuser')
    })

    it('skips heal when deviceKeyHealed flag is already set', async () => {
      storage.setItem('deviceKeyHealed', '1')
      await syncFromCloud()
      expect(mockedKvGetRaw).not.toHaveBeenCalled()
    })
  })

  describe('share sync — group restoration from stale localStorage', () => {
    // Regression: when localStorage is wiped but KV still has share:groupId,
    // accepting a new invitation would fail with "Already in a group" from the server.
    // Fix: syncFromCloud restores share:group from KV so the client reflects real state.

    it('restores share:group when localStorage has no group but KV has share:groupId', async () => {
      mockedKvGet.mockImplementation(async (key: string) => {
        if (key === 'share:groupId') return 'grp_restored'
        return null
      })
      mockedKvGroupGetMembers.mockResolvedValue(['testuser', 'bob'])

      await syncFromCloud()

      const stored = JSON.parse(storage.getItem('share:group') ?? 'null') as {
        groupId: string
        members: string[]
      } | null
      expect(stored?.groupId).toBe('grp_restored')
      expect(stored?.members).toEqual(['testuser', 'bob'])
    })

    it('does not overwrite existing local group when one is already set', async () => {
      storage.setItem(
        'share:group',
        JSON.stringify({ groupId: 'grp_local', members: ['testuser'], joinedAt: 1000 }),
      )
      mockedKvGet.mockImplementation(async (key: string) => {
        if (key === 'share:groupId') return 'grp_other'
        return null
      })
      mockedKvGroupGetMembers.mockResolvedValue(['testuser', 'carol'])

      await syncFromCloud()

      const stored = JSON.parse(storage.getItem('share:group') ?? 'null') as {
        groupId: string
      } | null
      expect(stored?.groupId).toBe('grp_local')
    })

    it('does not call kvGroupGetMembers when KV has no share:groupId', async () => {
      // kvGet returns null for everything (default)
      await syncFromCloud()

      expect(mockedKvGroupGetMembers).not.toHaveBeenCalled()
      expect(storage.getItem('share:group')).toBeNull()
    })

    it('does not restore group when kvGroupGetMembers returns null', async () => {
      mockedKvGet.mockImplementation(async (key: string) => {
        if (key === 'share:groupId') return 'grp_1'
        return null
      })
      mockedKvGroupGetMembers.mockResolvedValue(null)

      await syncFromCloud()

      expect(storage.getItem('share:group')).toBeNull()
    })

    it('does not restore group when kvGroupGetMembers returns empty array', async () => {
      mockedKvGet.mockImplementation(async (key: string) => {
        if (key === 'share:groupId') return 'grp_1'
        return null
      })
      mockedKvGroupGetMembers.mockResolvedValue([])

      await syncFromCloud()

      expect(storage.getItem('share:group')).toBeNull()
    })
  })
})

describe('restoreAtLogin', () => {
  const poor: ParticipantStats = { totalShifts: 1, totalMinutes: 60, history: [] }
  const full: ParticipantStats = { totalShifts: 9, totalMinutes: 900, history: [] }
  let storage: Storage
  let cloud: Map<string, unknown>

  beforeEach(() => {
    storage = createLocalStorageMock()
    storage.setItem('username', 'testuser')
    vi.stubGlobal('localStorage', storage)
    vi.clearAllMocks()
    const schedule = { id: 's1', groupId: 'g1', name: 'List' }
    cloud = new Map<string, unknown>([
      ['groups:g1', makeGroup({ name: 'Cloud' })],
      ['schedules:g1:s1', schedule],
      ['statistics:Dan', full],
      ['prefs:global', { theme: 'dark' }],
      ['guestCitations:x', {}],
    ])
    mockedKvList.mockImplementation(async (prefix) =>
      [...cloud.keys()].filter((k) => k.startsWith(prefix)),
    )
    mockedKvMGet.mockImplementation((async (keys: string[]) =>
      keys.map((k) => cloud.get(k) ?? null)) as typeof kvMGet)
    mockedKvGet.mockResolvedValue(null)
    mockedKvSet.mockResolvedValue('done')
  })

  it("restores the backup even with another login's synced flag on the device", async () => {
    storage.setItem('synced', '1')
    await restoreAtLogin()
    expect(JSON.parse(storage.getItem('groups')!)).toEqual([makeGroup({ name: 'Cloud' })])
    expect(JSON.parse(storage.getItem('schedules')!)).toHaveLength(1)
    expect(storage.getItem('synced')).toBe('1')
    expect(mockedKvSet).not.toHaveBeenCalled()
  })

  it('queues only what the cloud lacks, never over a fuller backup', async () => {
    const mine = makeGroup({ id: 'g2' })
    storage.setItem('groups', JSON.stringify([mine]))
    storage.setItem('theme', 'light')
    storage.setItem('statistics', JSON.stringify({ participants: { Dan: poor, Noa: poor } }))
    await restoreAtLogin()
    expect(queuedKeys()).toEqual(['groups:g2', 'statistics:Noa'])
  })

  it('queues nothing when it cannot tell what the cloud holds', async () => {
    storage.setItem('groups', JSON.stringify([makeGroup()]))
    mockedKvList.mockRejectedValue(new Error('no answer'))
    await expect(restoreAtLogin()).resolves.toBeUndefined()
    expect(queuedKeys()).toEqual([])
    expect(storage.getItem('synced')).toBeNull()
  })
})

describe('pushLocalToCloud', () => {
  let storage: Storage

  beforeEach(() => {
    storage = createLocalStorageMock()
    storage.setItem('username', 'testuser')
    vi.stubGlobal('localStorage', storage)
    vi.clearAllMocks()
    mockedKvSet.mockResolvedValue('done')
  })

  it('uploads groups to KV', async () => {
    const group = makeGroup()
    storage.setItem('groups', JSON.stringify([group]))

    await pushLocalToCloud()

    expect(mockedKvSet).toHaveBeenCalledWith('groups:g1', group)
  })

  it('uploads schedules to KV', async () => {
    const schedule: Schedule = {
      id: 'sched1',
      name: 'Test',
      groupId: 'g1',
      createdAt: '2026-01-01T00:00:00.000Z',
      date: '2026-01-01',
      stations: [],
      unevenDistributionMode: 'equal-duration',
    }
    storage.setItem('schedules', JSON.stringify([schedule]))

    await pushLocalToCloud()

    expect(mockedKvSet).toHaveBeenCalledWith('schedules:g1:sched1', schedule)
  })

  it('uploads citations to KV', async () => {
    const citation: Citation = { id: 'c1', text: 'Hello', author: 'Author', usedInListIds: [] }
    storage.setItem('citations', JSON.stringify([citation]))

    await pushLocalToCloud()

    expect(mockedKvSet).toHaveBeenCalledWith('citations:c1', citation)
  })

  it('uploads statistics to KV per participant', async () => {
    const stats = { participants: { Alice: { totalShifts: 2, totalMinutes: 120, history: [] } } }
    storage.setItem('statistics', JSON.stringify(stats))

    await pushLocalToCloud()

    expect(mockedKvSet).toHaveBeenCalledWith('statistics:Alice', stats.participants.Alice)
  })

  it('uploads theme prefs to KV', async () => {
    storage.setItem('theme', 'dark')

    await pushLocalToCloud()

    expect(mockedKvSet).toHaveBeenCalledWith('prefs:global', { theme: 'dark' })
  })

  it('does nothing when username is null', async () => {
    storage.removeItem('username')
    storage.setItem('groups', JSON.stringify([makeGroup()]))

    await pushLocalToCloud()

    expect(mockedKvSet).not.toHaveBeenCalled()
  })

  it('does not call kvSet when localStorage is empty', async () => {
    await pushLocalToCloud()

    expect(mockedKvSet).not.toHaveBeenCalled()
  })

  it('resolves the keys of the items that failed, and [] when all went through', async () => {
    const g1 = makeGroup()
    const g2 = { ...makeGroup(), id: 'g2' }
    storage.setItem('groups', JSON.stringify([g1, g2]))
    storage.setItem('theme', 'dark')
    mockedKvSet.mockImplementation(async (key: string) =>
      key === 'groups:g2' ? 'unreachable' : 'done',
    )

    await expect(pushLocalToCloud()).resolves.toEqual(['groups:g2'])
    // No automatic retry: each item is sent once.
    expect(mockedKvSet).toHaveBeenCalledTimes(3)

    mockedKvSet.mockResolvedValue('done')
    await expect(pushLocalToCloud()).resolves.toEqual([])
  })

  it('with no connection fails every item at once, without trying each', async () => {
    storage.setItem('groups', JSON.stringify([makeGroup(), makeGroup({ id: 'g2' })]))
    storage.setItem('theme', 'dark')
    vi.mocked(kvGetNoBackup).mockRejectedValue(new Error('no answer'))

    expect(await pushLocalToCloud()).toEqual(['groups:g1', 'groups:g2', 'prefs:global'])
    expect(await pushLocalToCloud(['groups:g2'])).toEqual(['groups:g2'])
    expect(mockedKvSet).not.toHaveBeenCalled()
    vi.mocked(kvGetNoBackup).mockResolvedValue(false)
  })

  it('with `only`, sends just those items, as they are now', async () => {
    const g1 = makeGroup()
    const g2 = { ...makeGroup(), id: 'g2', name: 'renamed' }
    storage.setItem('groups', JSON.stringify([g1, g2]))
    storage.setItem('theme', 'dark')
    mockedKvSet.mockResolvedValue('done')

    await expect(pushLocalToCloud(['groups:g2'])).resolves.toEqual([])

    expect(mockedKvSet).toHaveBeenCalledOnce()
    expect(mockedKvSet).toHaveBeenCalledWith('groups:g2', g2)
  })
})
