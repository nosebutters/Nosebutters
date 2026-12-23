/* What makes the 3D view rich: snowy winter look, real sun and mountain shadows for any hour, crisp trails,
   ski slopes and lifts, names of peaks and huts, the slope colours of the flat map, and flying along a route.
   view3d.js opens and closes the view; this file fills it. */
window.TuraRelief = (() => {
  'use strict';
  const T = window.Tura; if (!T) return null;
  const { el, toast } = T, KEY = (window.TURA_CONFIG || {}).MAPY_KEY, G = window.TuraTerrain;
  const lite = matchMedia('(pointer: coarse), (max-width: 800px)').matches;
  const RAD = Math.PI / 180;
  let gl = null, box = null, panel = null;

  // ---------- helpers in the background, and the map pieces they make ----------
  const crew = []; let seq = 0; const waiting = new Map();
  function ask(job) {
    if (!crew.length) for (let i = 0; i < (lite ? 2 : Math.min(4, Math.max(2, (navigator.hardwareConcurrency || 4) - 2))); i++) {
      const w = new Worker('relief-worker.js?v=95'); w.load = 0;
      w.onmessage = ({ data }) => { const p = waiting.get(data.id); w.load--; waiting.delete(data.id); if (p) data.err ? p.no(new Error(data.err)) : p.ok(data.im); };
      crew.push(w);
    }
    // Neighbouring pieces go to the same helper, because they share heights.
    const w = crew.reduce((a, b) => (b.load < a.load - 3 ? b : a), crew[((job.x >> 1) + (job.y >> 1)) % crew.length]);
    const id = ++seq; w.load++;
    return new Promise((ok, no) => { waiting.set(id, { ok, no }); w.postMessage({ id, ...job }); });
  }
  let known = false;
  function protocols() {
    if (known) return; known = true;
    const parts = (url) => { const u = new URL(url.replace(/^\w+:\/\//, 'https://x/')), [, kind, z, x, y] = u.pathname.split('/'); return { kind, z: +z, x: +x, y: +y, q: Object.fromEntries([...u.searchParams].map(([k, v]) => [k, +v])) }; };
    maplibregl.addProtocol('relief', async (r) => { const p = parts(r.url); return { data: await ask({ kind: p.kind, z: p.z, x: p.x, y: p.y, ...p.q }) }; });
    // The colour layers of the flat map, drawn by the same code.
    maplibregl.addProtocol('flat', (r) => new Promise((ok, no) => { const p = parts(r.url); G[p.kind].createTile(L.extend(L.point(p.x, p.y), { z: p.z }), (e, c) => (e ? no(e) : createImageBitmap(c).then((data) => ok({ data }), no))); }));
  }

  // ---------- settings ----------
  // Where snow is drawn from, by month. A starting point for the slider, not a measurement.
  const LINE = [900, 900, 1200, 1600, 2100, 2800, 3000, 3000, 2800, 2200, 1700, 1200];
  const saved = JSON.parse(localStorage.getItem('tura.look3d') || '{}');
  const set = { look: saved.look || null, line: LINE[new Date().getMonth()], day: null, min: null, open: saved.open !== undefined ? saved.open : !lite };
  const keep = () => localStorage.setItem('tura.look3d', JSON.stringify({ look: set.look, open: set.open }));

  // ---------- the sun ----------
  function sunAt(t, lat, lng) {
    const d = t / 864e5 + 2440587.5 - 2451545, g = (357.529 + 0.98560028 * d) * RAD, q = 280.459 + 0.98564736 * d, l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, e = 23.439 * RAD;
    const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l)), ha = ((18.697374558 + 24.06570982441908 * d) * 15 + lng) * RAD - ra, f = lat * RAD;
    return { alt: Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(ha)) / RAD, az: (Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(f) - Math.sin(f) * Math.cos(ha)) / RAD + 360) % 360 };
  }
  const midnight = () => { const d = set.day ? new Date(set.day + 'T00:00') : new Date(); d.setHours(0, 0, 0, 0); return +d; };
  const here = () => { const c = T.center(); return sunAt(midnight() + set.min * 6e4, c.lat, c.lng); };
  const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.round(m) % 60).padStart(2, '0')}`;
  function daylight() { // sunrise and sunset in minutes of the day
    const c = T.center(), t0 = midnight(); let up = null, down = null;
    for (let m = 0; m < 1440; m += 5) { const a = sunAt(t0 + m * 6e4, c.lat, c.lng).alt > -0.8; if (a && up == null) up = m; if (a) down = m; }
    return up == null ? [480, 960] : [up, down];
  }
  function sky(alt) {
    const mix = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
    const day = Math.max(0, Math.min(1, (alt - 2) / 16)), dark = Math.max(0, Math.min(1, -alt / 7));
    const top = mix(mix('#5F86BE', '#4E93DB', day), '#0A1430', dark), low = mix(mix('#F3BE94', '#DCEAF6', day), '#1A2748', dark);
    return { 'sky-color': top, 'horizon-color': low, 'fog-color': mix(low, '#C9DAEA', day * 0.4), 'sky-horizon-blend': 0.7, 'horizon-fog-blend': 0.55, 'fog-ground-blend': 0.72, 'atmosphere-blend': 0 };
  }

  // ---------- the style ----------
  const sunUrl = () => { const s = here(); return `relief://sun/{z}/{x}/{y}?az=${s.az.toFixed(1)}&alt=${s.alt.toFixed(1)}`; };
  const winterUrl = () => `relief://winter/{z}/{x}/{y}?line=${set.line}`;
  const EMPTY = { type: 'FeatureCollection', features: [] };
  const COLOURS = ['slope', 'aspect', 'today', 'snow'];
  const vis = (on) => ({ visibility: on ? 'visible' : 'none' });
  const ov = (k) => T.overlayIds().includes(k);
  function style(fine) {
    protocols();
    if (!set.look) set.look = T.mode() === 'ski' && ![5, 6, 7, 8].includes(new Date().getMonth()) ? 'winter' : T.base().id === 'satellite' ? 'satellite' : 'map';
    if (set.min == null) { const n = new Date(), m = n.getHours() * 60 + n.getMinutes(), [a, b] = daylight(); set.min = m > a + 60 && m < b - 45 ? Math.round(m / 10) * 10 : 660; }
    const esri = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
    const ras = (tiles, o) => ({ type: 'raster', tiles: [tiles], tileSize: 256, ...o });
    return {
      version: 8,
      sources: {
        dem: { type: 'raster-dem', tiles: ['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'], tileSize: 512, maxzoom: fine && !lite ? 14 : 12, encoding: 'terrarium', attribution: 'Terrain <a href="https://mapterhorn.com/attribution" target="_blank" rel="noopener">© Mapterhorn</a>' },
        map: ras(KEY ? `https://api.mapy.com/v1/maptiles/outdoor/256/{z}/{x}/{y}?apikey=${encodeURIComponent(KEY)}` : 'https://a.tile.opentopomap.org/{z}/{x}/{y}.png', { maxzoom: 17, attribution: KEY ? '<a href="https://api.mapy.com/copyright" target="_blank" rel="noopener">© Seznam.cz a.s. and others</a>' : '© OpenStreetMap, OpenTopoMap' }),
        satellite: ras(esri, { maxzoom: 17, attribution: 'Imagery © Esri' }),
        winter: ras(winterUrl(), { minzoom: 5, maxzoom: lite ? 15 : 16, attribution: 'Imagery © Esri, snow drawn by Tura' }),
        sunA: ras(sunUrl(), { minzoom: 7, maxzoom: 13 }), sunB: ras(sunUrl(), { minzoom: 7, maxzoom: 13 }),
        ...Object.fromEntries(COLOURS.map((k) => [`c-${k}`, ras(`flat://${k}/{z}/{x}/{y}`, { minzoom: k === 'snow' ? 6 : 11, maxzoom: k === 'snow' ? 11 : 14 })])),
        trails: ras('https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png', { minzoom: 10, maxzoom: 17, attribution: '<a href="https://hiking.waymarkedtrails.org" target="_blank" rel="noopener">Waymarked Trails</a>' }),
        ski: ras('https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png', { minzoom: 10, maxzoom: 17, attribution: '<a href="https://www.opensnowmap.org" target="_blank" rel="noopener">OpenSnowMap</a>' }),
        lines: { type: 'geojson', data: EMPTY, attribution: '© OpenStreetMap' }, names: { type: 'geojson', data: EMPTY }
      },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#c9d6e2' } },
        ...['map', 'satellite', 'winter'].map((k) => ({ id: `look-${k}`, type: 'raster', source: k, layout: vis(set.look === k) })),
        ...COLOURS.map((k) => ({ id: `c-${k}`, type: 'raster', source: `c-${k}`, layout: vis(ov(k)), paint: { 'raster-opacity': k === 'today' ? 0.62 : 0.55 } })),
        { id: 'sunA', type: 'raster', source: 'sunA', paint: { 'raster-opacity': 1, 'raster-opacity-transition': { duration: 260 }, 'raster-fade-duration': 150 } },
        { id: 'sunB', type: 'raster', source: 'sunB', layout: vis(false), paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 260 }, 'raster-fade-duration': 0 } },
        { id: 'ski', type: 'raster', source: 'ski', minzoom: 10.5, layout: vis(ov('ski')) },
        { id: 'trails', type: 'raster', source: 'trails', minzoom: 10.5, layout: vis(ov('trails')), paint: { 'raster-opacity': 0.9 } },
        ...lineLayers(),
        { id: 'names', type: 'symbol', source: 'names', layout: { 'icon-image': ['get', 'img'], 'icon-anchor': 'bottom', 'icon-size': 0.5, 'symbol-sort-key': ['-', 0, ['get', 'h']], 'icon-padding': 4 } }
      ],
      terrain: { source: 'dem', exaggeration: 1.2 }, sky: sky(here().alt)
    };
  }
  function lineLayers() {
    const w = (a, b) => ['interpolate', ['linear'], ['zoom'], 11, a, 15, b], round = { 'line-cap': 'round', 'line-join': 'round' };
    const l = (id, kind, paint, on, extra = {}) => ({ id, type: 'line', source: 'lines', filter: ['==', ['get', 't'], kind], layout: { ...round, ...vis(ov(on)), ...extra }, paint });
    return [
      l('trail-edge', 'trail', { 'line-color': '#fff', 'line-width': w(2.4, 6), 'line-opacity': 0.85 }, 'trails'),
      l('trail', 'trail', { 'line-color': ['get', 'c'], 'line-width': w(1.2, 3.4) }, 'trails'),
      l('piste-edge', 'piste', { 'line-color': '#fff', 'line-width': w(3.2, 13), 'line-opacity': 0.9 }, 'ski'),
      l('piste', 'piste', { 'line-color': ['get', 'c'], 'line-width': w(1.8, 9) }, 'ski'),
      l('tour-edge', 'tour', { 'line-color': '#fff', 'line-width': w(2.6, 6.5), 'line-opacity': 0.9 }, 'ski'),
      l('tour', 'tour', { 'line-color': '#D6249F', 'line-width': w(1.4, 3.6), 'line-dasharray': [1.6, 1.6] }, 'ski', { 'line-cap': 'butt' }),
      l('lift', 'lift', { 'line-color': '#1b2430', 'line-width': w(1.4, 3.4) }, 'ski'),
      l('lift-dots', 'lift', { 'line-color': '#fff', 'line-width': w(3.2, 7), 'line-dasharray': [0.35, 5] }, 'ski', { 'line-cap': 'butt' })
    ];
  }

  // ---------- trails, slopes, lifts, peaks and huts as real lines and names (OpenStreetMap) ----------
  const CW = 0.24, CH = 0.18, cells = new Map(); let busy = false, okCells = new Set();
  const PISTE = { novice: '#2E9E4F', easy: '#1E6FD6', intermediate: '#D7263D', advanced: '#15191f', expert: '#15191f', freeride: '#F08A00' };
  const TRAIL = { red: '#D7263D', blue: '#1E5FD0', yellow: '#E0A800', green: '#2E9E4F', orange: '#F08A00', black: '#222', purple: '#8B3FD1', brown: '#8A5A2B' };
  // Romania is prepared ahead (tools/osm.py), so it comes at once. The rest is asked from the public OpenStreetMap servers.
  let index = null;
  async function ready(cx, cy) {
    if (!index) { index = fetch('data/osm/index.json').then((r) => (r.ok ? r.json() : null)).then((j) => j && { full: new Set(j.full), empty: new Set(j.empty) }); index.catch(() => { index = null; }); }
    let d; try { const i = await index, k = `${cx},${cy}`; if (!i) return null; if (i.empty.has(k)) return { lines: [], names: [] }; if (!i.full.has(k)) return null; const r = await fetch(`data/osm/${cx}_${cy}.json`); if (!r.ok) return null; d = await r.json(); } catch { return null; }
    const colours = { l: () => '#1b2430', s: () => '#D6249F', p: (x) => (x === 'nordic' ? '#0E9488' : PISTE[x] || '#1E6FD6'), h: (x) => TRAIL[x] || '#8B3FD1' }, kinds = { l: 'lift', s: 'tour', p: 'piste', h: 'trail' };
    return {
      lines: d.l.map(([t, key, m, n, q]) => { const g = []; let x = 0, y = 0; for (let i = 0; i < q.length; i += 2) { x += q[i]; y += q[i + 1]; g.push([x / 1e5, y / 1e5]); } return { type: 'Feature', properties: { t: kinds[t], c: colours[t](key), n, ...(m ? { m } : {}) }, geometry: { type: 'LineString', coordinates: g } }; }),
      names: d.n.map(([n, e, hut, x, y]) => ({ type: 'Feature', properties: { n, h: hut ? e + 700 : e, e, hut: !!hut }, geometry: { type: 'Point', coordinates: [x, y] } }))
    };
  }
  async function cell(cx, cy) {
    const k = `${cx},${cy}`; if (cells.has(k)) return cells.get(k);
    const url = `https://tura.local/osm3d/5/${k}`, store = await caches.open('tura-data-v1').catch(() => null), hit = store && await store.match(url);
    let j = hit && await hit.json(), fresh = j && Date.now() - j.at < 14 * 864e5;
    if (!fresh) try {
      const own = await ready(cx, cy); if (own) { if (store) store.put(url, new Response(JSON.stringify({ at: Date.now(), f: own }))).catch(() => {}); cells.set(k, own); return own; }
      const bb = `${(cy * CH).toFixed(3)},${(cx * CW).toFixed(3)},${((cy + 1) * CH).toFixed(3)},${((cx + 1) * CW).toFixed(3)}`;
      const r = await window.overpass(`[out:json][timeout:30][bbox:${bb}];rel[route~"^(hiking|foot)$"]->.r;.r out body;way(r.r);out ids geom;(way["piste:type"~"^(downhill|skitour|nordic)$"];way[aerialway~"^(cable_car|gondola|mixed_lift|chair_lift|drag_lift|t-bar|j-bar|platter|rope_tow|magic_carpet)$"];);out tags geom;(node[natural=peak][name];node[tourism~"^(alpine_hut|wilderness_hut)$"][name];);out;way[tourism~"^(alpine_hut|wilderness_hut)$"][name];out tags center;`);
      j = { at: Date.now(), f: shape(r.elements) };
      if (store) store.put(url, new Response(JSON.stringify(j))).catch(() => {});
    } catch (e) { if (!j) throw e; }
    cells.set(k, j.f); return j.f;
  }
  function shape(els) {
    const colour = new Map(), marks = new Map(), lines = [], names = [], r5 = (v) => Math.round(v * 1e5) / 1e5;
    els.filter((e) => e.type === 'relation').forEach((r) => {
      // The painted marking, such as a red triangle: it gives the line its colour, and the flat map its signs.
      const sym = ((r.tags || {})['osmc:symbol'] || '').split(':'), paint = sym.slice(2, 4).find((x) => /^(red|blue|yellow|green|orange|black|purple|brown)_(stripe|triangle|cross|dot|circle|bar)$/.test(x));
      const c = TRAIL[(paint || '').split('_')[0]] || TRAIL[sym[0]] || TRAIL[(r.tags || {}).colour] || '#8B3FD1'; (r.members || []).forEach((m) => { if (m.type === 'way' && !(colour.has(m.ref) && c === '#8B3FD1')) colour.set(m.ref, c); });
      if (paint) (r.members || []).forEach((m) => { if (m.type === 'way') { const s = marks.get(m.ref) || []; if (s.length < 2 && !s.includes(paint)) s.push(paint); marks.set(m.ref, s); } }); });
    els.forEach((e) => {
      const t = e.tags || {};
      if (e.type === 'way' && e.geometry) {
        const g = e.geometry.filter(Boolean).map((p) => [r5(p.lon), r5(p.lat)]); if (g.length < 2) return;
        const add = (k, c) => lines.push({ type: 'Feature', properties: { t: k, c, n: t.name || t['piste:name'] || '', ...(k === 'trail' && marks.has(e.id) ? { m: marks.get(e.id).join(',') } : {}) }, geometry: { type: 'LineString', coordinates: g } });
        if (t.aerialway) add('lift', '#1b2430'); else if (t['piste:type'] === 'skitour') add('tour', '#D6249F');
        else if (t['piste:type']) add('piste', t['piste:type'] === 'nordic' ? '#0E9488' : PISTE[t['piste:difficulty']] || '#1E6FD6'); else if (colour.has(e.id)) add('trail', colour.get(e.id));
      } else if (t.name && (t.natural === 'peak' || t.tourism)) {
        const p = e.type === 'node' ? [e.lon, e.lat] : e.center ? [e.center.lon, e.center.lat] : null, h = Math.round(parseFloat(t.ele)) || 0; if (!p) return;
        names.push({ type: 'Feature', properties: { n: t.name.slice(0, 28), h: t.tourism ? h + 700 : h, e: h, hut: !!t.tourism }, geometry: { type: 'Point', coordinates: p } });
      }
    });
    return { lines, names };
  }
  // Names are drawn as small pictures, so no font files have to be downloaded.
  function namePic(id) {
    const [, hut, n, e] = id.split('|'), k = 2 * Math.min(2, Math.max(1, window.devicePixelRatio || 1)) / 2, c = document.createElement('canvas'), x = c.getContext('2d'), F = (w, s) => `${w} ${s * k}px Inter, sans-serif`;
    x.font = F(700, 24); const a = x.measureText(n).width; x.font = F(500, 21); const b = e !== '0' ? x.measureText(` ${e}`).width : 0;
    c.width = Math.ceil(a + b + 24 * k); c.height = 54 * k;
    x.lineJoin = 'round'; x.textBaseline = 'middle'; x.strokeStyle = 'rgba(255,255,255,.92)'; x.lineWidth = 6 * k;
    const put = (t, px, font, col) => { x.font = font; x.strokeText(t, px, 16 * k); x.fillStyle = col; x.fillText(t, px, 16 * k); };
    put(n, 12 * k, F(700, 24), hut === '1' ? '#7A3E0C' : '#0F2A44'); if (b) put(` ${e}`, 12 * k + a, F(500, 21), '#3d5268');
    const m = c.width / 2, y = 52 * k; x.beginPath();
    if (hut === '1') { x.moveTo(m - 9 * k, y); x.lineTo(m - 9 * k, y - 9 * k); x.lineTo(m, y - 18 * k); x.lineTo(m + 9 * k, y - 9 * k); x.lineTo(m + 9 * k, y); } else { x.moveTo(m - 9 * k, y); x.lineTo(m, y - 15 * k); x.lineTo(m + 9 * k, y); }
    x.closePath(); x.lineWidth = 4 * k; x.stroke(); x.fillStyle = hut === '1' ? '#B45F17' : '#0F2A44'; x.fill();
    return { data: x.getImageData(0, 0, c.width, c.height), k };
  }
  async function vectors() {
    if (!gl || busy || gl.getZoom() < 10.8) return; busy = true;
    const me = gl, c = gl.getCenter(), z = gl.getZoom(), rx = z > 12.5 ? 0.09 : 0.15, ry = rx * 0.7, want = [];
    for (let x = Math.floor((c.lng - rx) / CW); x <= Math.floor((c.lng + rx) / CW); x++) for (let y = Math.floor((c.lat - ry) / CH); y <= Math.floor((c.lat + ry) / CH); y++) want.push([x, y]);
    want.sort((a, b) => Math.hypot((a[0] + 0.5) * CW - c.lng, (a[1] + 0.5) * CH - c.lat) - Math.hypot((b[0] + 0.5) * CW - c.lng, (b[1] + 0.5) * CH - c.lat));
    let failed = false;
    for (const [x, y] of want) {
      const k = `${x},${y}`; if (okCells.has(k)) continue;
      try { await cell(x, y); } catch { failed = true; break; }
      if (gl !== me) { busy = false; return; }
      okCells.add(k); paintVectors();
    }
    busy = false; if (gl === me) { crisp(); if (failed) setTimeout(vectors, 25e3); }
  }
  function paintVectors() {
    const seen = new Set(), once = (f, key) => (seen.has(key) ? false : seen.add(key)), lines = [], names = [];
    okCells.forEach((k) => { const f = cells.get(k); if (!f) return;
      f.lines.forEach((l) => { const g = l.geometry.coordinates; if (once(l, `${l.properties.t}${g.length}${g[0]}${g[g.length - 1]}`)) lines.push(l); });
      f.names.forEach((n) => { if (once(n, n.properties.n + n.geometry.coordinates)) names.push({ ...n, properties: { h: n.properties.h, img: `n|${n.properties.hut ? 1 : 0}|${n.properties.n.replace(/\|/g, '/')}|${n.properties.e}` } }); }); });
    gl.getSource('lines').setData({ type: 'FeatureCollection', features: lines }); gl.getSource('names').setData({ type: 'FeatureCollection', features: names });
    crisp();
  }
  // The blurry picture version of trails and slopes is only shown where the real lines are missing.
  function crisp() {
    if (!gl || !gl.getLayer('trails')) return;
    const c = gl.getCenter(), have = okCells.has(`${Math.floor(c.lng / CW)},${Math.floor(c.lat / CH)}`) && gl.getZoom() >= 10.8;
    ['ski', 'trails'].forEach((k) => gl.setLayoutProperty(k, 'visibility', ov(k) && !have ? 'visible' : 'none'));
  }

  // ---------- changing things while the view is open ----------
  let front = 'sunA', sunJob = 0, sunShown = '';
  function relight() {
    if (!gl) return; const s = here(); gl.setSky(sky(s.alt)); showTime();
    const url = sunUrl(); if (url === sunShown) return Promise.resolve(); sunShown = url;
    // The new light is prepared out of sight, then faded in.
    const back = front === 'sunA' ? 'sunB' : 'sunA', my = ++sunJob, me = gl;
    gl.setLayoutProperty(back, 'visibility', 'visible'); gl.getSource(back).setTiles([url]);
    return new Promise((done) => {
      const t0 = Date.now(), look = () => {
        if (gl !== me || my !== sunJob) return done();
        if (!(gl.isSourceLoaded(back) && Date.now() - t0 > 120) && Date.now() - t0 < 6000) return setTimeout(look, 40);
        gl.setPaintProperty(back, 'raster-opacity', 1); gl.setPaintProperty(front, 'raster-opacity', 0);
        const old = front; front = back; setTimeout(() => { if (gl === me && front === back) gl.setLayoutProperty(old, 'visibility', 'none'); done(); }, 280);
      }; look();
    });
  }
  function setLook(k) { set.look = k; keep(); ['map', 'satellite', 'winter'].forEach((x) => gl.setLayoutProperty(`look-${x}`, 'visibility', x === k ? 'visible' : 'none')); drawPanel(); logo(); }
  const logo = () => { const a = box && box.querySelector('.mapyLogo3d'); if (a) a.hidden = set.look !== 'map'; };
  document.addEventListener('tura:overlays', () => {
    if (!gl || !gl.getLayer('names')) return;
    COLOURS.forEach((k) => gl.setLayoutProperty(`c-${k}`, 'visibility', ov(k) ? 'visible' : 'none'));
    ['trail-edge', 'trail'].forEach((k) => gl.setLayoutProperty(k, 'visibility', ov('trails') ? 'visible' : 'none'));
    ['piste-edge', 'piste', 'tour-edge', 'tour', 'lift', 'lift-dots'].forEach((k) => gl.setLayoutProperty(k, 'visibility', ov('ski') ? 'visible' : 'none'));
    crisp();
  });

  // ---------- the small panel: look, sun, snow line, fly ----------
  let ui = {}, playing = 0, flying = null;
  const svg = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const SUN = '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3 7 7M17 17l1.7 1.7M18.7 5.3 17 7M7 17l-1.7 1.7"/>', PLAY = '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>', PAUSE = '<path d="M8.5 6v12M15.5 6v12" stroke-width="3"/>';
  function showTime() { if (!ui.time) return; const [a, b] = daylight(), s = here(); ui.time.textContent = hhmm(set.min); ui.slide.value = set.min; ui.sub.textContent = s.alt < 0 ? 'The sun is down' : `Sun ${Math.round(s.alt)}° high in the ${['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(s.az / 45) % 8]}`; ui.ends.textContent = `${hhmm(a)}–${hhmm(b)}`; }
  function stopPlay() { playing = 0; if (ui.play) { ui.play.innerHTML = svg(PLAY); ui.play.setAttribute('aria-label', 'Play the day'); } }
  async function play() {
    if (playing) return stopPlay(); const my = playing = Date.now(); ui.play.innerHTML = svg(PAUSE); ui.play.setAttribute('aria-label', 'Pause');
    const [a, b] = daylight(); if (set.min >= b - 10 || set.min < a) set.min = a;
    while (playing === my && gl) { await relight(); if (playing !== my) return; await new Promise((r) => setTimeout(r, 60)); if (set.min + 20 > b) return stopPlay(); set.min = Math.round((set.min + 20) / 5) * 5; }
  }
  function drawPanel() {
    stopPlay(); if (!panel) { panel = el('div', 'look3d'); new ResizeObserver(fit).observe(panel); }
    if (panel.parentNode !== box) box.append(panel);
    panel.textContent = ''; ui = {}; panel.classList.toggle('shut', !set.open);
    const head = el('button', 'lookHead'); head.type = 'button'; head.setAttribute('aria-expanded', set.open); head.innerHTML = svg(SUN); head.append(el('span', '', 'Sun and look')); head.onclick = () => { set.open = !set.open; keep(); drawPanel(); };
    const ar = el('i', 'lookArrow'); ar.innerHTML = svg('<path d="m6 9 6 6 6-6"/>'); head.append(ar); panel.append(head);
    const fly = el('button', 'lookFly', 'Stop flying'); fly.type = 'button'; fly.onclick = endFly; fly.hidden = !flying;
    if (set.open) {
      const seg = el('div', 'lookSeg'); [['winter', 'Winter'], ['satellite', 'Satellite'], ['map', 'Map']].forEach(([k, n]) => { const b = el('button', set.look === k ? 'on' : '', n); b.type = 'button'; b.onclick = () => setLook(k); seg.append(b); }); panel.append(seg);
      const row = el('div', 'lookRow'); ui.play = el('button', 'lookPlay'); ui.play.type = 'button'; ui.play.innerHTML = svg(PLAY); ui.play.setAttribute('aria-label', 'Play the day'); ui.play.onclick = play;
      const r = ui.slide = el('input'), [a, b] = daylight(); r.type = 'range'; r.min = Math.max(0, a - 40); r.max = Math.min(1435, b + 40); r.step = 5; r.setAttribute('aria-label', 'Time of day'); let t = 0;
      r.oninput = () => { stopPlay(); set.min = +r.value; showTime(); clearTimeout(t); t = setTimeout(relight, 90); }; ui.time = el('b', 'lookTime'); row.append(ui.play, r, ui.time);
      const info = el('div', 'lookInfo'), day = el('input'); ui.sub = el('span'); ui.ends = el('span'); day.type = 'date'; day.setAttribute('aria-label', 'Day'); const n = new Date(); day.value = set.day || `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
      day.onchange = () => { set.day = day.value || null; drawPanel(); relight(); }; info.append(ui.sub, day); panel.append(row, info);
      if (set.look === 'winter') {
        const s = el('div', 'lookRow'), q = el('input'), v = el('b', 'lookTime', `${set.line} m`); q.type = 'range'; q.min = 0; q.max = 3000; q.step = 50; q.value = set.line; q.setAttribute('aria-label', 'Snow line'); let w = 0;
        q.oninput = () => { v.textContent = `${q.value} m`; clearTimeout(w); w = setTimeout(() => { set.line = +q.value; if (gl) gl.getSource('winter').setTiles([winterUrl()]); }, 160); };
        const lab = el('i', 'lookIc'); lab.innerHTML = svg('<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/>'); s.append(lab, q, v); panel.append(s, el('small', '', 'Snow is drawn above this height. It is a picture, not a measurement.'));
      }
      showTime();
    }
    panel.append(fly); fit();
  }
  const fit = () => document.body.style.setProperty('--look', `${panel && panel.parentNode && gl ? panel.offsetHeight + 8 : 0}px`);

  // ---------- fly along the open route ----------
  function routePts() { const r = window.TuraRoute && TuraRoute.state(); return r && !r.editing && r.route && r.route.pts.length > 1 ? r.route.pts : null; }
  function startFly() {
    const pts = routePts(); if (!pts || !gl) return; if (T.fold) T.fold(true);
    const D = [0]; for (let i = 1; i < pts.length; i++) D.push(D[i - 1] + L.latLng(pts[i - 1]).distanceTo(L.latLng(pts[i])));
    const len = D[D.length - 1]; if (len < 50) return;
    const pos = (d) => { d = Math.max(0, Math.min(len, d)); let i = 1; while (i < D.length - 1 && D[i] < d) i++; const u = (d - D[i - 1]) / (D[i] - D[i - 1] || 1), a = pts[i - 1], b = pts[i]; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; };
    const soft = (d, w) => { let a = 0, b = 0; for (let k = -4; k <= 4; k++) { const p = pos(d + k * w / 4); a += p[0]; b += p[1]; } return [a / 9, b / 9]; };
    const time = Math.max(18, Math.min(75, len / 170)) * 1000, me = gl, dot = new maplibregl.Marker({ element: el('div', 'pin temp') }).setLngLat([pts[0][1], pts[0][0]]).addTo(gl);
    let bear = null, t0 = 0, last = 0;
    const heading = (d) => { const a = soft(d - 60, 250), b = soft(d + 500, 250); return Math.atan2((b[1] - a[1]) * Math.cos(a[0] * RAD), b[0] - a[0]) / RAD; };
    const step = (now) => {
      if (flying !== step) return; if (gl !== me) { flying = null; return; }
      if (!t0) { t0 = last = now; } const k = Math.min(1, (now - t0) / time), d = k * len, c = soft(d + 120, 220), h = d < len - 300 ? heading(d) : bear;
      if (bear == null) bear = h; bear += ((h - bear + 540) % 360 - 180) * Math.min(1, (now - last) / 1400); last = now;
      const p = pos(d); dot.setLngLat([p[1], p[0]]); gl.jumpTo({ center: [c[1], c[0]], bearing: bear, pitch: 66, zoom: lite ? 13.6 : 14 });
      if (k < 1) requestAnimationFrame(step); else endFly();
    };
    step.end = () => dot.remove(); flying = step; drawPanel();
    const s = soft(120, 220); gl.flyTo({ center: [s[1], s[0]], bearing: heading(0), pitch: 66, zoom: lite ? 13.6 : 14, duration: 1800 });
    setTimeout(() => { if (flying === step) requestAnimationFrame(step); }, 1900);
  }
  function endFly() { if (!flying) return; if (flying.end) flying.end(); flying = null; if (gl) drawPanel(); }
  // From the route's own buttons: opens 3D first if needed, and makes room for the view.
  async function fly() {
    if (!routePts()) return; T.closeSheet(); TuraRoute.minimise();
    if (!gl) { document.getElementById('btn3d').click(); for (let i = 0; i < 100 && !(gl && gl.loaded()); i++) { await new Promise((r) => setTimeout(r, 200)); if (gl && i > 40) break; } }
    if (gl && !flying) startFly();
  }
  // The route's panel sits in the same corner: small, it lifts this one; full size, it takes its place.
  const bar = document.getElementById('routeBar');
  if (bar) new ResizeObserver(() => {
    const h = bar.offsetHeight, small = bar.classList.contains('mini');
    document.body.classList.toggle('routeFull', !!h && !small); document.body.style.setProperty('--rbar', `${h && small ? h + 8 : 0}px`);
  }).observe(bar);

  // ---------- opening and closing ----------
  // Finer heights exist for the Alps, but not for Romania. Asking for a missing piece would leave holes.
  async function fineHere(c) {
    const p = L.CRS.EPSG3857.latLngToPoint(L.latLng(c.lat, c.lng), 14).divideBy(256).floor();
    try { return (await fetch(`https://tiles.mapterhorn.com/14/${p.x}/${p.y}.webp`, { signal: AbortSignal.timeout(2500) })).ok; } catch { return false; }
  }
  function attach(map3d, holder) {
    gl = map3d; box = holder; front = 'sunA'; sunShown = sunUrl(); okCells = new Set();
    gl.on('styleimagemissing', (e) => { if (e.id.startsWith('n|') && !gl.hasImage(e.id)) { const p = namePic(e.id); gl.addImage(e.id, p.data, { pixelRatio: p.k }); } });
    gl.on('load', () => { vectors(); });
    gl.on('moveend', () => { if (flying) return; crisp(); vectors(); document.dispatchEvent(new CustomEvent('tura:move3d')); });
    ['mousedown', 'touchstart', 'wheel'].forEach((n) => gl.on(n, () => { if (flying) endFly(); }));
    drawPanel(); logo();
  }
  function detach() { stopPlay(); endFly(); gl = null; ui = {}; document.body.style.setProperty('--look', '0px'); }
  return { cell, CW, CH, style, attach, detach, fineHere, lite, sunAt, fly };
})();
