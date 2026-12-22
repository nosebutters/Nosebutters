/* The flat map's own trails, ski slopes, lifts and names, drawn as sharp lines from the same OpenStreetMap data as the
   3D view. The ready-made pictures of trails and slopes only show where that data has not arrived yet. */
(() => {
  'use strict';
  const T = window.Tura, R = window.TuraRelief; if (!T || !R || !R.cell) return;
  const { map } = T, { CW, CH } = R, FROM = 12, SIZE = 256;
  const have = new Set(), lines = new Map(), names = new Map();
  const on = (k) => T.overlayIds().includes(k);

  // ---------- which areas are here ----------
  const lngAt = (x, z) => x / 2 ** z * 360 - 180, latAt = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) * 180 / Math.PI;
  function cellsIn(w, s, e, n) {
    const out = []; for (let x = Math.floor(w / CW); x <= Math.floor(e / CW); x++) for (let y = Math.floor(s / CH); y <= Math.floor(n / CH); y++) out.push([x, y]); return out;
  }
  const covered = (c) => c.z >= FROM && cellsIn(lngAt(c.x, c.z), latAt(c.y + 1, c.z), lngAt(c.x + 1, c.z), latAt(c.y, c.z)).every(([x, y]) => have.has(`${x},${y}`));

  // Places on the map as numbers from 0 to 1, so drawing a piece needs no more map maths.
  const mx = (lng) => (lng + 180) / 360, my = (lat) => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2;
  function take(f) {
    f.lines.forEach((l) => {
      const g = l.geometry.coordinates, p = l.properties, id = `${p.t}${g.length}${g[0]}${g[g.length - 1]}`; if (lines.has(id)) return;
      const xy = new Float64Array(g.length * 2); let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
      g.forEach((q, i) => { const x = xy[i * 2] = mx(q[0]), y = xy[i * 2 + 1] = my(q[1]); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; });
      lines.set(id, { t: p.t, c: p.c, m: p.m ? p.m.split(',') : null, xy, x0, y0, x1, y1 });
    });
    f.names.forEach((n) => { const c = n.geometry.coordinates; names.set(n.properties.n + c, { n: n.properties.n, e: n.properties.e, h: n.properties.h, hut: n.properties.hut, at: L.latLng(c[1], c[0]) }); });
  }

  // ---------- trail markings: small signs along the way, never on top of each other ----------
  const COL = { red: '#D7263D', blue: '#1E5FD0', yellow: '#F2B705', green: '#2E9E4F', orange: '#F08A00', black: '#1b2430', purple: '#8B3FD1', brown: '#8A5A2B' };
  let signs = null, signsAt = '';
  function signsFor(z) {
    const k = `${z}|${lines.size}`; if (signsAt === k) return signs; signsAt = k; signs = [];
    const W = SIZE * 2 ** z, used = new Map(), GAP = 84;
    const free = (x, y) => { const i = Math.floor(x / GAP), j = Math.floor(y / GAP); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const q of used.get(`${i + a},${j + b}`) || []) if (Math.hypot(q[0] - x, q[1] - y) < GAP) return false; return true; };
    lines.forEach((l) => {
      if (l.t !== 'trail' || !l.m) return;
      let len = 0; const p = l.xy, D = [0];
      for (let i = 2; i < p.length; i += 2) D.push(len += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]) * W);
      if (len < 26) return;
      const n = Math.max(1, Math.round(len / 230));
      for (let s = 0; s < n; s++) {
        const d = len * (s + 0.5) / n; let i = 1; while (i < D.length - 1 && D[i] < d) i++;
        const u = (d - D[i - 1]) / (D[i] - D[i - 1] || 1), x = (p[i * 2 - 2] + (p[i * 2] - p[i * 2 - 2]) * u) * W, y = (p[i * 2 - 1] + (p[i * 2 + 1] - p[i * 2 - 1]) * u) * W;
        if (!free(x, y)) continue;
        const c = `${Math.floor(x / GAP)},${Math.floor(y / GAP)}`; used.has(c) ? used.get(c).push([x, y]) : used.set(c, [[x, y]]);
        signs.push({ x, y, m: l.m });
      }
    });
    return signs;
  }
  function sign(k, x, y, m) {
    const [c, shape] = m.split('_'); x -= 7; y -= 7;
    k.fillStyle = '#fff'; k.strokeStyle = 'rgba(15,42,68,.55)'; k.lineWidth = 1; k.beginPath(); k.rect(x, y, 14, 14); k.fill(); k.stroke();
    k.fillStyle = k.strokeStyle = COL[c]; k.beginPath();
    if (shape === 'triangle') { k.moveTo(x + 7, y + 2.5); k.lineTo(x + 12, y + 11.5); k.lineTo(x + 2, y + 11.5); k.fill(); }
    else if (shape === 'cross') { k.rect(x + 5.4, y + 2, 3.2, 10); k.rect(x + 2, y + 5.4, 10, 3.2); k.fill(); }
    else if (shape === 'dot') { k.arc(x + 7, y + 7, 4, 0, 7); k.fill(); }
    else if (shape === 'circle') { k.lineWidth = 2.2; k.arc(x + 7, y + 7, 3.8, 0, 7); k.stroke(); }
    else if (shape === 'bar') { k.rect(x + 1, y + 5, 12, 4); k.fill(); }
    else { k.rect(x + 5, y + 1, 4, 12); k.fill(); }
  }

  // ---------- the lines ----------
  const wide = (z, a, b) => a + (b - a) * Math.max(0, Math.min(1, (z - 12) / 4));
  const Lines = L.GridLayer.extend({
    options: { tileSize: SIZE, minZoom: FROM, maxZoom: 19, zIndex: 300, pane: 'tilePane', attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' },
    createTile(c) {
      const el = document.createElement('canvas'), q = 2; el.width = el.height = SIZE * q;
      if (!covered(c)) return el;
      const k = el.getContext('2d'), n = 2 ** c.z, W = SIZE * n, ox = c.x * SIZE, oy = c.y * SIZE, pad = 12 / W, z = c.z; k.scale(q, q); k.lineCap = k.lineJoin = 'round';
      const box = [c.x / n - pad, c.y / n - pad, (c.x + 1) / n + pad, (c.y + 1) / n + pad], here = { trail: [], piste: [], tour: [], lift: [] };
      const trails = on('trails'), ski = on('ski');
      lines.forEach((l) => { if ((l.t === 'trail' ? trails : ski) && l.x1 >= box[0] && l.x0 <= box[2] && l.y1 >= box[1] && l.y0 <= box[3]) here[l.t].push(l); });
      const draw = (list, colour, width, dash, off) => list.forEach((l) => {
        k.strokeStyle = colour || l.c; k.lineWidth = width; k.setLineDash(dash || []); k.lineDashOffset = off || 0; k.beginPath();
        for (let i = 0; i < l.xy.length; i += 2) k.lineTo(l.xy[i] * W - ox, l.xy[i + 1] * W - oy); k.stroke();
      });
      draw(here.trail, 'rgba(255,255,255,.85)', wide(z, 4, 6)); draw(here.trail, null, wide(z, 2, 3.2));
      draw(here.piste, 'rgba(255,255,255,.9)', wide(z, 4.6, 9)); draw(here.piste, null, wide(z, 2.8, 6.2));
      draw(here.tour, 'rgba(255,255,255,.9)', wide(z, 4.4, 6.4)); k.lineCap = 'butt'; draw(here.tour, null, wide(z, 2.4, 3.6), [6, 5]);
      k.lineCap = 'round'; draw(here.lift, 'rgba(255,255,255,.8)', 3.8); draw(here.lift, '#1b2430', 2); k.lineCap = 'butt'; draw(here.lift, '#1b2430', 7, [3, 23], -10); draw(here.lift, '#fff', 3.6, [1.4, 24.6], -10.8);
      if (trails && z >= 13) signsFor(z).forEach((s) => { const x = s.x - ox, y = s.y - oy; if (x > -30 && y > -12 && x < SIZE + 30 && y < SIZE + 12) s.m.forEach((m, i) => sign(k, x + (i - (s.m.length - 1) / 2) * 15, y, m)); });
      return el;
    }
  });
  const layer = new Lines();
  const rasters = ['trails', 'ski'].map((k) => T.overlayLayer(k));
  const swap = (r) => Object.values(r._tiles || {}).forEach((t) => { t.el.style.display = covered(t.coords) ? 'none' : ''; });
  rasters.forEach((r) => r.on('tileloadstart', (e) => { e.tile.style.display = covered(e.coords) ? 'none' : ''; }));

  // ---------- names of peaks and huts, on the satellite picture (the other maps print their own) ----------
  map.createPane('placeNames').style.cssText = 'z-index:450;pointer-events:none';
  const shown = new Map(), probe = document.createElement('canvas').getContext('2d');
  function label() {
    const want = new Map(), z = map.getZoom();
    if (T.base().id === 'satellite' && z >= FROM && !T.is3d()) {
      const b = map.getBounds().pad(0.1), boxes = [], room = Math.round(map.getSize().x * map.getSize().y / 26000) + 6; probe.font = '700 12px Inter, sans-serif';
      for (const [id, n] of [...names].filter(([, n]) => b.contains(n.at)).sort((a, c) => c[1].h - a[1].h)) {
        if (want.size >= room) break;
        const p = map.latLngToContainerPoint(n.at), w = Math.min(190, probe.measureText(n.n).width + (n.e ? 32 : 0)) / 2 + 6, r = [p.x - w, p.y - 24, p.x + w, p.y + 8];
        if (boxes.some((o) => o[0] < r[2] && o[2] > r[0] && o[1] < r[3] && o[3] > r[1])) continue;
        boxes.push(r); want.set(id, n);
      }
    }
    shown.forEach((m, id) => { if (!want.has(id)) { m.remove(); shown.delete(id); } });
    want.forEach((n, id) => {
      if (shown.has(id)) return;
      const d = document.createElement('div'); d.className = 'pName' + (n.hut ? ' hut' : ''); d.translate = false;
      const t = document.createElement('span'); t.textContent = n.n; if (n.e) { const h = document.createElement('i'); h.textContent = ` ${n.e}`; t.append(h); } d.append(t);
      shown.set(id, L.marker(n.at, { pane: 'placeNames', interactive: false, keyboard: false, icon: L.divIcon({ className: '', html: d, iconSize: [0, 0] }) }).addTo(map));
    });
  }

  // ---------- fetching, one area at a time, nearest first ----------
  let busy = false, wait = 0;
  const wanted = () => on('trails') || on('ski') || T.base().id === 'satellite';
  async function load() {
    if (busy || T.is3d() || map.getZoom() < FROM || !wanted()) return; busy = true;
    let failed = false;
    try {
      const b = map.getBounds(), c = map.getCenter();
      const list = cellsIn(b.getWest(), b.getSouth(), b.getEast(), b.getNorth()).filter(([x, y]) => !have.has(`${x},${y}`))
        .sort((p, q) => Math.hypot((p[0] + 0.5) * CW - c.lng, (p[1] + 0.5) * CH - c.lat) - Math.hypot((q[0] + 0.5) * CW - c.lng, (q[1] + 0.5) * CH - c.lat)).slice(0, 8);
      for (const [x, y] of list) {
        const f = await R.cell(x, y); have.add(`${x},${y}`); take(f);
        if (map.hasLayer(layer)) layer.redraw(); rasters.forEach(swap); label();
        if (!map.getBounds().intersects([[y * CH, x * CW], [(y + 1) * CH, (x + 1) * CW]])) break; // moved on meanwhile
      }
    } catch { failed = true; }
    busy = false; later(failed ? 25e3 : 900, failed);
  }
  function later(ms, again) {
    clearTimeout(wait); if (!again) { const b = map.getBounds(); if (map.getZoom() < FROM || cellsIn(b.getWest(), b.getSouth(), b.getEast(), b.getNorth()).every(([x, y]) => have.has(`${x},${y}`))) return; }
    wait = setTimeout(load, ms);
  }
  map.on('moveend', () => { label(); later(500); });
  map.on('layeradd layerremove', (e) => { if (Object.values(T.bases()).some((b) => b.layer === e.layer)) setTimeout(() => { label(); later(300); }, 0); });
  let was = '';
  const sync = () => {
    const now = `${on('trails')}${on('ski')}`; if (now === was) return; was = now;
    if (on('trails') || on('ski')) { map.hasLayer(layer) ? layer.redraw() : layer.addTo(map); } else layer.remove();
    rasters.forEach(swap); later(200);
  };
  document.addEventListener('tura:overlays', sync); sync(); label();

  // The best-known place near a point, for naming a route: a peak or hut close to it.
  window.TuraPlaces = {
    // For "Save this area for offline": keeps the lines and names of what is on screen.
    keep: (b) => Promise.all(cellsIn(b.getWest(), b.getSouth(), b.getEast(), b.getNorth()).slice(0, 12).map(([x, y]) => R.cell(x, y).catch(() => null))),
    near: async (lat, lng, far) => {
    let f; try { f = await Promise.race([R.cell(Math.floor(lng / CW), Math.floor(lat / CH)), new Promise((_, no) => setTimeout(no, 12e3))]); } catch { return null; }
    const here = L.latLng(lat, lng), list = f.names.map((n) => ({ n: n.properties.n, d: here.distanceTo(L.latLng(n.geometry.coordinates[1], n.geometry.coordinates[0])) })).filter((x) => x.d <= far).sort((a, b) => a.d - b.d);
    return list.length ? list[0].n : null;
    }
  };
})();
