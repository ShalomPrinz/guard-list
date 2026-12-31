import { afterEach, describe, expect, it, vi } from 'vitest'
import { pushSupport } from './support'

function browser({ push = true, standalone, touch = 5 }: Partial<Record<string, unknown>>) {
  const define = (target: object, key: string, value: unknown) =>
    Object.defineProperty(target, key, { value, configurable: true })
  define(navigator, 'maxTouchPoints', touch)
  if (standalone !== undefined) define(navigator, 'standalone', standalone)
  if (!push) return
  define(navigator, 'serviceWorker', {})
  vi.stubGlobal('PushManager', class {})
  vi.stubGlobal('Notification', class {})
}

afterEach(() => {
  vi.unstubAllGlobals()
  for (const key of ['maxTouchPoints', 'standalone', 'serviceWorker'])
    Reflect.deleteProperty(navigator, key)
})

describe('pushSupport', () => {
  it.each([
    ['Chrome on Android', {}, 'supported'],
    ['an app inside another app', { push: false }, 'unsupported'],
    ['Safari on an iPhone', { push: false, standalone: false }, 'iphoneTab'],
    ['the app on an iPhone', { standalone: true }, 'supported'],
    ['the app on an iPhone before iOS 16.4', { push: false, standalone: true }, 'oldIphone'],
    ['Safari on a Mac', { standalone: false, touch: 0 }, 'supported'],
  ])('%s', (_, options, expected) => {
    browser(options)
    expect(pushSupport()).toBe(expected)
  })
})
