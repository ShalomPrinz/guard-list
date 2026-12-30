import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getPhoneKey, getShares, putShare } from '../features/shared-group/storage/shares'
import type { GroupShare } from '../shared/types'
import { createLocalStorageMock } from '../shared/testing/localStorageMock'
import {
  forgetHandedIdentity,
  isInstalledApp,
  isInstalledFromSafari,
  isPhoneBrowser,
  isSafariTab,
  offerIdentity,
  takeIdentity,
  takeShares,
} from './installHandoff'
import { getOrCreateDeviceId, getUsername, setUsername } from './userStorage'

let jar: Map<string, string>
let written: string[]

/** One phone's cookies, shared by its Safari and the app added from it. */
beforeEach(() => {
  jar = new Map()
  written = []
  vi.spyOn(document, 'cookie', 'get').mockImplementation(() =>
    [...jar].map(([k, v]) => `${k}=${v}`).join('; '),
  )
  vi.spyOn(document, 'cookie', 'set').mockImplementation((cookie) => {
    written.push(cookie)
    const [pair, ...attributes] = cookie.split('; ')
    const at = pair.indexOf('=')
    if (attributes.includes('Max-Age=0')) jar.delete(pair.slice(0, at))
    else jar.set(pair.slice(0, at), pair.slice(at + 1))
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'standalone')
})

function openedAs(standalone: boolean | undefined) {
  if (standalone === undefined) Reflect.deleteProperty(navigator, 'standalone')
  else Object.defineProperty(navigator, 'standalone', { value: standalone, configurable: true })
}

/** Signs in on a Safari tab, then opens the app added from it; returns Safari's device id. */
function addToHomeScreen(username: string): string {
  openedAs(false)
  setUsername(username)
  offerIdentity()
  const deviceId = getOrCreateDeviceId()
  vi.stubGlobal('localStorage', createLocalStorageMock())
  openedAs(true)
  return deviceId
}

describe('install handoff', () => {
  it('hands the username and the device id to the installed app', () => {
    jar.set('other', 'x')
    const deviceId = addToHomeScreen('דנה; כהן=1')
    expect(isInstalledFromSafari()).toBe(true)
    expect(takeIdentity()).toBe('דנה; כהן=1')
    expect(getOrCreateDeviceId()).toBe(deviceId)
    expect(getUsername()).toBeNull()
  })

  it('writes a cookie that ends within a week and goes over https alone', () => {
    addToHomeScreen('dana')
    expect(written[0]).toContain('Max-Age=604800')
    expect(written[0]).toContain('Secure')
  })

  it('offers nothing without a username, or outside a Safari tab', () => {
    openedAs(false)
    offerIdentity()
    setUsername('dana')
    openedAs(undefined)
    offerIdentity()
    openedAs(true)
    offerIdentity()
    expect(written).toEqual([])
  })

  it('takes nothing outside the installed app, or once it has a username', () => {
    addToHomeScreen('dana')
    for (const elsewhere of [false, undefined]) {
      openedAs(elsewhere)
      expect(takeIdentity()).toBeNull()
    }
    openedAs(true)
    setUsername('noa')
    expect(takeIdentity()).toBeNull()
  })

  it.each([
    ['no cookie', null],
    ['broken text', '%E0%'],
    ['not json', 'dana'],
    ['json null', 'null'],
    ['a bad username', encodeURIComponent('{"username":"a*b","deviceId":"d"}')],
    ['no device id', encodeURIComponent('{"username":"dana"}')],
  ])('takes nothing from %s', (_, value) => {
    openedAs(true)
    if (value !== null) jar.set('installHandoff', value)
    expect(takeIdentity()).toBeNull()
    expect(localStorage.getItem('device_id')).toBeNull()
  })

  const share = (more: Partial<GroupShare> = {}): GroupShare => ({
    shareId: crypto.randomUUID().padEnd(43, 'x'),
    joined: true,
    rev: 7,
    people: ['dana', 'avi'],
    pending: { 'note:m1': { at: 1 } },
    places: {},
    uncounted: [],
    ...more,
  })

  it('hands over what opens the shared groups, to be read whole there', () => {
    const [joined, started] = [share(), share({ joined: false })]
    putShare('g1', joined, localStorage)
    putShare('g2', started, localStorage)
    putShare('g3', share({ left: true }), localStorage)
    putShare('g4', share({ out: true }), localStorage)
    putShare('g5', share({ creating: true }), localStorage)
    const key = getPhoneKey()
    addToHomeScreen('dana')
    expect(getShares()).toEqual({})
    takeShares()
    const fresh = { rev: 0, people: [], pending: {}, places: {}, uncounted: [] }
    expect(getShares()).toEqual({
      g1: { shareId: joined.shareId, joined: true, ...fresh },
      g2: { shareId: started.shareId, joined: false, ...fresh },
    })
    expect(getPhoneKey()).toBe(key)
  })

  it('hands over the identity also when the groups are too many for a cookie', () => {
    for (let i = 0; i < 60; i++) putShare(crypto.randomUUID(), share(), localStorage)
    addToHomeScreen('דנה')
    expect(written[0].length).toBeLessThan(4096)
    expect(takeIdentity()).toBe('דנה')
    takeShares()
    expect(Object.keys(getShares()).length).toBeGreaterThan(20)
  })

  it('makes no key for a phone that shares nothing', () => {
    addToHomeScreen('dana')
    expect(written[0]).not.toContain('phoneKey')
    takeShares()
    expect(localStorage.getItem('share:phoneKey')).toBeNull()
  })

  it('tells where the app is open', () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList)
    openedAs(true)
    expect([isInstalledApp(), isSafariTab(), isPhoneBrowser()]).toEqual([true, false, false])
    openedAs(false)
    expect([isInstalledApp(), isSafariTab(), isPhoneBrowser()]).toEqual([false, true, true])
    openedAs(undefined)
    expect([isInstalledApp(), isSafariTab(), isPhoneBrowser()]).toEqual([false, false, false])
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 15)')
    expect(isPhoneBrowser()).toBe(true)
  })

  it('forgets the identity in the installed app, and keeps it in Safari', () => {
    addToHomeScreen('dana')
    openedAs(false)
    forgetHandedIdentity()
    expect(jar.size).toBe(1)
    openedAs(true)
    forgetHandedIdentity()
    expect(jar.size).toBe(0)
  })
})
