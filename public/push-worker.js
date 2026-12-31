// Shows the birthday notifications (docs/ARCHITECTURE.md, "Birthday notifications"). It has no fetch
// handler and no cache on purpose, so that every start of the app loads the current release.

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('push', (event) => {
  let message = null
  try {
    message = event.data.json()
  } catch {
    // Something always shows: iPhone ends the subscription of an app whose push shows nothing
  }
  const { title = 'יש היום יום הולדת', body, url = '/' } = message ?? {}
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/guard-192.png',
      badge: '/notification-badge.png',
      lang: 'he',
      dir: 'rtl',
      tag: 'birthday',
      data: { url },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(openApp(event.notification.data?.url ?? '/'))
})

async function openApp(url) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  // The page where a guest writes a citation isn't the app
  const app = windows.find((w) => !new URL(w.url).pathname.startsWith('/guest/'))
  if (!app) return self.clients.openWindow(url)
  await app.focus().catch(() => {})
  // The page moves by itself: navigate() would reload it, and lose a list being made
  app.postMessage({ type: 'openBirthday', url })
}
