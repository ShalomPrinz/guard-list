import { getPhoneKey, getShares, putHandedShares } from '../features/shared-group/storage/shares'
import { getOrCreateDeviceId, getUsername, isValidUsername, setDeviceId } from './userStorage'

// An app added to an iPhone's Home Screen starts with empty storage of its own, but iOS copies
// Safari's cookies into it once, when it is added. So one cookie carries the identity across.
const COOKIE = 'installHandoff'
/** Safari keeps a cookie written by script no longer than this; every start writes it again. */
const MAX_AGE_S = 7 * 24 * 60 * 60
/** Browsers drop a cookie over 4096 bytes whole; a shared group takes about 130. */
const MAX_VALUE_LENGTH = 3900

interface Handoff {
  username?: unknown
  deviceId?: unknown
  /** This phone's key and the groups it opens: `[groupId, shareId, came by a link]`. */
  phoneKey?: unknown
  groups?: unknown
}

/** Only Apple's browsers define it: false in a tab, true in an app added from one. */
function standalone(): boolean | undefined {
  return (navigator as Navigator & { standalone?: boolean }).standalone
}

export function isInstalledFromSafari(): boolean {
  return standalone() === true
}

/** Whether this is the installed app rather than a browser tab, which is where a link opens. */
export function isInstalledApp(): boolean {
  return isInstalledFromSafari() || window.matchMedia('(display-mode: standalone)').matches
}

/** A tab on an iPhone, whose installed app has storage of its own and can't be opened by a link. */
export function isSafariTab(): boolean {
  return standalone() === false
}

/** A phone's browser with no username: its owner may have one in the installed app, which must not move here. */
export function isPhoneBrowser(): boolean {
  return !isInstalledApp() && (isSafariTab() || /Android/.test(navigator.userAgent))
}

function writeCookie(value: string, maxAge: number): void {
  document.cookie = `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`
}

function readCookie(): Handoff | null {
  const raw = document.cookie.split('; ').find((c) => c.startsWith(`${COOKIE}=`))
  if (!raw) return null
  try {
    return JSON.parse(decodeURIComponent(raw.slice(COOKIE.length + 1))) as Handoff | null
  } catch {
    return null
  }
}

/**
 * In a Safari tab: leaves this phone's username and device id for an app added from it, with what opens
 * its shared groups, as a username alone doesn't.
 */
export function offerIdentity(): void {
  const username = getUsername()
  if (standalone() !== false || username === null) return
  const groups = Object.entries(getShares())
    .filter(([, share]) => !share.left && !share.out && !share.creating)
    .map(([groupId, { shareId, joined }]) => [groupId, shareId, joined])
  const encode = () =>
    encodeURIComponent(
      JSON.stringify({
        username,
        deviceId: getOrCreateDeviceId(),
        ...(groups.length > 0 && { phoneKey: getPhoneKey(), groups }),
      }),
    )
  while (groups.length > 0 && encode().length > MAX_VALUE_LENGTH) groups.pop()
  writeCookie(encode(), MAX_AGE_S)
}

/** In a new installed app: takes Safari's device id, and returns the username to claim with it. */
export function takeIdentity(): string | null {
  if (!isInstalledFromSafari() || getUsername() !== null) return null
  const { username, deviceId } = readCookie() ?? {}
  if (typeof username !== 'string' || !isValidUsername(username)) return null
  if (typeof deviceId !== 'string' || !deviceId) return null
  setDeviceId(deviceId)
  return username
}

/** Once the handed username is this app's: takes the shared groups, which the first sync then brings. */
export function takeShares(): void {
  const { phoneKey, groups } = readCookie() ?? {}
  if (typeof phoneKey !== 'string' || !Array.isArray(groups)) return
  putHandedShares(
    phoneKey,
    (groups as unknown[]).filter(
      (g): g is [string, string, boolean] =>
        Array.isArray(g) && typeof g[0] === 'string' && typeof g[1] === 'string',
    ),
  )
}

/** Once the installed app has a username of its own, the copy it was handed is of no use. */
export function forgetHandedIdentity(): void {
  if (isInstalledFromSafari()) writeCookie('', 0)
}
