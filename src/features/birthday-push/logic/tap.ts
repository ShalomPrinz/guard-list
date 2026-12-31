/** The path that a tapped notification leads to, from the message of `public/push-worker.js`; null for any other. */
export function tappedPath(message: unknown): string | null {
  const { type, url } = (message ?? {}) as { type?: unknown; url?: unknown }
  if (type !== 'openBirthday' || typeof url !== 'string') return null
  return /^\/(?!\/)/.test(url) ? url : null
}

// Screens that hold what was chosen in them only in memory
const UNSAVED_SCREEN = /^\/(schedule\/new|short-list)\/|^\/schedule\/[^/]+\/(continue$|unite\/)/

/** Whether leaving the screen now may lose something: a list being made, an open sheet or a text being written. */
export function mayLoseWork(pathname: string): boolean {
  return (
    UNSAVED_SCREEN.test(pathname) || document.querySelector('[role="dialog"], textarea') !== null
  )
}
