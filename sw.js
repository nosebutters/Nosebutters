// Keeps the app itself available offline, and remembers map tiles you've looked at.
const APP = 'tura-app-v92';
const TILES = 'tura-tiles-v1';
const DATA = 'tura-data-v1';
const SHELL = ['./', 'index.html', 'style.css?v=92', 'app.js?v=92', 'conditions.js?v=92', 'config.js?v=92', 'icons.js?v=92', 'access.js?v=92', 'slope.js?v=92', 'wxdetail.js?v=92', 'smoothmap.js?v=92', 'route.js?v=92', 'alerts.js?v=92', 'more.js?v=92', 'view3d.js?v=92', 'relief.js?v=92', 'trails.js?v=92', 'relief-worker.js?v=92', 'ux.js?v=92', 'vendor/qrcode.js', 'terrain.js?v=92', 'reports.js?v=92', 'hike.js?v=92', 'models.js?v=92', 'skiday.js?v=92', 'i18n.js?v=92', 'card.js?v=92', 'bulletin.js?v=92', 'tour.js?v=92', 'sync.js?v=92', 'manifest.webmanifest',
  'vendor/leaflet.js', 'vendor/leaflet.css', 'vendor/inter.css?v=92',
  'vendor/fonts/inter-latin-400-normal.woff2', 'vendor/fonts/inter-latin-600-normal.woff2', 'vendor/fonts/inter-latin-700-normal.woff2', 'icons/icon-192.png?v=2', 'icons/icon-512.png?v=2', 'icons/favicon.svg?v=2'];
const TILE_HOSTS = ['tile.opentopomap.org', 'tiles.opensnowmap.org', 'tile.waymarkedtrails.org', 'server.arcgisonline.com', 'elevation-tiles-prod', 'tiles.mapterhorn.com'];
const MAX_TILES = 6000;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(APP).then((c) => c.addAll([...new Set(SHELL)])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((k) => ![APP, TILES, DATA, 'tura-state'].includes(k)).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

let added = 0; // counting thousands of saved pieces is slow: only now and then
async function trimTiles() {
  const c = await caches.open(TILES);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - MAX_TILES; i++) await c.delete(keys[i]);
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;

  // Map tiles: use the saved copy if there is one, otherwise download and keep it.
  if (TILE_HOSTS.some((h) => (url.hostname + url.pathname).includes(h))) {
    e.respondWith(caches.open(TILES).then(async (c) => {
      const hit = await c.match(e.request.url), open = e.request.mode === 'cors';
      // The flat map used to keep sealed copies that the 3D view may not read, so those are fetched again.
      if (hit && !(open && hit.type === 'opaque')) return hit;
      const res = open ? await fetch(e.request) : await fetch(e.request.url, { mode: 'cors', credentials: 'omit' }).catch(() => fetch(e.request));
      if (res.ok || res.type === 'opaque') { c.put(e.request.url, res.clone()); if (++added % 200 === 0) trimTiles(); }
      return res;
    }));
    return;
  }

  // Weather and avalanche data: always try for fresh data, fall back to the last copy offline.
  if (url.hostname === 'api.open-meteo.com' || url.hostname === 'static.avalanche.report' || url.hostname === 'regions.avalanches.org' || url.hostname === 'raw.githubusercontent.com') {
    e.respondWith(fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(DATA).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request)));
    return;
  }

  // The app's own files: try the network first so updates arrive, fall back to the saved copy.
  if (url.origin === self.location.origin) {
    e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((res) => {
      const copy = res.clone();
      caches.open(APP).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true })));
  }
});

// Background alerts (Android, installed app): avalanche level changes and fresh snow.
self.window = self;
try { importScripts('conditions.js?v=92', 'alerts.js?v=92'); } catch (e) { /* offline at install */ }
self.addEventListener('periodicsync', (e) => {
  if (e.tag !== 'tura-alerts' || !self.TuraAlerts) return;
  e.waitUntil((async () => {
    const spots = await TuraAlerts.readJson(TuraAlerts.SPOTS_URL, []);
    const msgs = await TuraAlerts.check(spots);
    await Promise.all(msgs.map((m) => self.registration.showNotification('Tura', { body: m.text, icon: 'icons/icon-192.png', tag: `${m.kind}-${m.spot.id}`, data: { lat: m.spot.lat, lng: m.spot.lng, name: m.spot.name } })));
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const d = e.notification.data || {};
  const url = d.lat != null ? `./#spot=${d.lat},${d.lng},${encodeURIComponent(d.name || '')}` : './';
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => (cs[0] ? cs[0].navigate(url).then((c) => c && c.focus()) : self.clients.openWindow(url))));
});
