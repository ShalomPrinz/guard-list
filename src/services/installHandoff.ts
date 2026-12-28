import { getOrCreateDeviceId, getUsername, isValidUsername, setDeviceId } from './userStorage'

// An app added to an iPhone's Home Screen starts with empty storage of its own, but iOS copies
// Safari's cookies into it once, when it is added. So one cookie carries the identity across.
const COOKIE = 'installHandoff'
/** Safari keeps a cookie written by script no longer than this; every start writes it again. */
const MAX_AGE_S = 7 * 24 * 60 * 60

/** Only Apple's browsers define it: false in a tab, true in an app added from one. */
function standalone(): boolean | undefined {
  return (navigator as Navigator & { standalone?: boolean }).standalone
}

export function isInstalledFromSafari(): boolean {
  return standalone() === true
}

function writeCookie(value: string, maxAge: number): void {
  document.cookie = `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`
}

/** In a Safari tab: leaves this phone's username and device id for an app added from it. */
export function offerIdentity(): void {
  const username = getUsername()
  if (standalone() !== false || username === null) return
  const identity = JSON.stringify({ username, deviceId: getOrCreateDeviceId() })
  writeCookie(encodeURIComponent(identity), MAX_AGE_S)
}

/** In a new installed app: takes Safari's device id, and returns the username to claim with it. */
export function takeIdentity(): string | null {
  if (!isInstalledFromSafari() || getUsername() !== null) return null
  const raw = document.cookie.split('; ').find((c) => c.startsWith(`${COOKIE}=`))
  if (!raw) return null
  try {
    const { username, deviceId } = JSON.parse(decodeURIComponent(raw.slice(COOKIE.length + 1))) as {
      username?: unknown
      deviceId?: unknown
    }
    if (typeof username !== 'string' || !isValidUsername(username)) return null
    if (typeof deviceId !== 'string' || !deviceId) return null
    setDeviceId(deviceId)
    return username
  } catch {
    return null
  }
}

/** Once the installed app has a username of its own, the copy it was handed is of no use. */
export function forgetHandedIdentity(): void {
  if (isInstalledFromSafari()) writeCookie('', 0)
}
