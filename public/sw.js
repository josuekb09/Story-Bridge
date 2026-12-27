const CACHE_NAME = 'story-bridge-shell-v3';
const FEED_CACHE = 'story-bridge-feed-v1';
const STATIC_FILES = [
  '/',
  '/robots.txt',
  '/manifest.webmanifest',
  '/assets/icons/app-192.png',
  '/assets/icons/app-512.png',
  '/assets/icons/app-maskable-512.png',
  '/assets/icons/apple-touch-icon.png',
  '/assets/icons/discover.svg',
  '/assets/icons/cultures.svg',
  '/assets/icons/share-story.svg',
  '/assets/icons/profile.svg',
  '/assets/icons/search.svg',
  '/assets/icons/bell.svg',
  '/assets/icons/bookmark.svg',
  '/assets/logo/story-bridge-mark.svg',
  '/assets/fonts/inter-latin-3100e775.woff2',
  '/assets/fonts/fraunces-latin-7234ed86.woff2',
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(STATIC_FILES.map(async file => {
      const response = await fetch(file, { cache: 'reload' });
      if (response.ok) await cache.put(file, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('story-bridge-') && key !== CACHE_NAME && key !== FEED_CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // Signed-out public feed only: answer from the network when it is quick, otherwise from the
  // last copy on this device, and refresh that copy in the background. Requests with a sign-in
  // token, private lists, media and every other API call are never cached.
  if (url.pathname === '/api/stories' && !request.headers.has('authorization')) {
    event.respondWith((async () => {
      const cache = await caches.open(FEED_CACHE);
      const network = fetch(request).then(response => {
        if (response.ok && !response.headers.get('x-story-bridge-saved') && !/private|no-store/.test(response.headers.get('cache-control') || '')) cache.put(request, response.clone());
        return response;
      });
      event.waitUntil(network.then(() => undefined, () => undefined));
      const cached = await cache.match(request);
      if (!cached) return network;
      const quick = await Promise.race([network.catch(() => null), new Promise(resolve => setTimeout(() => resolve(null), 1500))]);
      return quick?.ok ? quick : cached;
    })());
    return;
  }
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    // Network first: after a deploy every visitor gets the new page (and its new asset
    // hashes) straight away. The cached shell is only used when the network is down.
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request, { signal: AbortSignal.timeout(6000) });
        if (response.ok) cache.put('/', response.clone());
        return response;
      } catch {
        const cachedShell = await cache.match('/');
        if (cachedShell) return cachedShell;
        return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Offline — Story Bridge</title><main style="font-family:system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1rem"><h1>You’re offline</h1><p>Connect to the internet and try again. Stories you write are never lost by this page.</p></main></html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  if (!['script', 'style', 'image', 'font'].includes(request.destination)) return;
  const cachePromise = caches.open(CACHE_NAME);
  const refresh = cachePromise.then(cache => fetch(request).then(response => {
    if (response.ok) cache.put(request, response.clone());
    return response;
  })).catch(() => null);
  event.waitUntil(refresh.then(() => undefined));
  event.respondWith((async () => {
    const cache = await cachePromise;
    const cached = await cache.match(request);
    return cached || await refresh || Response.error();
  })());
});

// Phone notifications. The server sends { title, body, url }. A browser may stop a site that gets a
// push and shows nothing, so something is always shown.
self.addEventListener('push', event => {
  let message = {};
  try { message = event.data?.json() || {}; } catch { /* shown without details */ }
  event.waitUntil(self.registration.showNotification(String(message.title || 'Story Bridge'), {
    body: String(message.body || ''), icon: '/assets/icons/app-192.png', tag: 'story-bridge', data: { url: String(message.url || '/notifications') },
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  let url = new URL('/notifications', self.location.origin);
  try { const wanted = new URL(event.notification.data?.url || '', self.location.origin); if (wanted.origin === self.location.origin) url = wanted; } catch { /* the list */ }
  event.waitUntil((async () => {
    for (const client of await self.clients.matchAll({ type: 'window' })) {
      try { await client.focus(); await client.navigate(url.href); return; } catch { /* try the next one */ }
    }
    await self.clients.openWindow(url.href);
  })());
});
