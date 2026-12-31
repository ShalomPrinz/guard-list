import { useEffect, useState, useSyncExternalStore } from 'react'
import { subscribeStorage } from '../../../shared/store/store'
import { useStoredValue } from '../../../shared/store/useStoredValue'
import { BIRTHDAY_PUSH_KEY, parseBirthdayPush } from '../storage/birthdayPush'
import {
  getSwitching,
  turnOffBirthdayPush,
  turnOnBirthdayPush,
  type TurnOnResult,
} from '../storage/pushSync'
import { watchBirthdays } from './watchBirthdays'

export type TurnOnFailure = Exclude<TurnOnResult, 'on'>

/** The permission is changed in the phone's settings, so it is looked at again on coming back. */
function subscribeToReturn(onReturn: () => void): () => void {
  document.addEventListener('visibilitychange', onReturn)
  window.addEventListener('focus', onReturn)
  return () => {
    document.removeEventListener('visibilitychange', onReturn)
    window.removeEventListener('focus', onReturn)
  }
}

const isDenied = () => 'Notification' in window && Notification.permission === 'denied'

/** The switch of this phone's birthday notifications, for a screen. */
export function useBirthdayPush() {
  const push = useStoredValue(BIRTHDAY_PUSH_KEY, parseBirthdayPush)
  const switching = useSyncExternalStore(subscribeStorage, getSwitching)
  const isBlocked = useSyncExternalStore(subscribeToReturn, isDenied)
  const [failure, setFailure] = useState<TurnOnFailure | null>(null)

  async function toggle() {
    if (switching) return
    setFailure(null)
    if (push?.on) return turnOffBirthdayPush()
    const result = await turnOnBirthdayPush()
    if (result !== 'on') setFailure(result)
  }

  return {
    isOn: push?.on === true,
    /** Switched off here, while the server hasn't confirmed that it forgot the phone. */
    isLeaving: push?.on === false,
    switching,
    isBlocked,
    failure,
    toggle: () => void toggle(),
  }
}

const isRegistered = (raw: string | null) => parseBirthdayPush(raw) !== null

/** Keeps the server's list current while the app is open; does nothing on a phone that never switched it on. */
export function useBirthdayPushSync(): void {
  const registered = useStoredValue(BIRTHDAY_PUSH_KEY, isRegistered)
  useEffect(() => (registered ? watchBirthdays() : undefined), [registered])
}
