/* Layers worked out in the browser from open terrain-height tiles (about 30 m detail in the mountains):
   steepness, which way slopes face, and the steep slopes named in today's avalanche report.
   Plus snow seen by satellite, put together from the last week of NASA pictures. */
window.TuraTerrain = (() => {
  'use strict';
  const SRC = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
  const CREDIT = 'Terrain from <a href="https://registry.opendata.aws/terrain-tiles/">Terrain Tiles</a>';
  const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

  const loadImg = (src) => new Promise((ok, no) => {
    const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => no(new Error('tile')); i.src = src;
  });
  const canvas = (w = 256) => { const c = document.createElement('canvas'); c.width = c.height = w; return c; };

  // Heights of one tile, shared by the layers and the tap. Only the latest ones are kept.
  const grids = new Map();
  function heights(z, x, y) {
    const k = `${z}/${x}/${y}`;
    let g = grids.get(k);
    if (g) { grids.delete(k); grids.set(k, g); return g; }
    g = loadImg(L.Util.template(SRC, { z, x, y })).then((img) => {
      const ctx = canvas().getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, 256, 256).data, h = new Float32Array(65536);
      for (let i = 0; i < h.length; i++) h[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
      return h;
    });
    grids.set(k, g); g.catch(() => grids.delete(k));
    if (grids.size > 60) grids.delete(grids.keys().next().value);
    return g;
  }
  // Ground size of one pixel, in metres.
  const pixel = (z, y) => 40075016.686 * Math.cos(Math.atan(Math.sinh(Math.PI - 2 * Math.PI * (y + 0.5) / 2 ** z))) / 2 ** (z + 8);
  // Compass direction (0 = north) a slope faces, from its rise to the east and to the south.
  const facing = (dx, dy) => (Math.atan2(-dx, dy) * 180 / Math.PI + 360) % 360;
  const dirOf = (deg) => DIRS[Math.round(deg / 45) % 8];

  // A layer that colours each pixel: paint(coords) gives, possibly later, a function (steepness², dx, dy, height, x, y) => [r, g, b] or nothing.
  const TerrainLayer = L.GridLayer.extend({
    options: { minZoom: 11, maxNativeZoom: 14, maxZoom: 18, opacity: 0.55, tileSize: 256, attribution: CREDIT },
    initialize(paint, opts) { this._paint = paint; L.GridLayer.prototype.initialize.call(this, opts); },
    createTile(coords, done) {
      const c = canvas();
      Promise.all([heights(coords.z, coords.x, coords.y), this._paint(coords)]).then(([h, colour]) => {
        const px = pixel(coords.z, coords.y), ctx = c.getContext('2d'), out = ctx.createImageData(256, 256), o = out.data;
        for (let y = 0; y < 256; y++) {
          const up = y ? y - 1 : 0, dn = y < 255 ? y + 1 : 255, ry = 1 / ((dn - up) * px);
          for (let x = 0; x < 256; x++) {
            const lf = x ? x - 1 : 0, rt = x < 255 ? x + 1 : 255;
            const dx = (h[y * 256 + rt] - h[y * 256 + lf]) / ((rt - lf) * px), dy = (h[dn * 256 + x] - h[up * 256 + x]) * ry;
            const col = colour(dx * dx + dy * dy, dx, dy, h[y * 256 + x], x, y);
            if (col) { const k = (y * 256 + x) * 4; o[k] = col[0]; o[k + 1] = col[1]; o[k + 2] = col[2]; o[k + 3] = 255; }
          }
        }
        ctx.putImageData(out, 0, 0); done(null, c);
      }).catch((e) => done(e, c));
      return c;
    }
  });

  // ---------- steepness: yellow 30–35°, orange 35–40°, red 40–45°, purple over 45° ----------
  // Limits as rise over run, squared, so no square root or arctangent is needed for each pixel.
  const sq = (deg) => Math.tan(deg * Math.PI / 180) ** 2;
  const BANDS = [[45, [160, 32, 240]], [40, [255, 45, 45]], [35, [255, 153, 0]], [30, [245, 228, 0]]].map(([deg, c]) => [sq(deg), c]);
  const S30 = sq(30), S8 = sq(8);
  const slope = new TerrainLayer(() => (s) => { if (s < S30) return null; return BANDS[s >= BANDS[0][0] ? 0 : s >= BANDS[1][0] ? 1 : s >= BANDS[2][0] ? 2 : 3][1]; });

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
      if (s < S30) return null;
      const list = at[((y / size) | 0) * n + ((x / size) | 0)]; let d = -1;
      for (const r of list) if (h >= r.lo && h <= r.hi) { if (d < 0) d = Math.round(facing(dx, dy) / 45) % 8; if (r.on[d]) return NAMED; }
      return OTHER;
    };
  }, { opacity: 0.6 });

  // ---------- one point: height, steepness, facing ----------
  async function pointAt(lat, lng) {
    const z = 14, p = L.CRS.EPSG3857.latLngToPoint(L.latLng(lat, lng), z), gx = Math.floor(p.x), gy = Math.floor(p.y), step = 2;
    const h = async (x, y) => (await heights(z, x >> 8, y >> 8))[(y & 255) * 256 + (x & 255)];
    const [mid, w, e, n, s] = await Promise.all([h(gx, gy), h(gx - step, gy), h(gx + step, gy), h(gx, gy - step), h(gx, gy + step)]);
    const m = 2 * step * pixel(z, gy >> 8), dx = (e - w) / m, dy = (s - n) / m, deg = Math.atan(Math.hypot(dx, dy)) * 180 / Math.PI;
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
