import { kvGetRaw, kvSetRaw } from './cloudStorage'

/** Device registration: one device id per username, stored under an unscoped key. */

export function readDeviceRegistration(username: string): Promise<string | null> {
  return kvGetRaw<string>(`device:${username}`)
}

export function registerDevice(username: string, deviceId: string): Promise<void> {
  return kvSetRaw(`device:${username}`, deviceId)
}
