import { isInstalledFromSafari, isSafariTab } from '../../../services/installHandoff'

export type PushSupport = 'supported' | 'iphoneTab' | 'oldIphone' | 'unsupported'

/** Whether notifications can work in this browser, and if not, what stands in the way. */
export function pushSupport(): PushSupport {
  // A Mac's Safari can subscribe in a tab and has no touch screen
  if (isSafariTab() && navigator.maxTouchPoints > 0) return 'iphoneTab'
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)
    return 'supported'
  return isInstalledFromSafari() ? 'oldIphone' : 'unsupported'
}
