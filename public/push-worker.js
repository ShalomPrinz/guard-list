// The app's one service worker (docs/ARCHITECTURE.md, "Offline" and "Birthday notifications"). It keeps
// the files of the last release that loaded, so the app opens with no connection, and shows the birthday
// notifications. Its address never changes: phones look for its next version there.

const CACHE = 'app'
/** How long a start waits for the server before it opens the release kept here. */
const ANSWER_LIMIT_MS = 3000
/** How long a start waits for a new release's files; they go on downloading after it. */
const DOWNLOAD_LIMIT_MS = 8000

self.addEventListener('install', (event) => {
  self.skipWaiting()
  // Bounded, and never a failure: a worker that fixes this one must go in on any connection
  const kept = askForRelease().then((release) => release && keep(release))
  event.waitUntil(within(kept, 2 * DOWNLOAD_LIMIT_MS).catch(() => {}))
})

self.addEventListener('activate', (event) => event.waitUntil(takeOver()))

self.addEventListener('fetch', (event) => {
  const { method, url } = event.request
  const { origin, pathname } = new URL(url)
  // A write, another site and the API are never answered from here
  if (method !== 'GET' || origin !== self.location.origin || pathname.startsWith('/api/')) return
  event.respondWith(answer(event, pathname))
})

/** From here on this worker answers the open pages too; a cache under an older name goes. */
async function takeOver() {
  await self.clients.claim()
  const names = await caches.keys()
  await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)))
}

async function answer(event, pathname) {
  const file = pathname === '/' ? null : await keptFile(pathname)
  if (file) return file
  return event.request.mode === 'navigate' ? openPage(event) : fetch(event.request)
}

async function keptFile(path) {
  try {
    // A server's Vary must not hide a file from a page that asks for it with other headers
    return await (await caches.open(CACHE)).match(path, { ignoreVary: true })
  } catch {
    return undefined // no storage for caches: as if there were no worker
  }
}

/**
 * Every address of the app opens the same page. The server's current release if it is here whole in time,
 * else the last one kept, so that a page never opens with some of its files missing.
 */
async function openPage(event) {
  const asked = askForRelease()
  const kept = asked.then((release) => release && keep(release))
  event.waitUntil(kept.catch(() => {}))

  const last = await keptFile('/')
  if (!last) return fetch(event.request)
  let release
  try {
    release = await within(asked, ANSWER_LIMIT_MS)
    if (!release) return fetch(event.request)
    await within(kept, DOWNLOAD_LIMIT_MS)
    return release.page
  } catch (e) {
    // A full phone has a connection, and must not stay on an old release for good
    return release && e?.name === 'QuotaExceededError' ? release.page : last
  }
}

/** The server's current release, or null when it answers with anything else, which is then the browser's to show. */
async function askForRelease() {
  const response = await fetch('/', { cache: 'no-cache', redirect: 'manual' })
  if (response.type === 'opaqueredirect') return null
  if (!response.ok) throw new Error(`The server answered ${response.status}`)
  const page = response.clone()
  const html = await response.text()
  const files = filesOf(html)
  return files && { page, html, files }
}

/** The list that vite.config.ts writes into the page of every build. */
function filesOf(html) {
  const list = /<script[^>]* id="app-files"[^>]*>(.*?)<\/script>/s.exec(html)
  return list && JSON.parse(list[1])
}

/** The one download at a time, so that clearing after one never takes a file that another counts on. */
let running = null

/** Keeps a release. Two starts share its download; one that failed, or outlived its start, begins again. */
function keep(release) {
  const { html } = release
  if (running?.html === html && Date.now() - running.at < DOWNLOAD_LIMIT_MS) return running.done
  const before = running
  before?.controller.abort()
  const controller = new AbortController()
  const done = Promise.resolve(before?.done)
    .catch(() => {})
    .then(() => download(release, controller.signal))
  running = { html, at: Date.now(), controller, done }
  done.catch(() => {
    if (running?.done === done) running = null
  })
  return done
}

/** The page goes in last: until every file of its release is here, the one before it opens. */
async function download({ page, html, files }, signal) {
  const cache = await caches.open(CACHE)
  const last = await keptHtml(cache)
  if (last === html) return
  await Promise.all(files.map((file) => downloadFile(cache, file, signal)))
  await cache.put('/', page.clone())

  // A page still open may need a file of the release it came with
  const needed = new Set(['/', ...files, ...((last && filesOf(last)) ?? [])])
  for (const request of await cache.keys()) {
    if (!needed.has(new URL(request.url).pathname)) await cache.delete(request)
  }
}

async function keptHtml(cache) {
  return (await cache.match('/', { ignoreVary: true }))?.text()
}

async function downloadFile(cache, file, signal) {
  // Its name changes with its content, so one that is here, from an earlier release or a download cut off, is the same
  const isHashed = file.startsWith('/assets/')
  if (isHashed && (await cache.match(file, { ignoreVary: true }))) return
  const response = await fetch(file, { cache: isHashed ? 'default' : 'no-cache', signal })
  // Vercel answers a missing file with the app's page (vercel.json)
  const isPage = response.headers.get('content-type')?.startsWith('text/html')
  if (!response.ok || isPage) throw new Error(`${file} is missing`)
  await cache.put(file, response)
}

function within(work, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('no answer')), ms)
    work.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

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
