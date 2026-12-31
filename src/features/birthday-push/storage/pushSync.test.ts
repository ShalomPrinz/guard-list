import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../services/birthdayPush', () => ({
  getPushKey: vi.fn(),
  savePushPhone: vi.fn(),
  removePushPhone: vi.fn(),
}))
vi.mock('../../../shared/logic/busy', () => ({ visiblyBusy: <T>(work: Promise<T>) => work }))

import { getPushKey, removePushPhone, savePushPhone } from '../../../services/birthdayPush'
import type { Member } from '../../../shared/types'
import { updateGroup, upsertGroup } from '../../groups/storage/groups'
import { getBirthdayPush, parseBirthdayPush, saveBirthdayPush } from './birthdayPush'
import { getSwitching, syncBirthdayPush, turnOffBirthdayPush, turnOnBirthdayPush } from './pushSync'

const DAY = 24 * 60 * 60 * 1000
const KEY = 'AQID' // bytes 1, 2, 3
const key = vi.mocked(getPushKey)
const save = vi.mocked(savePushPhone)
const remove = vi.mocked(removePushPhone)

interface FakeSubscription {
  endpoint: string
  options: { applicationServerKey: ArrayBuffer }
  toJSON: () => { endpoint: string }
  unsubscribe: () => Promise<boolean>
}

/** One phone's browser: its permission and its one subscription. */
const phone = {
  permission: 'default' as NotificationPermission,
  answer: 'granted' as NotificationPermission,
  subscription: null as FakeSubscription | null,
  made: 0,
  subscribeFails: false,
}

const pushManager = {
  getSubscription: () => Promise.resolve(phone.subscription),
  subscribe: vi.fn(({ applicationServerKey }: { applicationServerKey: string }) => {
    if (phone.subscribeFails) return Promise.reject(new DOMException('no', 'AbortError'))
    const endpoint = `E${++phone.made}`
    const bytes = Uint8Array.from(atob(applicationServerKey), (c) => c.charCodeAt(0))
    phone.subscription = {
      endpoint,
      options: { applicationServerKey: bytes.buffer },
      toJSON: () => ({ endpoint }),
      unsubscribe: () => {
        phone.subscription = null
        return Promise.resolve(true)
      },
    }
    return Promise.resolve(phone.subscription)
  }),
}
const registration = { pushManager }
const register = vi.fn().mockResolvedValue(registration)

const dana: Member = {
  id: 'm1',
  name: 'דנה',
  availability: 'base',
  details: { birthday: { day: 1, month: 1, year: 2000 } },
}
const danaSent = { groupId: 'g1', memberId: 'm1', name: 'דנה', day: 1, month: 1 }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-31T10:00:00') })
  Object.assign(phone, {
    permission: 'default',
    answer: 'granted',
    subscription: null,
    made: 0,
    subscribeFails: false,
  })
  vi.clearAllMocks()
  key.mockReset().mockResolvedValue(KEY)
  save.mockReset().mockResolvedValue()
  remove.mockReset().mockResolvedValue()
  vi.stubGlobal('Notification', {
    get permission() {
      return phone.permission
    },
    requestPermission: () => {
      phone.permission = phone.answer
      return Promise.resolve(phone.answer)
    },
  })
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      register,
      ready: Promise.resolve(registration),
      getRegistration: () => Promise.resolve(registration),
    },
  })
  upsertGroup({ id: 'g1', name: 'צוות', members: [dana], createdAt: '' })
})
afterEach(() => {
  Reflect.deleteProperty(navigator, 'serviceWorker')
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const removeDana = () => updateGroup('g1', (g) => ({ ...g, members: [] }))

describe('switching on', () => {
  it('registers the worker, subscribes to the server key and sends the birthdays', async () => {
    const result = turnOnBirthdayPush()
    expect(getSwitching()).toBe('on')
    expect(await result).toBe('on')
    expect(getSwitching()).toBeNull()
    expect(register).toHaveBeenCalledWith('/push-worker.js')
    expect(pushManager.subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: KEY,
    })
    expect(save).toHaveBeenCalledWith({ endpoint: 'E1' }, [danaSent], false)
    expect(getBirthdayPush()).toMatchObject({ on: true, endpoint: 'E1' })
  })

  it.each([
    ['denied', 'blocked'],
    ['default', 'notAllowed'],
  ] as const)('stays off when the permission is %s', async (answer, result) => {
    phone.answer = answer
    expect(await turnOnBirthdayPush()).toBe(result)
    expect(getBirthdayPush()).toBeNull()
    expect(key).not.toHaveBeenCalled()
  })

  it('stays off with no connection, or when the browser refuses', async () => {
    key.mockRejectedValueOnce(new Error())
    expect(await turnOnBirthdayPush()).toBe('unreachable')
    phone.subscribeFails = true
    expect(await turnOnBirthdayPush()).toBe('failed')
    expect(getBirthdayPush()).toBeNull()
  })

  it('when the last answer is lost, ends the subscription and has the server forget the phone later', async () => {
    save.mockRejectedValueOnce(new Error())
    expect(await turnOnBirthdayPush()).toBe('unreachable')
    expect(phone.subscription).toBeNull()
    expect(getBirthdayPush()).toEqual({ on: false, endpoint: 'E1' })
    await syncBirthdayPush()
    expect(remove).toHaveBeenCalledWith('E1')
    expect(getBirthdayPush()).toBeNull()
  })
})

describe('switching off', () => {
  beforeEach(() => turnOnBirthdayPush())

  it('ends the subscription and removes the phone from the server', async () => {
    await turnOffBirthdayPush()
    expect(phone.subscription).toBeNull()
    expect(remove).toHaveBeenCalledWith('E1')
    expect(getBirthdayPush()).toBeNull()
  })

  it('with no connection ends it here, and finishes the removal at a later sync', async () => {
    remove.mockRejectedValueOnce(new Error())
    await turnOffBirthdayPush()
    expect(phone.subscription).toBeNull()
    expect(getBirthdayPush()).toEqual({ on: false, endpoint: 'E1' })
    await syncBirthdayPush()
    expect(getBirthdayPush()).toBeNull()
    expect(save).toHaveBeenCalledTimes(1)
  })
})

describe('keeping the list current', () => {
  beforeEach(async () => {
    await turnOnBirthdayPush()
    save.mockClear()
    key.mockClear()
  })

  it('sends only when the birthdays changed', async () => {
    updateGroup('g1', (g) => ({ ...g, name: 'שם אחר' }))
    await syncBirthdayPush()
    expect(save).not.toHaveBeenCalled()

    removeDana()
    await syncBirthdayPush(true)
    expect(save).toHaveBeenCalledWith({ endpoint: 'E1' }, [], true)
    await syncBirthdayPush()
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('tries again after no answer', async () => {
    removeDana()
    save.mockRejectedValueOnce(new Error())
    await syncBirthdayPush()
    expect(getBirthdayPush()?.on).toBe(true)
    await syncBirthdayPush()
    expect(save).toHaveBeenCalledTimes(2)
  })

  it('sends again after a week, with a new subscription if the server key changed', async () => {
    vi.setSystemTime(Date.now() + 6 * DAY)
    await syncBirthdayPush()
    expect(save).not.toHaveBeenCalled()

    vi.setSystemTime(Date.now() + 2 * DAY)
    await syncBirthdayPush()
    expect(save).toHaveBeenLastCalledWith({ endpoint: 'E1' }, [danaSent], false)

    vi.setSystemTime(Date.now() + 8 * DAY)
    key.mockResolvedValue('BAUG')
    await syncBirthdayPush()
    expect(save).toHaveBeenLastCalledWith({ endpoint: 'E2' }, [danaSent], false)
    expect(getBirthdayPush()?.endpoint).toBe('E2')
  })

  it('subscribes again when the browser dropped the subscription', async () => {
    phone.subscription = null
    await syncBirthdayPush()
    expect(save).toHaveBeenCalledWith({ endpoint: 'E2' }, [danaSent], false)
  })

  it.each(['denied', 'default'] as const)(
    'switches off once the permission was taken away (%s)',
    async (permission) => {
      phone.permission = permission
      phone.subscription = null
      await syncBirthdayPush()
      expect(remove).toHaveBeenCalledWith('E1')
      expect(getBirthdayPush()).toBeNull()
    },
  )
})

describe('the saved state', () => {
  it('reads anything broken as off', () => {
    for (const raw of [null, '', '{', 'null', '{"on":true}'])
      expect(parseBirthdayPush(raw)).toBeNull()
  })

  it('does nothing on a phone that never switched it on', async () => {
    saveBirthdayPush(null)
    await syncBirthdayPush()
    expect(save).not.toHaveBeenCalled()
    expect(remove).not.toHaveBeenCalled()
  })
})
