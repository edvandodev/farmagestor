const prefix = 'farmagestor-app-';
const cacheName = prefix + VERSION;
const scope = self.registration.scope;
const index = new URL('index.html', scope).href;
const assets = new Set(FILES.map(file => new URL(file, scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll([...assets].map(url => new Request(url, { cache: 'reload' }))),
  ));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const navigation = request.mode === 'navigate' && request.url.startsWith(scope);
  if (!navigation && !assets.has(request.url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    if (navigation) {
      try {
        const response = await fetch(request, { cache: 'no-cache' });
        if (response.status < 500) return response;
        return (await cache.match(index)) || response;
      } catch (error) {
        const savedPage = await cache.match(index);
        if (savedPage) return savedPage;
        throw error;
      }
    }
    return (await cache.match(request)) || fetch(request);
  })());
});
