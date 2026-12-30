// Service worker. Makes the app open without network. It never touches audio.
const VERSION = '__VERSION__'
const FILES = __FILES__
// github.io is shared with other projects of the same owner, so every cache carries the name of this one.
const SHELL = 'ondavera-shell-' + VERSION
const DATA = 'ondavera-data-v1'

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL)
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((name) => name.startsWith('ondavera-') && name !== SHELL && name !== DATA).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  // Streams, logos and the directory go straight to the network. A live stream must never be cached.
  if (request.method !== 'GET' || url.origin !== location.origin || request.headers.has('range')) return
  if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return

  if (request.mode === 'navigate') {
    event.respondWith(caches.match('./', { cacheName: SHELL, ignoreVary: true }).then((page) => page ?? fetch(request)))
  } else if (url.pathname.includes('/data/')) {
    event.respondWith(staleWhileRevalidate(event))
  } else {
    event.respondWith(caches.match(request, { cacheName: SHELL, ignoreVary: true }).then((file) => file ?? fetch(request)))
  }
})

/** Catalogue files: answer at once with the saved copy and renew it for the next time. */
async function staleWhileRevalidate(event) {
  const cache = await caches.open(DATA)
  const saved = (await cache.match(event.request, { ignoreVary: true })) ?? (await caches.match(event.request, { cacheName: SHELL, ignoreVary: true }))
  const fresh = fetch(event.request).then(async (response) => {
    if (response.ok) await cache.put(event.request, response.clone())
    return response
  })
  if (!saved) return fresh
  event.waitUntil(fresh.catch(() => undefined))
  return saved
}
