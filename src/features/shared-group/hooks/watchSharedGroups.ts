import type { GroupShare } from '../../../shared/types'
import { notifyStorageChange, subscribeStorage } from '../../../shared/store/store'
import { getShares, SHARES_KEY } from '../storage/shares'
import { finishLeaving, requestFullReads, syncShare } from '../storage/shareSync'

/** After the last change, so that typing a name is one call. */
const SEND_AFTER_MS = 800
const RETRY_AFTER_MS = 60_000

const isHidden = () => document.visibilityState === 'hidden'

/** Whether something of this phone's own hasn't reached the server: a change, or that the group was deleted here. */
const isWaiting = ({ left, leaving, out, pending }: GroupShare) =>
  leaving !== undefined || (!left && !out && Object.keys(pending).length > 0)

const groupsThat = (isMeant: (share: GroupShare) => boolean) =>
  Object.entries(getShares()).filter(([, share]) => isMeant(share))

/**
 * Keeps the shared groups in sync while the app is open, and tells the server of deleted ones, until the
 * function it returns is called. Every question costs Redis commands, so news are asked for only when the
 * app opens, when it is shown again and when the connection returns, never on a timer. Only what waits on
 * this phone is tried again, until it has gone through.
 */
export function watchSharedGroups(): () => void {
  let isStopped = false
  let sendTimer: ReturnType<typeof setTimeout> | undefined
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let lastRaw: string | null = null
  /** When each item that waits was marked, as of the last look. */
  let seenMarks = new Map<string, number>()

  async function sync(isMeant: (share: GroupShare) => boolean): Promise<void> {
    clearTimeout(sendTimer)
    clearTimeout(retryTimer)
    retryTimer = undefined
    // All at once, so that a screen that opens at the same moment joins these calls
    const answers = await Promise.all(
      groupsThat(isMeant).map(([id, { leaving }]) => (leaving ? finishLeaving(id) : syncShare(id))),
    )
    if (answers.some((a) => a === false || a === 'unreachable')) retryLater()
  }

  /** A hidden app leaves its changes to the tab in use, or to when it is shown again. */
  function sendWaiting() {
    if (!isHidden()) void sync(isWaiting)
  }

  function retryLater() {
    if (isStopped || retryTimer !== undefined || groupsThat(isWaiting).length === 0) return
    retryTimer = setTimeout(() => {
      retryTimer = undefined
      sendWaiting()
    }, RETRY_AFTER_MS)
  }

  function askForNews() {
    if (!isHidden()) void sync((share) => !share.left || share.leaving !== undefined)
  }

  function onStorageChange() {
    const raw = window.localStorage.getItem(SHARES_KEY)
    if (raw === lastRaw) return
    lastRaw = raw
    // The delete itself tells the server at once, and only what becomes of it isn't known here
    if (groupsThat((s) => s.leaving !== undefined).length > 0) retryLater()
    const before = seenMarks
    seenMarks = new Map(
      groupsThat((s) => !s.left).flatMap(([id, { pending }]) =>
        Object.entries(pending).map(([key, { at }]) => [`${id} ${key}`, at] as const),
      ),
    )
    if (![...seenMarks].some(([mark, at]) => before.get(mark) !== at)) return
    clearTimeout(sendTimer)
    sendTimer = setTimeout(sendWaiting, SEND_AFTER_MS)
  }

  function onVisibilityChange() {
    if (!isHidden()) return askForNews()
    // The app may be closed now, so what waits goes at once
    clearTimeout(sendTimer)
    for (const [id] of groupsThat((s) => !s.left && isWaiting(s))) void syncShare(id)
  }

  function onOtherTabWrite({ key }: StorageEvent) {
    if (key === null || key === 'groups' || key === 'schedules') requestFullReads()
    notifyStorageChange()
  }

  const unsubscribe = subscribeStorage(onStorageChange)
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('online', askForNews)
  window.addEventListener('storage', onOtherTabWrite)
  askForNews()

  return () => {
    isStopped = true
    clearTimeout(sendTimer)
    clearTimeout(retryTimer)
    unsubscribe()
    document.removeEventListener('visibilitychange', onVisibilityChange)
    window.removeEventListener('online', askForNews)
    window.removeEventListener('storage', onOtherTabWrite)
  }
}
