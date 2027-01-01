import { notifyStorageChange, subscribeStorage } from '../../../shared/store/store'
import { getShares, SHARES_KEY } from '../storage/shares'
import { finishLeaving, requestFullReads, syncShare } from '../storage/shareSync'

/** After the last change, so that typing a name is one call. */
const SEND_AFTER_MS = 800
const CHECK_EVERY_MS = 5_000
/** With nobody touching the phone and no news, or with no answer. */
const SLOW_CHECK_EVERY_MS = 15_000
const IDLE_AFTER_MS = 2 * 60_000

const isHidden = () => document.visibilityState === 'hidden'

function liveShares() {
  return Object.entries(getShares()).filter(([, share]) => !share.left)
}

/**
 * Keeps the shared groups in sync while the app is open, and tells the server of deleted ones, until the
 * function it returns is called. Asks rather than being told, as a Vercel Edge Function can't hold a
 * connection open for hours; a hidden app asks nothing.
 */
export function watchSharedGroups(): () => void {
  let isStopped = false
  let checkTimer: ReturnType<typeof setTimeout> | undefined
  let sendTimer: ReturnType<typeof setTimeout> | undefined
  let activeAt = Date.now()
  let lastRaw: string | null = null
  let newestMark = 0

  const isIdle = () => Date.now() - activeAt > IDLE_AFTER_MS
  const revisions = () =>
    liveShares()
      .map(([, share]) => share.rev)
      .join()

  /** A phone that is out is asked about only on opening the app: a link brings it back, not waiting. */
  async function check(withOut = false) {
    clearTimeout(checkTimer)
    clearTimeout(sendTimer)
    const before = revisions()
    let isAnswered = true
    for (const [groupId, share] of Object.entries(getShares())) {
      if (share.leaving && !(await finishLeaving(groupId))) isAnswered = false
    }
    for (const [groupId, share] of liveShares()) {
      if (share.out && !withOut) continue
      if ((await syncShare(groupId)) === 'unreachable') isAnswered = false
    }
    if (revisions() !== before) activeAt = Date.now()
    clearTimeout(checkTimer)
    if (isStopped || isHidden()) return
    const wait = isAnswered && !isIdle() ? CHECK_EVERY_MS : SLOW_CHECK_EVERY_MS
    checkTimer = setTimeout(() => void check(), wait)
  }

  function sendMarked() {
    clearTimeout(sendTimer)
    for (const [groupId, share] of liveShares()) {
      if (!share.out && Object.keys(share.pending).length > 0) void syncShare(groupId)
    }
  }

  function onStorageChange() {
    const raw = window.localStorage.getItem(SHARES_KEY)
    if (raw === lastRaw) return
    lastRaw = raw
    const marks = liveShares().flatMap(([, share]) => Object.values(share.pending))
    const newest = marks.reduce((max, { at }) => Math.max(max, at), 0)
    if (newest <= newestMark) return
    newestMark = newest
    clearTimeout(sendTimer)
    sendTimer = setTimeout(() => void check(), SEND_AFTER_MS)
  }

  function onVisibilityChange() {
    if (isHidden()) {
      clearTimeout(checkTimer)
      sendMarked()
    } else {
      activeAt = Date.now()
      void check(true)
    }
  }

  function onActivity() {
    const wasIdle = isIdle()
    activeAt = Date.now()
    if (wasIdle) void check()
  }

  function onOnline() {
    void check()
  }

  function onOtherTabWrite({ key }: StorageEvent) {
    if (key === null || key === 'groups' || key === 'schedules') requestFullReads()
    notifyStorageChange()
  }

  const unsubscribe = subscribeStorage(onStorageChange)
  document.addEventListener('visibilitychange', onVisibilityChange)
  document.addEventListener('pointerdown', onActivity)
  document.addEventListener('keydown', onActivity)
  window.addEventListener('online', onOnline)
  window.addEventListener('storage', onOtherTabWrite)
  void check(true)

  return () => {
    isStopped = true
    clearTimeout(checkTimer)
    clearTimeout(sendTimer)
    unsubscribe()
    document.removeEventListener('visibilitychange', onVisibilityChange)
    document.removeEventListener('pointerdown', onActivity)
    document.removeEventListener('keydown', onActivity)
    window.removeEventListener('online', onOnline)
    window.removeEventListener('storage', onOtherTabWrite)
  }
}
