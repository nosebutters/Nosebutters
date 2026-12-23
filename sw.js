// Keeps the app itself available offline, and remembers map tiles you've looked at.
const APP = 'tura-app-v95';
const TILES = 'tura-tiles-v1';
const DATA = 'tura-data-v1';
const SHELL = ['./', 'index.html', 'style.css?v=95', 'app.js?v=95', 'conditions.js?v=95', 'config.js?v=95', 'icons.js?v=95', 'access.js?v=95', 'slope.js?v=95', 'wxdetail.js?v=95', 'smoothmap.js?v=95', 'route.js?v=95', 'alerts.js?v=95', 'more.js?v=95', 'view3d.js?v=95', 'relief.js?v=95', 'trails.js?v=95', 'relief-worker.js?v=95', 'ux.js?v=95', 'vendor/qrcode.js', 'terrain.js?v=95', 'reports.js?v=95', 'hike.js?v=95', 'models.js?v=95', 'skiday.js?v=95', 'i18n.js?v=95', 'card.js?v=95', 'bulletin.js?v=95', 'tour.js?v=95', 'sync.js?v=95', 'manifest.webmanifest',
  'vendor/leaflet.js', 'vendor/leaflet.css', 'vendor/inter.css?v=95',
  'vendor/fonts/inter-latin-400-normal.woff2', 'vendor/fonts/inter-latin-500-normal.woff2', 'vendor/fonts/inter-latin-600-normal.woff2', 'vendor/fonts/inter-latin-700-normal.woff2', 'icons/icon-192.png?v=2', 'icons/icon-512.png?v=2', 'icons/favicon.svg?v=2'];
const TILE_HOSTS = ['tile.opentopomap.org', 'tiles.opensnowmap.org', 'tile.waymarkedtrails.org', 'server.arcgisonline.com', 'elevation-tiles-prod', 'tiles.mapterhorn.com'];
const MAX_TILES = 6000;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(APP).then((c) => c.addAll([...new Set(SHELL)].map((u) => (/^(\.\/|index\.html)$/.test(u) ? new Request(u, { cache: 'reload' }) : u)))).then(() => self.skipWaiting()));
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

// The app's own files. The page opens from the saved copy, so on a weak signal it never stays white; a new version is
// downloaded completely in the background first (install above) and then offered with a button. The page and the files
// with a version number, or in vendor/, belong together and never change. Data files are asked again, but not for long.
async function ownFile(req, url) {
  const c = await caches.open(APP), page = req.mode === 'navigate', fixed = page || /[?&]v=\d/.test(url.search) || url.pathname.includes('/vendor/');
  const hit = page ? await c.match('index.html') : await c.match(req);
  if (fixed && hit) return hit;
  const net = fetch(req, { cache: 'no-cache' }).then((res) => {
    if (res.ok && !page) { const copy = res.clone(); c.put(req, copy); }
    return res;
  });
  const old = hit || await c.match(req, { ignoreSearch: true });
  if (!old) return net;
  if (fixed) return net.catch(() => old); // a file of another version only when there is nothing better
  return Promise.race([net.catch(() => old), new Promise((ok) => setTimeout(() => ok(old), 3000))]);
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

  if (url.origin === self.location.origin) e.respondWith(ownFile(e.request, url));
});

// Background alerts (Android, installed app): avalanche level changes and fresh snow.
self.window = self;
try { importScripts('conditions.js?v=95', 'alerts.js?v=95'); } catch (e) { /* offline at install */ }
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
