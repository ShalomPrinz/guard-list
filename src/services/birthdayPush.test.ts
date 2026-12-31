import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.unmock('./cloudStorage')

import { getPushKey, removePushPhone, savePushPhone } from './birthdayPush'
import { KvUnreachableError } from './cloudStorage'

const fetchMock = vi.fn()
const lastCall = () => fetchMock.mock.calls[0][1] as RequestInit
const answer = (body: unknown, status = 200) =>
  fetchMock.mockResolvedValue({
    ok: status === 200,
    status,
    json: () => Promise.resolve(body),
  })

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('birthday push calls', () => {
  it('ask for the key, with no username', async () => {
    answer({ publicKey: 'KEY' })
    expect(await getPushKey()).toBe('KEY')
    expect(JSON.parse(lastCall().body as string)).toEqual({ action: 'birthdayPushKey' })
  })

  it('send the phone and its birthdays, outliving the page when asked to', async () => {
    answer({ ok: true })
    await savePushPhone({ endpoint: 'E' }, [], true)
    expect(JSON.parse(lastCall().body as string)).toEqual({
      action: 'birthdayPushSave',
      subscription: { endpoint: 'E' },
      birthdays: [],
    })
    expect(lastCall().keepalive).toBe(true)
  })

  it.each([400, 429, 500])('throw on %s', async (status) => {
    answer({ error: 'no' }, status)
    await expect(removePushPhone('E')).rejects.toBeInstanceOf(KvUnreachableError)
  })
})
