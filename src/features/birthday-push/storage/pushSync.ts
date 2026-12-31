import { getPushKey, removePushPhone, savePushPhone } from '../../../services/birthdayPush'
import { visiblyBusy } from '../../../shared/logic/busy'
import { localToday } from '../../../shared/logic/formatting'
import { notifyStorageChange } from '../../../shared/store/store'
import { getGroups } from '../../groups/storage/groups'
import { birthdaysToSend } from '../logic/pushList'
import { getBirthdayPush, saveBirthdayPush } from './birthdayPush'

/** A push service that never answers would leave the switch on its way for good. */
const SUBSCRIBE_TIMEOUT_MS = 20_000
const WORKER_URL = '/push-worker.js'
/** The server drops a phone whose subscription ended and can't tell it, so the list is sent again. */
const SEND_AGAIN_AFTER_MS = 7 * 24 * 60 * 60 * 1000

export type TurnOnResult = 'on' | 'blocked' | 'notAllowed' | 'unreachable' | 'failed'
export type Switching = 'on' | 'off' | null

let switching: Switching = null
let queue: Promise<unknown> = Promise.resolve()

/** One operation at a time, so that switching off never meets a send halfway. */
function enqueue<T>(operation: () => Promise<T>): Promise<T> {
  const result = queue.then(operation)
  queue = result.catch(() => undefined)
  return result
}

/** What the switch is on its way to; kept here, so it still shows after leaving the screen and coming back. */
export function getSwitching(): Switching {
  return switching
}

async function whileSwitching<T>(to: Switching, operation: () => Promise<T>): Promise<T> {
  switching = to
  notifyStorageChange()
  try {
    return await visiblyBusy(enqueue(operation))
  } finally {
    switching = null
    notifyStorageChange()
  }
}

async function getSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker?.getRegistration()
  return (await registration?.pushManager?.getSubscription()) ?? null
}

async function endSubscription(): Promise<void> {
  try {
    await (await getSubscription())?.unsubscribe()
  } catch {
    // Without the phone on the server nothing arrives anyway
  }
}

function toBase64url(buffer: ArrayBuffer | null | undefined): string {
  const text = String.fromCharCode(...new Uint8Array(buffer ?? new ArrayBuffer(0)))
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** The phone's subscription to the server's key; one made for an older key is replaced. */
async function subscribe(key: string): Promise<PushSubscription> {
  await navigator.serviceWorker.register(WORKER_URL)
  const { pushManager } = await navigator.serviceWorker.ready
  const current = await pushManager.getSubscription()
  if (current) {
    if (toBase64url(current.options.applicationServerKey) === key) return current
    await current.unsubscribe()
  }
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
}

function withinTime<T>(work: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('no answer')), SUBSCRIBE_TIMEOUT_MS)
    work.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

const listNow = () => birthdaysToSend(getGroups(), localToday())

async function send(subscription: PushSubscription, keepalive = false): Promise<void> {
  const { endpoint } = subscription
  const birthdays = listNow()
  // Saved first: when the answer is lost the server may hold the phone, and has to be told to forget it
  if (!getBirthdayPush()?.on) saveBirthdayPush({ on: false, endpoint })
  await savePushPhone(subscription.toJSON(), birthdays, keepalive)
  saveBirthdayPush({ on: true, endpoint, sent: JSON.stringify(birthdays), sentAt: Date.now() })
}

/** Call it straight from the tap: browsers ask for permission only then. */
export function turnOnBirthdayPush(): Promise<TurnOnResult> {
  const permission = Notification.requestPermission()
  return whileSwitching('on', async () => {
    const answer = await permission
    if (answer !== 'granted') return answer === 'denied' ? 'blocked' : 'notAllowed'
    let failure: TurnOnResult = 'unreachable'
    try {
      const key = await getPushKey()
      failure = 'failed'
      const subscription = await withinTime(subscribe(key))
      failure = 'unreachable'
      await send(subscription)
      return 'on'
    } catch {
      await endSubscription()
      return failure
    }
  })
}

/** Ends it on the phone, also with no connection; what the server holds is then removed later. */
async function finishTurnOff(endpoint: string): Promise<void> {
  saveBirthdayPush({ on: false, endpoint })
  await endSubscription()
  await removePushPhone(endpoint)
  saveBirthdayPush(null)
}

export function turnOffBirthdayPush(): Promise<void> {
  return whileSwitching('off', async () => {
    const push = getBirthdayPush()
    if (push) await finishTurnOff(push.endpoint).catch(() => undefined)
  })
}

/** Sends the birthdays if they changed since the last time, and finishes a removal that had no answer. */
async function sync(keepalive: boolean): Promise<void> {
  const push = getBirthdayPush()
  if (!push) return
  const subscription = await getSubscription()
  const permission = 'Notification' in window ? Notification.permission : 'denied'
  // Taking the permission away in the phone's settings is switching off
  const isRevoked = permission === 'denied' || (permission === 'default' && !subscription)
  if (!push.on || isRevoked) return finishTurnOff(push.endpoint)

  const isOld = Math.abs(Date.now() - (push.sentAt ?? 0)) > SEND_AGAIN_AFTER_MS
  if (isOld || subscription?.endpoint !== push.endpoint) {
    return send(await withinTime(subscribe(await getPushKey())))
  }
  if (JSON.stringify(listNow()) !== push.sent) await send(subscription, keepalive)
}

/** With no answer nothing changes here, so the next sync tries again. */
export function syncBirthdayPush(keepalive = false): Promise<void> {
  return enqueue(() => sync(keepalive)).catch(() => undefined)
}
