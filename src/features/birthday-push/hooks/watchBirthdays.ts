import { subscribeStorage } from '../../../shared/store/store'
import { GROUPS_KEY } from '../../groups/storage/groups'
import { syncBirthdayPush } from '../storage/pushSync'

/** After the last change, so that typing a name is one call. */
const SEND_AFTER_MS = 2_000

/** Keeps the server's list of birthdays the same as the phone's, until the function it returns is called. */
export function watchBirthdays(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let lastRaw = window.localStorage.getItem(GROUPS_KEY)

  function sync(keepalive = false) {
    clearTimeout(timer)
    timer = undefined
    void syncBirthdayPush(keepalive)
  }

  function onStorageChange() {
    const raw = window.localStorage.getItem(GROUPS_KEY)
    if (raw === lastRaw) return
    lastRaw = raw
    clearTimeout(timer)
    timer = setTimeout(sync, SEND_AFTER_MS)
  }

  function onVisibilityChange() {
    if (document.visibilityState === 'visible') sync()
    else if (timer !== undefined) sync(true) // the phone may close the app now
  }

  const onOnline = () => sync()

  const unsubscribe = subscribeStorage(onStorageChange)
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('online', onOnline)
  sync()

  return () => {
    clearTimeout(timer)
    unsubscribe()
    document.removeEventListener('visibilitychange', onVisibilityChange)
    window.removeEventListener('online', onOnline)
  }
}
