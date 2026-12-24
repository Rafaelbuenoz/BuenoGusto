const CACHE_PREFIX = 'bueno-gusto-'
const CACHE = CACHE_PREFIX + 'shell-v9'
const APP_SHELL = ['/', '/manifest.webmanifest', '/icon.svg', '/icon-192.svg', '/icon-512.svg']
const MAX_RUNTIME_ENTRIES = 90

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    await cache.addAll(APP_SHELL)
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE && key !== CACHE_PREFIX + 'images-v1').map(key => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting()
})

async function trimCache(cacheName) {
  const cache = await caches.open(cacheName)
  const keys = await cache.keys()
  if (keys.length > MAX_RUNTIME_ENTRIES) {
    await Promise.all(keys.slice(0, keys.length - MAX_RUNTIME_ENTRIES).map(key => cache.delete(key)))
  }
}

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || request.headers.has('range')) return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) {
    if (request.destination === 'image' && url.protocol === 'https:') {
      event.respondWith((async () => {
        const imageCache = await caches.open(CACHE_PREFIX + 'images-v1')
        const cachedImage = await imageCache.match(request)
        if (cachedImage) return cachedImage
        try {
          const response = await fetch(request)
          if (response.ok || response.type === 'opaque') {
            await imageCache.put(request, response.clone())
            await trimCache(CACHE_PREFIX + 'images-v1')
          }
          return response
        } catch {
          return new Response('', { status: 504, statusText: 'Image unavailable offline' })
        }
      })())
    }
    return
  }
  if (url.pathname.startsWith('/api/')) return

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request)
        if (response.ok) {
          const cache = await caches.open(CACHE)
          await cache.put('/', response.clone())
        }
        return response
      } catch {
        return (await caches.match('/')) || new Response('Você está offline. Abra o Bueno Gusto novamente quando houver conexão para atualizar o aplicativo.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        })
      }
    })())
    return
  }

  event.respondWith((async () => {
    const cached = await caches.match(request)
    if (cached) return cached
    try {
      const response = await fetch(request)
      if (response.ok && response.type === 'basic') {
        const cache = await caches.open(CACHE)
        await cache.put(request, response.clone())
        await trimCache(CACHE)
      }
      return response
    } catch {
      return new Response('', { status: 504, statusText: 'Offline' })
    }
  })())
})
