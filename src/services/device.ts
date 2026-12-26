import { kvDeviceClaim, kvGetRaw, kvSetRaw, type DeviceClaim } from './cloudStorage'

/** Device registration: one device id per username, stored under an unscoped key. */

export function readDeviceRegistration(username: string): Promise<string | null> {
  return kvGetRaw<string>(`device:${username}`)
}

export function registerDevice(username: string, deviceId: string): Promise<void> {
  return kvSetRaw(`device:${username}`, deviceId)
}

/** Asks the server for the username on this device; throws KvUnreachableError with no answer. */
export function claimUsername(
  username: string,
  deviceId: string,
  move: boolean,
): Promise<DeviceClaim> {
  return kvDeviceClaim(username.trim().toLowerCase(), deviceId, move)
}
