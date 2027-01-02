import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createLocalStorageMock } from '../shared/testing/localStorageMock'

// Un-mock cloudStorage so we test the real implementation.
vi.unmock('./cloudStorage')

import {
  kvGet,
  kvSet,
  kvDel,
  kvBatch,
  kvDelAll,
  kvList,
  kvDeviceClaim,
  kvGetNoBackup,
  kvGetRaw,
  kvSetRaw,
  isKvAvailable,
  KvUnreachableError,
  kvListGuestCitationsLatest,
  kvMGet,
  kvGroupLeave,
  kvGroupGetMembers,
  kvGetBackupSuspension,
} from './cloudStorage'

function mockFetch(responseBody: unknown, ok = true, status = ok ? 200 : 500) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok,
      status,
      json: () => Promise.resolve(responseBody),
    }),
  )
}

describe('cloudStorage', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    const storage = createLocalStorageMock()
    // Pre-set a username so KV helpers are active by default
    storage.setItem('username', 'testuser')
    vi.stubGlobal('localStorage', storage)
  })

  describe('isKvAvailable', () => {
    it('is true', () => {
      expect(isKvAvailable).toBe(true)
    })
  })

  describe('username prefixing', () => {
    it('kvGet sends key prefixed with username and includes username field', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue({ ok: true, json: () => Promise.resolve({ value: null }) })
      vi.stubGlobal('fetch', fetchMock)

      await kvGet('groups:g1')

      const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)
      expect(body.key).toBe('testuser:groups:g1')
      // SECURITY: username must be sent separately so server can enforce namespace ownership
      expect(body.username).toBe('testuser')
    })

    it('kvSet sends key prefixed with username', async () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({}) })
      vi.stubGlobal('fetch', fetchMock)

      await kvSet('groups:g1', { id: 'g1' })

      const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)
      expect(body.key).toBe('testuser:groups:g1')
    })

    it('kvDel sends key prefixed with username', async () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({}) })
      vi.stubGlobal('fetch', fetchMock)

      await kvDel('groups:g1')

      const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)
      expect(body.key).toBe('testuser:groups:g1')
    })

    it('kvList sends prefix prefixed with username', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue({ ok: true, json: () => Promise.resolve({ keys: [] }) })
      vi.stubGlobal('fetch', fetchMock)

      await kvList('groups:')

      const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)
      expect(body.prefix).toBe('testuser:groups:')
    })

    it('kvList strips username prefix from returned keys', async () => {
      mockFetch({ keys: ['testuser:groups:g1', 'testuser:groups:g2'] })
      const result = await kvList('groups:')
      expect(result).toEqual(['groups:g1', 'groups:g2'])
    })
  })

  describe('null username bail-out', () => {
    beforeEach(() => {
      const storage = createLocalStorageMock()
      // No username set
      vi.stubGlobal('localStorage', storage)
    })

    it('kvGet returns null and warns when username is null', async () => {
      const fetchMock = vi.fn()
      vi.stubGlobal('fetch', fetchMock)
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)

      const result = await kvGet('groups:g1')

      expect(result).toBeNull()
      expect(fetchMock).not.toHaveBeenCalled()
      expect(warn).toHaveBeenCalled()
    })

    it('kvSet does not call fetch when username is null', async () => {
      const fetchMock = vi.fn()
      vi.stubGlobal('fetch', fetchMock)
      vi.spyOn(console, 'warn').mockImplementation(() => undefined)

      await kvSet('groups:g1', {})

      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('kvDel does not call fetch when username is null', async () => {
      const fetchMock = vi.fn()
      vi.stubGlobal('fetch', fetchMock)
      vi.spyOn(console, 'warn').mockImplementation(() => undefined)

      await kvDel('groups:g1')

      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('kvList returns empty array when username is null', async () => {
      const fetchMock = vi.fn()
      vi.stubGlobal('fetch', fetchMock)
      vi.spyOn(console, 'warn').mockImplementation(() => undefined)

      const result = await kvList('groups:')

      expect(result).toEqual([])
      expect(fetchMock).not.toHaveBeenCalled()
    })
  })

  describe('kvGet', () => {
    it('returns the value from the KV response', async () => {
      mockFetch({ value: { id: 'g1' } })
      const result = await kvGet<{ id: string }>('groups:g1')
      expect(result).toEqual({ id: 'g1' })
    })

    it('returns null when value is null', async () => {
      mockFetch({ value: null })
      const result = await kvGet('groups:missing')
      expect(result).toBeNull()
    })

    it('returns null and logs on HTTP error', async () => {
      mockFetch({}, false)
      const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const result = await kvGet('groups:g1')
      expect(result).toBeNull()
      expect(spy).toHaveBeenCalled()
    })

    it('returns null and logs on network failure', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network down')))
      const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const result = await kvGet('groups:g1')
      expect(result).toBeNull()
      expect(spy).toHaveBeenCalled()
    })
  })

  describe('kvSet', () => {
    it('posts the correct action and key/value (with username prefix)', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue({ ok: true, json: () => Promise.resolve({ ok: true }) })
      vi.stubGlobal('fetch', fetchMock)

      await kvSet('groups:g1', { id: 'g1' })

      expect(fetchMock).toHaveBeenCalledWith(
        '/api/kv',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            action: 'set',
            key: 'testuser:groups:g1',
            value: { id: 'g1' },
            username: 'testuser',
          }),
        }),
      )
    })

    it('is done once the server took it', async () => {
      mockFetch({ ok: true })
      await expect(kvSet('groups:g1', {})).resolves.toBe('done')
    })

    it('can be tried again after the rate limit', async () => {
      mockFetch({}, false, 429)
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      await expect(kvSet('groups:g1', {})).resolves.toBe('unreachable')
    })

    it.each([
      [413, {}, 'refused'],
      [400, { error: 'Invalid username' }, 'refused'],
      // Not the server's own words, so it says nothing about the item
      [400, {}, 'unreachable'],
      [403, { error: 'Forbidden' }, 'unreachable'],
      [500, { error: 'Internal server error' }, 'unreachable'],
    ])('tells an item the server will never take: %s %j is %s', async (status, body, result) => {
      mockFetch(body, false, status)
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      await expect(kvSet('groups:g1', {})).resolves.toBe(result)
    })

    it('can be tried again, without throwing, after a network failure', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network down')))
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      await expect(kvSet('groups:g1', {})).resolves.toBe('unreachable')
    })

    it('is done without a call when the user opted out of backup', async () => {
      const fetchMock = vi.fn()
      vi.stubGlobal('fetch', fetchMock)
      localStorage.setItem('noBackup', '1')
      await expect(kvSet('groups:g1', {})).resolves.toBe('done')
      expect(fetchMock).not.toHaveBeenCalled()
    })
  })

  describe('kvDel', () => {
    it('posts the correct action and key (with username prefix)', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue({ ok: true, json: () => Promise.resolve({ ok: true }) })
      vi.stubGlobal('fetch', fetchMock)

      await kvDel('groups:g1')

      expect(fetchMock).toHaveBeenCalledWith(
        '/api/kv',
        expect.objectContaining({
          body: JSON.stringify({ action: 'del', key: 'testuser:groups:g1', username: 'testuser' }),
        }),
      )
    })

    it('can be tried again, without throwing, after a failure', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network down')))
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      await expect(kvDel('groups:g1')).resolves.toBe('unreachable')
    })

    it('still calls fetch when noBackup is set (deletions always propagate to cloud)', async () => {
      // Regression test: noBackup must NOT guard kvDel.
      // Without this fix, share:rejectionNotification was never deleted from KV,
      // so it came back on every visit.
      localStorage.setItem('noBackup', '1')
      const fetchMock = vi
        .fn()
        .mockResolvedValue({ ok: true, json: () => Promise.resolve({ ok: true }) })
      vi.stubGlobal('fetch', fetchMock)

      await kvDel('share:rejectionNotification')

      expect(fetchMock).toHaveBeenCalledTimes(1)
      const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)
      expect(body.action).toBe('del')
      expect(body.key).toBe('testuser:share:rejectionNotification')
    })
  })

  describe('kvGetNoBackup', () => {
    it('is true only when the flag is set', async () => {
      mockFetch({ value: true })
      expect(await kvGetNoBackup()).toBe(true)
      mockFetch({ value: null })
      expect(await kvGetNoBackup()).toBe(false)
    })

    it('throws KvUnreachableError with no answer, which is not "not set"', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
      await expect(kvGetNoBackup()).rejects.toBeInstanceOf(KvUnreachableError)
    })
  })

  describe('kvGetRaw / kvSetRaw', () => {
    it('kvGetRaw sends rawGet action and the key without any prefix', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue({ ok: true, json: () => Promise.resolve({ value: 'device-token-123' }) })
      vi.stubGlobal('fetch', fetchMock)

      const result = await kvGetRaw<string>('device:shalom')

      expect(result).toBe('device-token-123')
      const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)
      expect(body.action).toBe('rawGet') // SECURITY: must use rawGet, not plain 'get'
      expect(body.key).toBe('device:shalom')
    })

    it('kvGetRaw works even when username is null', async () => {
      const noUsernameStorage = createLocalStorageMock()
      vi.stubGlobal('localStorage', noUsernameStorage)
      mockFetch({ value: 'abc' })

      const result = await kvGetRaw<string>('somekey')
      expect(result).toBe('abc')
    })

    it('kvSetRaw sends rawSet action and the key without any prefix', async () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({}) })
      vi.stubGlobal('fetch', fetchMock)

      await kvSetRaw('device:shalom', 'device-token-123')

      const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)
      expect(body.action).toBe('rawSet') // SECURITY: must use rawSet, not plain 'set'
      expect(body.key).toBe('device:shalom')
      expect(body.value).toBe('device-token-123')
    })

    it('kvGetRaw returns null on network failure', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('fail')))
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const result = await kvGetRaw('device:shalom')
      expect(result).toBeNull()
    })

    it('kvGetRaw returns null on HTTP error (e.g. server rejects key with 400)', async () => {
      mockFetch({}, false)
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const result = await kvGetRaw('device:shalom')
      expect(result).toBeNull()
    })

    it('kvSetRaw does not throw on HTTP error (e.g. server rejects key with 400)', async () => {
      mockFetch({}, false)
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      await expect(kvSetRaw('device:shalom', 'token')).resolves.not.toThrow()
    })

    it('kvSetRaw does not throw on network failure', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network down')))
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      await expect(kvSetRaw('device:shalom', 'token')).resolves.not.toThrow()
    })
  })

  describe('kvDeviceClaim', () => {
    it('sends the name, the device and the move, and answers the status', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue({ ok: true, json: () => Promise.resolve({ status: 'movable' }) })
      vi.stubGlobal('fetch', fetchMock)
      expect(await kvDeviceClaim('dana', 'dev1', false)).toBe('movable')
      const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)
      expect(body).toEqual({
        action: 'deviceClaim',
        username: 'dana',
        deviceId: 'dev1',
        move: false,
      })
    })

    it('tells a refused name from a server that gave no answer', async () => {
      mockFetch({ error: 'Invalid username' }, false, 400)
      expect(await kvDeviceClaim('col', 'dev1', false)).toBe('refused')
      mockFetch({}, false, 429)
      await expect(kvDeviceClaim('dana', 'dev1', false)).rejects.toBeInstanceOf(KvUnreachableError)
    })

    it('throws KvUnreachableError on an HTTP error', async () => {
      mockFetch({}, false)
      await expect(kvDeviceClaim('dana', 'dev1', false)).rejects.toBeInstanceOf(KvUnreachableError)
    })
  })

  describe('kvList', () => {
    it('returns keys (stripped of username prefix) from the KV response', async () => {
      mockFetch({ keys: ['testuser:groups:g1', 'testuser:groups:g2'] })
      const result = await kvList('groups:')
      expect(result).toEqual(['groups:g1', 'groups:g2'])
    })

    it('throws KvUnreachableError on HTTP error, so a failed list never reads as empty', async () => {
      mockFetch({}, false, 429)
      await expect(kvList('groups:')).rejects.toBeInstanceOf(KvUnreachableError)
    })

    it('throws KvUnreachableError on network failure', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network down')))
      await expect(kvList('groups:')).rejects.toBeInstanceOf(KvUnreachableError)
    })
  })

  describe('kvMGet', () => {
    it('sends prefixed keys and returns values array', async () => {
      const val1 = { id: 'c1', text: 'quote1', author: 'א. ב', submittedAt: 1000 }
      const val2 = { id: 'c2', text: 'quote2', author: 'ג. ד', submittedAt: 2000 }
      const fetchMock = vi
        .fn()
        .mockResolvedValue({ ok: true, json: () => Promise.resolve({ values: [val1, val2] }) })
      vi.stubGlobal('fetch', fetchMock)

      const result = await kvMGet<typeof val1>(['guestCitations:c1', 'guestCitations:c2'])

      expect(result).toEqual([val1, val2])
      const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)
      expect(body.action).toBe('mget')
      expect(body.keys).toEqual(['testuser:guestCitations:c1', 'testuser:guestCitations:c2'])
      expect(body.username).toBe('testuser')
    })

    it('reads more than 100 keys in several requests, in order', async () => {
      const fetchMock = vi.fn((_url: string, init: RequestInit) => {
        const { keys } = JSON.parse(init.body as string) as { keys: string[] }
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ values: keys }) })
      })
      vi.stubGlobal('fetch', fetchMock)
      const keys = Array.from({ length: 230 }, (_, i) => `schedules:g1:${i}`)
      expect(await kvMGet(keys)).toEqual(keys.map((k) => `testuser:${k}`))
      expect(fetchMock).toHaveBeenCalledTimes(3)
    })

    it('returns all-null array when keys is empty', async () => {
      const fetchMock = vi.fn()
      vi.stubGlobal('fetch', fetchMock)

      const result = await kvMGet([])

      expect(result).toEqual([])
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('returns all-null array when username is null', async () => {
      const noUsernameStorage = createLocalStorageMock()
      vi.stubGlobal('localStorage', noUsernameStorage)
      const fetchMock = vi.fn()
      vi.stubGlobal('fetch', fetchMock)

      const result = await kvMGet(['guestCitations:c1'])

      expect(result).toEqual([null])
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('throws KvUnreachableError on an HTTP error', async () => {
      mockFetch({}, false)
      await expect(kvMGet(['guestCitations:c1'])).rejects.toBeInstanceOf(KvUnreachableError)
    })

    it('throws KvUnreachableError on network failure', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network down')))
      await expect(kvMGet(['guestCitations:c1'])).rejects.toBeInstanceOf(KvUnreachableError)
    })

    it('gives up after the given timeout when the body never arrives', async () => {
      vi.useFakeTimers()
      vi.stubGlobal(
        'fetch',
        vi.fn((_url: string, { signal }: RequestInit) =>
          Promise.resolve({
            ok: true,
            json: () =>
              new Promise((_resolve, reject) => {
                signal!.addEventListener('abort', () => reject(new Error('aborted')))
              }),
          }),
        ),
      )
      const failed = expect(kvMGet(['a'], 5_000)).rejects.toBeInstanceOf(KvUnreachableError)
      await vi.advanceTimersByTimeAsync(5_000)
      await failed
      vi.useRealTimers()
    })
  })

  describe('kvBatch', () => {
    const bodies = (fetchMock: ReturnType<typeof vi.fn>) =>
      fetchMock.mock.calls.map(
        ([, init]) =>
          JSON.parse((init as RequestInit).body as string) as {
            set: Record<string, unknown>
            del: string[]
          },
      )
    const answer = (status: number, body: unknown = {}) => {
      const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }))
      vi.stubGlobal('fetch', fetchMock)
      return fetchMock
    }
    const text = (kilobytes: number) => 'א'.repeat(kilobytes * 500)

    it('sends writes and deletions in one call, under the username', async () => {
      const fetchMock = answer(200)
      const sent = await kvBatch([
        ['groups:g1', { id: 'g1' }],
        ['groups:g2', undefined],
      ])
      expect(sent).toEqual({ count: 2, result: 'done' })
      expect(bodies(fetchMock)).toEqual([
        {
          action: 'batch',
          username: 'testuser',
          set: { 'testuser:groups:g1': { id: 'g1' } },
          del: ['testuser:groups:g2'],
        },
      ])
    })

    it('takes only what fits under 64 KB, counted in bytes, and a larger item alone', async () => {
      const fetchMock = answer(200)
      const medium = { t: text(25) }
      expect((await kvBatch([['a', medium], ['b', medium], ['c', medium]])).count).toBe(2) // prettier-ignore
      expect((await kvBatch([['a', medium], ['b', { t: text(70) }]])).count).toBe(1) // prettier-ignore
      expect((await kvBatch([['b', { t: text(70) }], ['c', medium]])).count).toBe(1) // prettier-ignore
      const first = JSON.stringify(bodies(fetchMock)[0])
      expect(new TextEncoder().encode(first).length).toBeLessThan(65_536)
    })

    it('takes 500 keys at most', async () => {
      answer(200)
      const many = Array.from({ length: 600 }, (_, i) => [`k${i}`, undefined] as const)
      expect((await kvBatch(many)).count).toBe(500)
    })

    it('with the backup off still deletes, and counts the writes as done', async () => {
      localStorage.setItem('noBackup', '1')
      const fetchMock = answer(200)
      expect(await kvBatch([['a', {}]])).toEqual({ count: 1, result: 'done' })
      expect(fetchMock).not.toHaveBeenCalled()
      expect(await kvBatch([['a', {}], ['b', undefined]])).toEqual({ count: 2, result: 'done' }) // prettier-ignore
      expect(bodies(fetchMock)[0]).toMatchObject({ set: {}, del: ['testuser:b'] })
    })

    it.each([
      ['a refusal of the call', 400, { error: 'Invalid username' }, 2, 'refused'],
      [
        'an action the server does not know yet',
        400,
        { error: 'Unknown action' },
        1,
        'unreachable',
      ],
      ['one item that is too large', 413, { error: 'Payload too large' }, 1, 'refused'],
      ['several that are too large together', 413, {}, 2, 'unreachable'],
      ['the rate limit', 429, { error: 'Too many requests' }, 2, 'unreachable'],
    ])('tells %s', async (_what, status, body, count, result) => {
      answer(status, body)
      const changes = [['a', {}], ['b', {}]].slice(0, count) as [string, unknown][] // prettier-ignore
      expect(await kvBatch(changes)).toEqual({ count, result })
    })

    it('sends nothing without a username', async () => {
      vi.stubGlobal('localStorage', createLocalStorageMock())
      const fetchMock = answer(200)
      expect(await kvBatch([['a', {}]])).toEqual({ count: 1, result: 'unreachable' })
      expect(fetchMock).not.toHaveBeenCalled()
    })
  })

  describe('kvDelAll', () => {
    it('deletes every key the server lists under the prefix', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ keys: ['testuser:statistics:a', 'testuser:statistics:b'] }),
      })
      vi.stubGlobal('fetch', fetchMock)

      await kvDelAll('statistics:')

      const bodies = fetchMock.mock.calls.map(
        ([, init]) => JSON.parse((init as RequestInit).body as string) as unknown,
      )
      expect(bodies).toEqual([
        { action: 'list', prefix: 'testuser:statistics:', username: 'testuser' },
        {
          action: 'batch',
          username: 'testuser',
          set: {},
          del: ['testuser:statistics:a', 'testuser:statistics:b'],
        },
      ])
    })

    it('throws KvUnreachableError when a key could not be deleted', async () => {
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValueOnce({
            ok: true,
            json: () => Promise.resolve({ keys: ['testuser:statistics:a'] }),
          })
          .mockResolvedValue({ ok: false, status: 429 }),
      )
      await expect(kvDelAll('statistics:')).rejects.toBeInstanceOf(KvUnreachableError)
    })

    it('does nothing without a username', async () => {
      vi.stubGlobal('localStorage', createLocalStorageMock())
      const fetchMock = vi.fn()
      vi.stubGlobal('fetch', fetchMock)
      await kvDelAll('statistics:')
      expect(fetchMock).not.toHaveBeenCalled()
    })
  })

  describe('kvGroupLeave', () => {
    it('returns ok on success', async () => {
      mockFetch({ ok: true })
      const result = await kvGroupLeave('grp_test')
      expect(result).toBe('ok')
    })

    it('returns error on HTTP error', async () => {
      mockFetch({}, false)
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const result = await kvGroupLeave('grp_test')
      expect(result).toBe('error')
    })

    it('returns error when username is null', async () => {
      const noUsernameStorage = createLocalStorageMock()
      vi.stubGlobal('localStorage', noUsernameStorage)
      const result = await kvGroupLeave('grp_test')
      expect(result).toBe('error')
    })
  })

  describe('kvGroupGetMembers', () => {
    it('returns members array on success', async () => {
      mockFetch({ members: ['alice', 'bob'] })
      const result = await kvGroupGetMembers('grp_test')
      expect(result).toEqual(['alice', 'bob'])
    })

    it('returns null when the server refuses', async () => {
      mockFetch({}, false, 404)
      expect(await kvGroupGetMembers('grp_test')).toBeNull()
    })

    it.each([429, 500])('throws KvUnreachableError on HTTP %i', async (status) => {
      mockFetch({}, false, status)
      await expect(kvGroupGetMembers('grp_test')).rejects.toBeInstanceOf(KvUnreachableError)
    })

    it('returns null when username is null', async () => {
      const noUsernameStorage = createLocalStorageMock()
      vi.stubGlobal('localStorage', noUsernameStorage)
      const result = await kvGroupGetMembers('grp_test')
      expect(result).toBeNull()
    })
  })

  describe('kvListGuestCitationsLatest', () => {
    it('returns submissions sorted by submittedAt descending (newest first)', async () => {
      const sub1 = { id: 'id1', text: 'quote1', author: 'א. בן', submittedAt: 1000 }
      const sub2 = { id: 'id2', text: 'quote2', author: 'ב. גד', submittedAt: 2000 }
      const sub3 = { id: 'id3', text: 'quote3', author: 'ג. דר', submittedAt: 1500 }
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ citations: [sub2, sub3, sub1] }),
      })
      vi.stubGlobal('fetch', fetchMock)

      const result = await kvListGuestCitationsLatest(5)

      expect(result).toEqual([sub2, sub3, sub1])
      const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)
      expect(body.action).toBe('listGuestCitations')
      expect(body.limit).toBe(5)
    })

    it('returns limited number of submissions (default limit 5)', async () => {
      const submissions = Array.from({ length: 10 }, (_, i) => ({
        id: `id${i}`,
        text: `quote${i}`,
        author: `author${i}`,
        submittedAt: 10000 - i * 1000,
      }))
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ citations: submissions.slice(0, 5) }),
      })
      vi.stubGlobal('fetch', fetchMock)

      const result = await kvListGuestCitationsLatest()

      expect(result).toHaveLength(5)
      const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)
      expect(body.limit).toBe(5)
    })

    it('returns custom limit when provided', async () => {
      const submissions = Array.from({ length: 3 }, (_, i) => ({
        id: `id${i}`,
        text: `quote${i}`,
        author: `author${i}`,
        submittedAt: 3000 - i * 1000,
      }))
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ citations: submissions }),
      })
      vi.stubGlobal('fetch', fetchMock)

      const result = await kvListGuestCitationsLatest(3)

      expect(result).toEqual(submissions)
      const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)
      expect(body.limit).toBe(3)
    })

    it('returns empty array when username is null', async () => {
      const noUsernameStorage = createLocalStorageMock()
      vi.stubGlobal('localStorage', noUsernameStorage)
      const fetchMock = vi.fn()
      vi.stubGlobal('fetch', fetchMock)

      const result = await kvListGuestCitationsLatest(5)

      expect(result).toEqual([])
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('throws KvUnreachableError on fetch error', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network down')))
      await expect(kvListGuestCitationsLatest(5)).rejects.toBeInstanceOf(KvUnreachableError)
    })
  })

  describe('kvGetBackupSuspension', () => {
    it('uses checkBackupSuspension action, not get', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue({ ok: true, json: () => Promise.resolve({ suspended: false }) })
      vi.stubGlobal('fetch', fetchMock)

      await kvGetBackupSuspension()

      const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)
      expect(body.action).toBe('checkBackupSuspension')
      expect(body.username).toBe('testuser')
    })

    it('returns suspendedUntil when server says suspended: true', async () => {
      const ts = Date.now() + 12 * 60 * 60 * 1000
      mockFetch({ suspended: true, suspendedUntil: ts })
      const result = await kvGetBackupSuspension()
      expect(result).toBe(ts)
    })

    it('returns null when server says suspended: false', async () => {
      mockFetch({ suspended: false })
      const result = await kvGetBackupSuspension()
      expect(result).toBeNull()
    })

    it('SECURITY: returns active suspension even when client Date.now() is spoofed to MAX_SAFE_INTEGER', async () => {
      const ts = Date.now() + 12 * 60 * 60 * 1000
      mockFetch({ suspended: true, suspendedUntil: ts })
      // Simulate a user overriding Date.now to bypass the old client-side check
      vi.spyOn(Date, 'now').mockReturnValue(Number.MAX_SAFE_INTEGER)

      const result = await kvGetBackupSuspension()

      // Server said suspended: true — client must honor it regardless of local Date.now()
      expect(result).toBe(ts)
    })

    it('SECURITY: returns null when server says not suspended, even when client Date.now() is spoofed to 0', async () => {
      mockFetch({ suspended: false })
      vi.spyOn(Date, 'now').mockReturnValue(0)

      const result = await kvGetBackupSuspension()

      expect(result).toBeNull()
    })

    it('returns null on HTTP error', async () => {
      mockFetch({}, false)
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const result = await kvGetBackupSuspension()
      expect(result).toBeNull()
    })

    it('returns null when username is null', async () => {
      const noUsernameStorage = createLocalStorageMock()
      vi.stubGlobal('localStorage', noUsernameStorage)
      const fetchMock = vi.fn()
      vi.stubGlobal('fetch', fetchMock)

      const result = await kvGetBackupSuspension()

      expect(result).toBeNull()
      expect(fetchMock).not.toHaveBeenCalled()
    })
  })
})
