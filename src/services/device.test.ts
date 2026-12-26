import { describe, it, expect, vi } from 'vitest'

vi.mock('./cloudStorage', () => ({
  kvGetRaw: vi.fn().mockResolvedValue('dev1'),
  kvSetRaw: vi.fn().mockResolvedValue(undefined),
  kvDeviceClaim: vi.fn().mockResolvedValue('connected'),
}))

import * as kv from './cloudStorage'
import { claimUsername, readDeviceRegistration, registerDevice } from './device'

describe('device service', () => {
  it('reads and writes the device:{username} key', async () => {
    expect(await readDeviceRegistration('dan')).toBe('dev1')
    expect(kv.kvGetRaw).toHaveBeenCalledWith('device:dan')
    await registerDevice('dan', 'dev2')
    expect(kv.kvSetRaw).toHaveBeenCalledWith('device:dan', 'dev2')
  })

  it('claims the normalized username', async () => {
    expect(await claimUsername(' Dan ', 'dev1', true)).toBe('connected')
    expect(kv.kvDeviceClaim).toHaveBeenCalledWith('dan', 'dev1', true)
  })
})
