/* MediStock SW v58 — Chrome Android: red primero, no bloquear carga */
const CACHE_NAME = 'medistock-v58';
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
  './vendor-html5-qrcode.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE_NAME);
      for (const path of SHELL) {
        try {
          const res = await fetch(path, { cache: 'reload' });
          if (res && res.ok) await cache.put(path, res.clone());
        } catch (e) {}
      }
    } catch (e) {}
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

  // API: solo red
  if (url.pathname.includes('/api/')) {
    event.respondWith(fetch(req).catch(() => new Response(JSON.stringify({ offline: true }), {
      status: 503, headers: { 'Content-Type': 'application/json' }
    })));
    return;
  }

  const isDoc = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  const isAsset = /\.(js|css|json|png|jpg|jpeg|webp|svg)$/i.test(url.pathname);

  // HTML y JS/CSS: red primero (evita Chrome Android con caché rota)
  if (isDoc || isAsset) {
    event.respondWith((async () => {
      try {
        const net = await fetch(req, { cache: 'no-store' });
        if (net && net.ok) {
          try {
            const cache = await caches.open(CACHE_NAME);
            const key = isDoc ? './index.html' : req;
            await cache.put(key, net.clone());
            if (isDoc) {
              const body = await net.clone().text();
              await cache.put('./', new Response(body, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
            }
          } catch (e) {}
          return net;
        }
      } catch (e) {}
      // Fallback caché
      const cache = await caches.open(CACHE_NAME);
      if (isDoc) {
        const hit = await cache.match('./index.html', { ignoreSearch: true })
          || await cache.match('./', { ignoreSearch: true });
        if (hit) return hit;
        return new Response(
          '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>MediStock</title></head><body style="font-family:sans-serif;padding:24px;background:#0f766e;color:#fff"><h1>MediStock</h1><p>Sin conexión o caché vacía.</p><p><a style="color:#fff" href="./index.html">Reintentar</a></p></body></html>',
          { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
        );
      }
      const cached = await cache.match(req, { ignoreSearch: true });
      if (cached) return cached;
      return new Response('// offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
    })());
    return;
  }

  // Resto: caché o red
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const net = await fetch(req);
      if (net && net.ok) try { await cache.put(req, net.clone()); } catch (e) {}
      return net;
    } catch (e) {
      return new Response('', { status: 503 });
    }
  })());
});
