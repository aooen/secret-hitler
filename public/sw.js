// Only cache the application shell. Game state and player identity must never
// be replayed from offline storage. A fresh install replaces the shell atomically.
const prefix = 'secret-hitler-static:' + self.registration.scope + ':'
const cacheKey = prefix + '__REVISION__'
const files = /*__ASSETS__*/ []
const assets = files.map((file) => new URL(file, self.registration.scope).pathname)
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheKey).then((cache) => cache.addAll(assets)))
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith(prefix) && k !== cacheKey).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  )
})
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !assets.includes(url.pathname))
    return
  event.respondWith(
    caches.open(cacheKey).then(async (cache) => (await cache.match(url.pathname)) || fetch(event.request)),
  )
})
