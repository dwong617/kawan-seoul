/* Kawan Seoul — offline support */
const VERSION = 'kawan-v11';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './kawan-crew.jpg', './av-CL.png', './av-Boon.png', './av-Diana.png', './av-Tania.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function networkFirst(req) {
  const cache = await caches.open(VERSION);
  try {
    const res = await fetch(req);
    if (res && res.ok) cache.put(req.mode === 'navigate' ? './index.html' : req, res.clone());
    return res;
  } catch (e) {
    return (await cache.match(req, { ignoreSearch: true })) || (await cache.match('./index.html')) || Response.error();
  }
}
async function cacheFirst(req) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
  return res;
}
async function staleWhileRevalidate(req) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(req);
  const net = fetch(req).then((res) => { if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()); return res; }).catch(() => hit);
  return hit || net;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.includes('/rest/v1/')) return;                           // live sync: always network
  if (req.mode === 'navigate' || url.origin === self.location.origin) return e.respondWith(networkFirst(req));
  if (url.hostname === 'tile.openstreetmap.org' || url.hostname === 'fonts.gstatic.com' || url.pathname.includes('/storage/v1/object/public/')) return e.respondWith(cacheFirst(req));
  if (url.hostname === 'fonts.googleapis.com') return e.respondWith(staleWhileRevalidate(req));
});

self.addEventListener('message', (e) => {
  if (!e.data || e.data.type !== 'precache') return;
  e.waitUntil(caches.open(VERSION).then((cache) => Promise.all((e.data.urls || []).map(async (u) => {
    try { if (await cache.match(u)) return; const isTile = u.includes('tile.openstreetmap.org'); const res = await fetch(u, isTile ? { mode: 'no-cors' } : {}); if (res && (res.ok || res.type === 'opaque')) await cache.put(u, res); } catch (err) {}
  }))));
});
