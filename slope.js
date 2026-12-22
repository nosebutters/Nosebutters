/* Layers worked out in the browser from open terrain-height tiles (about 30 m detail, finer in the Alps):
   steepness, which way slopes face, and the steep slopes named in today's avalanche report.
   Plus snow seen by satellite, put together from the last week of NASA pictures. */
window.TuraTerrain = (() => {
  'use strict';
  const SRC = 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp', S = 512;
  const CREDIT = 'Terrain <a href="https://mapterhorn.com/attribution" target="_blank" rel="noopener">© Mapterhorn</a>';
  const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

  const loadImg = (src) => new Promise((ok, no) => {
    const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => no(new Error('tile')); i.src = src;
  });
  const canvas = (w = 256) => { const c = document.createElement('canvas'); c.width = c.height = w; return c; };

  // Heights of one tile with their rise to the east and to the south, shared by the layers and the tap. Only the latest ones are kept.
  const grids = new Map();
  function heights(z, x, y) {
    const k = `${z}/${x}/${y}`;
    let g = grids.get(k);
    if (g) { grids.delete(k); grids.set(k, g); return g; }
    g = loadImg(L.Util.template(SRC, { z, x, y })).then((img) => {
      const ctx = canvas(S).getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0, S, S);
      const d = ctx.getImageData(0, 0, S, S).data, h = new Float32Array(S * S), dx = new Float32Array(S * S), dy = new Float32Array(S * S), px = pixel(z, y);
      for (let i = 0; i < h.length; i++) h[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
      for (let j = 0, i = 0; j < S; j++) {
        const up = j ? -S : 0, dn = j < S - 1 ? S : 0, ry = S / ((dn - up) * px);
        for (let c = 0; c < S; c++, i++) { const lf = c ? 1 : 0, rt = c < S - 1 ? 1 : 0; dx[i] = (h[i + rt] - h[i - lf]) / ((rt + lf) * px); dy[i] = (h[i + dn] - h[i + up]) * ry; }
      }
      return { h, dx, dy, z };
    });
    grids.set(k, g); g.catch(() => grids.delete(k));
    if (grids.size > 14) grids.delete(grids.keys().next().value);
    return g;
  }
  // Ground size of one height point, in metres.
  const pixel = (z, y) => 40075016.686 * Math.cos(Math.atan(Math.sinh(Math.PI - 2 * Math.PI * (y + 0.5) / 2 ** z))) / 2 ** z / S;
  // Finer heights exist for the Alps, but not for Romania.
  const finest = (lng) => (lng < 17 ? 13 : 12);
  // The heights under a square of the map: x, y and size in tiles of zoom z. Gives the tile and where in it the square starts.
  async function under(z, x, y) {
    let s = Math.min(z, finest(x / 2 ** z * 360 - 180));
    for (;;) { const f = 2 ** (z - s), tx = Math.floor(x / f), ty = Math.floor(y / f); try { return { g: await heights(s, tx, ty), ox: (x / f - tx) * S, oy: (y / f - ty) * S, f }; } catch (e) { if (s-- <= 12) throw e; } }
  }
  // The value between the points.
  function at(g, x, y) {
    x = x < 0 ? 0 : x > S - 1.001 ? S - 1.001 : x; y = y < 0 ? 0 : y > S - 1.001 ? S - 1.001 : y;
    const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * S + i;
    return (g[k] * (1 - u) + g[k + 1] * u) * (1 - v) + (g[k + S] * (1 - u) + g[k + S + 1] * u) * v;
  }
  // Compass direction (0 = north) a slope faces, from its rise to the east and to the south.
  const facing = (dx, dy) => (Math.atan2(-dx, dy) * 180 / Math.PI + 360) % 360;
  const dirOf = (deg) => DIRS[Math.round(deg / 45) % 8];

  // A layer that colours each pixel: paint(coords) gives, possibly later, a function (steepness², dx, dy, height, x, y) => [r, g, b, strength] or nothing.
  const TerrainLayer = L.GridLayer.extend({
    options: { minZoom: 11, maxNativeZoom: 15, maxZoom: 18, opacity: 0.5, tileSize: 256, attribution: CREDIT },
    initialize(paint, opts) { this._paint = paint; L.GridLayer.prototype.initialize.call(this, opts); },
    createTile(coords, done) {
      const c = canvas();
      // 256 pixels at zoom z are half a height tile at zoom z - 1.
      Promise.all([under(coords.z - 1, coords.x / 2, coords.y / 2), this._paint(coords)]).then(([{ g, ox, oy, f }, colour]) => {
        const ctx = c.getContext('2d'), out = ctx.createImageData(256, 256), o = out.data;
        for (let y = 0, k = 0; y < 256; y++) for (let x = 0; x < 256; x++, k += 4) {
          const px = ox + (x + 0.5) / f - 0.5, py = oy + (y + 0.5) / f - 0.5, dx = at(g.dx, px, py), dy = at(g.dy, px, py);
          const col = colour(dx * dx + dy * dy, dx, dy, at(g.h, px, py), x, y);
          if (col) { o[k] = col[0]; o[k + 1] = col[1]; o[k + 2] = col[2]; o[k + 3] = col[3] === undefined ? 255 : col[3]; }
        }
        ctx.putImageData(out, 0, 0); done(null, c);
      }).catch((e) => done(e, c));
      return c;
    }
  });

  // ---------- steepness: yellow 30–35°, orange 35–40°, red 40–45°, purple over 45° ----------
  // Limits as rise over run, squared, so no square root or arctangent is needed for each pixel.
  const sq = (deg) => Math.tan(deg * Math.PI / 180) ** 2;
  const S30 = sq(30), S8 = sq(8), EDGE = sq(28.5);
  // Soft edges. Each colour is already full at its limit, so nothing looks less steep than it is; the milder ones let more of the map through.
  const soft = (s) => Math.round(255 * (s - EDGE) / (S30 - EDGE));
  const BANDS = [[30, [250, 214, 0, 150]], [35, [255, 140, 0, 200]], [40, [240, 40, 40, 235]], [45, [150, 40, 230, 255]]].map(([deg, c]) => [sq(deg), c, sq(deg - 1.2)]);
  const slope = new TerrainLayer(() => (s) => {
    if (s < EDGE) return null; if (s < S30) { const [r, g, b, a] = BANDS[0][1]; return [r, g, b, a * soft(s) / 255]; }
    let i = 3; while (s < BANDS[i][0]) i--;
    const n = BANDS[i + 1]; if (!n || s < n[2]) return BANDS[i][1];
    const t = (s - n[2]) / (n[0] - n[2]); return BANDS[i][1].map((v, k) => v + (n[1][k] - v) * t);
  });

  // ---------- slope direction: blue north, green east, orange south, purple west, blended in between ----------
  const FOUR = [[37, 99, 235], [22, 163, 74], [245, 124, 0], [147, 51, 234]];
  const EIGHT = DIRS.map((_, i) => (i % 2 ? FOUR[(i - 1) / 2].map((v, k) => Math.round((v + FOUR[((i + 1) / 2) % 4][k]) / 2)) : FOUR[i / 2]));
  const aspect = new TerrainLayer(() => (s, dx, dy) => (s < S8 ? null : EIGHT[Math.round(facing(dx, dy) / 45) % 8]), { opacity: 0.5 });

  // ---------- today's avalanche terrain ----------
  // The report's problems as height limits and directions. "Treeline" has no number, so it is taken wide.
  const num = (v, tree) => (v == null || v === '' ? null : /^\d+$/.test(v) ? +v : tree);
  function rules(a) {
    if (!a || a.kind !== 'rating' || (a.until && Date.parse(a.until) < Date.now())) return null;
    return a.problems.filter((p) => !/^(favourable_situation|no_distinct_avalanche_problem)$/.test(p.type)).map((p) => ({
      name: p.name, lo: num(p.elevation.lowerBound, 1700) ?? -500, hi: num(p.elevation.upperBound, 2000) ?? 9000,
      on: DIRS.map((d) => !p.aspects.length || p.aspects.includes(d)) }));
  }
  const reports = new Map();
  async function reportAt(lat, lng) {
    const reg = await Conditions.regionAt(lat, lng); if (!reg) return null;
    const was = reports.get(reg.id); if (was && Date.now() - was.t < 30 * 60e3) return was.a;
    const a = Conditions.avalanche(lat, lng).then((x) => ({ a: x, rules: rules(x) }));
    reports.set(reg.id, { t: Date.now(), a }); a.catch(() => reports.delete(reg.id));
    return a;
  }
  const NAMED = [225, 29, 72], OTHER = [120, 130, 150];
  const today = new TerrainLayer(async (c) => {
    // Neighbouring massifs have their own report, so a wide tile is looked up in several places.
    const n = c.z <= 12 ? 8 : c.z === 13 ? 4 : 2, size = 256 / n, jobs = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const p = L.CRS.EPSG3857.pointToLatLng(L.point((c.x + (i + 0.5) / n) * 256, (c.y + (j + 0.5) / n) * 256), c.z);
      jobs.push(reportAt(p.lat, p.lng).then((r) => (r && r.rules) || []).catch(() => []));
    }
    const at = await Promise.all(jobs);
    return (s, dx, dy, h, x, y) => {
      if (s < EDGE) return null; const full = s >= S30 ? 255 : soft(s);
      const list = at[((y / size) | 0) * n + ((x / size) | 0)]; let d = -1;
      for (const r of list) if (h >= r.lo && h <= r.hi) { if (d < 0) d = Math.round(facing(dx, dy) / 45) % 8; if (r.on[d]) return [...NAMED, full]; }
      return [...OTHER, full];
    };
  }, { opacity: 0.55 });

  // ---------- one point: height, steepness, facing ----------
  async function pointAt(lat, lng) {
    const z = 14, p = L.CRS.EPSG3857.latLngToPoint(L.latLng(lat, lng), z), { g, ox, oy } = await under(z, p.x / 256, p.y / 256);
    const px = ox - 0.5, py = oy - 0.5, mid = at(g.h, px, py), dx = at(g.dx, px, py), dy = at(g.dy, px, py), deg = Math.atan(Math.hypot(dx, dy)) * 180 / Math.PI;
    const face = facing(dx, dy);
    return { height: Math.round(mid), deg: Math.round(deg), face, dir: deg < 5 ? null : dirOf(face) };
  }

  // ---------- snow seen by satellite ----------
  // NASA marks snow only where the sky was clear. One day is full of holes, so seven days of three satellites go together.
  const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/{s}_NDSI_Snow_Cover/default/{d}/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png';
  const SATS = ['VIIRS_NOAA20', 'VIIRS_NOAA21', 'MODIS_Aqua'], NEW = [0, 140, 255, 215], OLD = [120, 200, 255, 175];
  const weeks = new Map();
  let newest = '';
  function week(z, x, y) {
    const today0 = new Date().toISOString().slice(0, 10), k = `${today0}/${z}/${x}/${y}`;
    if (weeks.has(k)) return weeks.get(k);
    const job = (async () => {
      const age = new Uint8Array(65536).fill(99); let ok = 0;
      await Promise.all([0, 1, 2, 3, 4, 5, 6].flatMap((back) => SATS.map(async (s) => {
        const d = new Date(Date.now() - back * 864e5).toISOString().slice(0, 10);
        let img; try { img = await loadImg(L.Util.template(GIBS, { s, d, z, x, y })); } catch { return; } // that day isn't there (yet)
        ok++;
        const ctx = canvas().getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0);
        const p = ctx.getImageData(0, 0, 256, 256).data; let any = 0;
        for (let i = 0; i < 65536; i++) if (p[i * 4 + 3] > 0) { any++; if (back < age[i]) age[i] = back; }
        if (any > 50 && d > newest) newest = d;
      })));
      if (!ok) throw new Error('no pictures');
      const c = canvas(), ctx = c.getContext('2d'), out = ctx.createImageData(256, 256);
      for (let i = 0; i < 65536; i++) if (age[i] < 99) out.data.set(age[i] <= 2 ? NEW : OLD, i * 4);
      ctx.putImageData(out, 0, 0);
      return c;
    })();
    weeks.set(k, job); job.catch(() => weeks.delete(k));
    if (weeks.size > 24) weeks.delete(weeks.keys().next().value);
    return job;
  }
  const SnowLayer = L.GridLayer.extend({
    options: { minZoom: 5, maxZoom: 18, tileSize: 256, opacity: 0.6, attribution: 'Snow: <a href="https://earthdata.nasa.gov/gibs" target="_blank" rel="noopener">NASA GIBS</a>' },
    createTile(c, done) {
      const el = canvas(), up = Math.max(0, c.z - 8), n = 2 ** up;
      week(c.z - up, Math.floor(c.x / n), Math.floor(c.y / n)).then((src) => {
        const size = 256 / n, ctx = el.getContext('2d'); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(src, (c.x % n) * size, (c.y % n) * size, size, size, 0, 0, 256, 256);
        done(null, el);
      }).catch((e) => done(e, el));
      return el;
    }
  });

  return { slope, aspect, today, snow: new SnowLayer(), reportAt, pointAt, newestSnow: () => newest, DIRS };
})();
