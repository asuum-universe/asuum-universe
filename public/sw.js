/**
 * sw.js — Asuum Service Worker v2
 * ✅ No hardcoded build paths (Vite hashes filenames)
 * ✅ Install NEVER fails (no addAll on missing files)
 * ✅ Network-first navigation → users always get fresh app
 * ✅ Cache-first only for /assets/* (immutable hashed files)
 * ✅ ALL cross-origin requests bypassed → API keys never cached
 */

const VERSION = 'asuum-v2';
const SHELL = `${VERSION}-shell`;
const ASSETS = `${VERSION}-assets`;
const KEEP = new Set([SHELL, ASSETS]);

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !KEEP.has(k)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const fresh = await fetch(request);
    if (fresh && fresh.ok) cache.put(request, fresh.clone()).catch(() => {});
    return fresh;
  } catch {
    const hit = await cache.match(request);
    if (hit) return hit;
    const shell = await cache.match('/');
    if (shell) return shell;
    return new Response('Offline — connect once to load Asuum.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const fresh = await fetch(request);
  if (fresh && fresh.ok) cache.put(request, fresh.clone()).catch(() => {});
  return fresh;
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  const network = fetch(request)
    .then((res) => {
      if (res && res.ok) cache.put(request, res.clone()).catch(() => {});
      return res;
    })
    .catch(() => null);
  return hit || (await network) || Response.error();
}

self.addEventListener('fetch', (event) => {
  const req = event.request;

  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  /* ⚡ Cross-origin = API calls, HuggingFace, CDN → NEVER intercept.
     Keys aur model bytes cache mein kabhi nahi jayenge. */
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith('/api/')) return;
  if (url.searchParams.has('no-sw')) return;

  if (req.mode === 'navigate') {
    event.respondWith(networkFirst(req, SHELL));
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(req, ASSETS));
    return;
  }

  event.respondWith(staleWhileRevalidate(req, SHELL));
});