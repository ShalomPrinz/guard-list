import { describe, it, expect, vi } from 'vitest'

vi.mock('./cloudStorage', () => ({
  kvGetRaw: vi.fn().mockResolvedValue('dev1'),
  kvSetRaw: vi.fn().mockResolvedValue(undefined),
}))

import * as kv from './cloudStorage'
import { readDeviceRegistration, registerDevice } from './device'

describe('device service', () => {
  it('reads and writes the device:{username} key', async () => {
    expect(await readDeviceRegistration('dan')).toBe('dev1')
    expect(kv.kvGetRaw).toHaveBeenCalledWith('device:dan')
    await registerDevice('dan', 'dev2')
    expect(kv.kvSetRaw).toHaveBeenCalledWith('device:dan', 'dev2')
  })
})
