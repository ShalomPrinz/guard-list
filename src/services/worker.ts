/** The app's one service worker, `public/push-worker.js`: opening with no connection, and the birthday notifications. */
export function registerWorker(): Promise<ServiceWorkerRegistration> {
  return navigator.serviceWorker.register('/push-worker.js')
}

/** From the first start on, so that the next one needs no connection. Not in development, whose files are never kept. */
export function keepAppOffline(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  registerWorker().catch((e: unknown) => console.error('[worker] not registered:', e))
}
