/* MediStock sw.js — v59
 * Resumen: SHELL alineado con archivos reales; red primero HTML/JS; logs console.warn en fallos de caché.
 * Verificar: carga en Chrome Android; offline muestra shell.
 */
const CACHE_NAME = 'medistock-v59';
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './db.js',
  './dotacion.js',
  './material_catalog.js',
  './sync.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './bg-medical.jpg',
  './header-doodles.png',
  './vendor-html5-qrcode.min.js',
  './vendor-qrcode.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE_NAME);
      for (const path of SHELL) {
        try {
          const res = await fetch(path, { cache: 'reload' });
          if (res && res.ok) await cache.put(path, res.clone());
        } catch (e) {
          console.warn('SW skip', path, e);
        }
      }
    } catch (e) {
      console.warn('SW install', e);
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  if (url.pathname.includes('/api/')) {
    event.respondWith(
      fetch(req).catch(() =>
        new Response(JSON.stringify({ offline: true }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    );
    return;
  }

  const isDoc = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  const isAsset = /\.(js|css|json|png|jpg|jpeg|webp|svg)$/i.test(url.pathname);

  if (isDoc || isAsset) {
    event.respondWith((async () => {
      try {
        const net = await fetch(req, { cache: 'no-store' });
        if (net && net.ok) {
          try {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(isDoc ? './index.html' : req, net.clone());
          } catch (e) {}
          return net;
        }
      } catch (e) {}
      const cache = await caches.open(CACHE_NAME);
      if (isDoc) {
        return (
          (await cache.match('./index.html', { ignoreSearch: true })) ||
          (await cache.match('./', { ignoreSearch: true })) ||
          new Response('<!DOCTYPE html><html><body><p>MediStock offline</p><a href="./">Reintentar</a></body></html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          })
        );
      }
      return (await cache.match(req, { ignoreSearch: true })) || new Response('', { status: 503 });
    })());
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      if (cached) return cached;
      try {
        const net = await fetch(req);
        if (net && net.ok) try { await cache.put(req, net.clone()); } catch (e) {}
        return net;
      } catch (e) {
        return new Response('', { status: 503 });
      }
    })
  );
});
