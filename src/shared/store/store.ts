// The app's one change channel over localStorage: storage helpers notify after each write, and hooks re-read.
type Listener = () => void

const listeners = new Set<Listener>()

export function subscribeStorage(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function notifyStorageChange(): void {
  for (const listener of listeners) listener()
}
