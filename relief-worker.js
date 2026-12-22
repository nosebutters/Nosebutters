/* Background helper for the 3D view. Makes two kinds of map pieces from terrain heights:
   "winter": the satellite picture with snow laid on it (less on cliffs and in forest, more on north sides);
   "sun": light and shade for one position of the sun, with the shadows mountains throw on each other. */
'use strict';
const DEM = 'https://tiles.mapterhorn.com/', SAT = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/';
const S = 512;
const smooth = (a, b, v) => { const t = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a); return t * t * (3 - 2 * t); };
const groundSize = (z, y) => 40075016.686 * Math.cos(Math.atan(Math.sinh(Math.PI - 2 * Math.PI * (y + 0.5) / 2 ** z))) / 2 ** z; // one tile, in metres

async function pixels(url, size) {
  const r = await fetch(url); if (!r.ok) throw new Error(String(r.status));
  const im = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = new OffscreenCanvas(size, size), k = c.getContext('2d', { willReadFrequently: true });
  k.drawImage(im, 0, 0, size, size); im.close();
  return k.getImageData(0, 0, size, size).data;
}
// Heights of one tile, 512 x 512. Where no finer tile exists, the coarser one is enlarged.
const grids = new Map();
function heights(z, x, y) {
  const n = 2 ** z; x = ((x % n) + n) % n; y = Math.max(0, Math.min(n - 1, y));
  const key = `${z}/${x}/${y}`; let g = grids.get(key);
  if (g) { grids.delete(key); grids.set(key, g); return g; }
  g = pixels(`${DEM}${key}.webp`, S).then((d) => {
    const h = new Float32Array(S * S);
    for (let i = 0, j = 0; i < h.length; i++, j += 4) h[i] = d[j] * 256 + d[j + 1] + d[j + 2] / 256 - 32768;
    return h;
  }).catch(async (e) => {
    if (z <= 12) throw e;
    const p = await heights(z - 1, x >> 1, y >> 1), h = new Float32Array(S * S), ox = (x & 1) * 256, oy = (y & 1) * 256;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) h[j * S + i] = at(p, S, ox + i / 2 - 0.25, oy + j / 2 - 0.25);
    return h;
  });
  grids.set(key, g); g.catch(() => grids.delete(key));
  if (grids.size > 40) grids.delete(grids.keys().next().value);
  return g;
}
function at(g, w, x, y) { // height between the points
  x = x < 0 ? 0 : x > w - 1.001 ? w - 1.001 : x; y = y < 0 ? 0 : y > w - 1.001 ? w - 1.001 : y;
  const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * w + i;
  return (g[k] * (1 - u) + g[k + 1] * u) * (1 - v) + (g[k + w] * (1 - u) + g[k + w + 1] * u) * v;
}
// 768 x 768 heights around a 256-pixel piece whose top left is at pixel (px, py) of zoom z.
async function around(z, px, py) {
  const W = 768, x0 = px - 256, y0 = py - 256, out = new Float32Array(W * W), jobs = [];
  for (let ty = Math.floor(y0 / S); ty * S < y0 + W; ty++) for (let tx = Math.floor(x0 / S); tx * S < x0 + W; tx++) {
    jobs.push(heights(z, tx, ty).then((g) => {
      const ax = Math.max(x0, tx * S), bx = Math.min(x0 + W, tx * S + S), ay = Math.max(y0, ty * S), by = Math.min(y0 + W, ty * S + S);
      for (let y = ay; y < by; y++) { const s = (y - ty * S) * S + ax - tx * S; out.set(g.subarray(s, s + bx - ax), (y - y0) * W + ax - x0); }
    }));
  }
  await Promise.all(jobs); return out;
}
const hash = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
const bitmap = (d) => createImageBitmap(new ImageData(d, 256, 256));

async function winter({ z, x, y, line }) {
  // The picture is 256 pixels at zoom z, the same as a quarter of a 512 height tile at zoom z - 1.
  const dz = Math.max(0, Math.min(z - 1, 12)), f = 2 ** (z - 1 - dz), n = 256 / f, gx = x * n, gy = y * n; // position in height pixels at dz
  const [d, g] = await Promise.all([pixels(`${SAT}${z}/${y}/${x}`, 256), heights(dz, Math.floor(gx / S), Math.floor(gy / S))]);
  const ox = gx % S, oy = gy % S, m = groundSize(dz, gy / S) / S, e = 1.2, grain = 2 ** (17 - z);
  for (let j = 0, k = 0; j < 256; j++) for (let i = 0; i < 256; i++, k += 4) {
    const px = ox + (i + 0.5) / f - 0.5, py = oy + (j + 0.5) / f - 0.5, h = at(g, S, px, py);
    const r = d[k], gr = d[k + 1], b = d[k + 2], lum = 0.3 * r + 0.59 * gr + 0.11 * b;
    // A calmer, colder ground than the summer picture.
    const R = lum * 0.45 + r * 0.47, G = lum * 0.45 + gr * 0.47, B = lum * 0.47 + b * 0.5 + 3;
    let a = 0;
    if (h > line - 350) {
      const dx = (at(g, S, px + e, py) - at(g, S, px - e, py)) / (2 * e * m), dy = (at(g, S, px, py + e) - at(g, S, px, py - e)) / (2 * e * m), t = Math.hypot(dx, dy);
      const wx = (x * 256 + i) * grain, wy = (y * 256 + j) * grain, spots = noise(wx / 90, wy / 90) * 0.6 + noise(wx / 23, wy / 23) * 0.4 - 0.5;
      a = smooth(line - 130, line + 130, h + dy / (t + 0.2) * 90 + spots * 170);
      a *= 1 - 0.8 * smooth(0.95, 1.7, t + spots * 0.5);           // cliffs stay bare
      const forest = (1 - smooth(52, 84, lum)) * (1 - smooth(1850, 2150, h)); // dark, below the tree line
      a *= 1 - 0.72 * forest;
    }
    const w = 226 + Math.min(26, lum * 0.16);
    d[k] = R + (w - R) * a; d[k + 1] = G + (w + 3 - G) * a; d[k + 2] = B + (w + 8 - B) * a; d[k + 3] = 255;
  }
  return bitmap(d);
}

async function sun({ z, x, y, az, alt }) {
  const dz = z - 1, fz = Math.max(3, dz - 3), px = x * 256, py = y * 256, W = 768, k8 = 2 ** (dz - fz);
  const fx0 = Math.floor(px / k8), fy0 = Math.floor(py / k8);
  const [g, far] = await Promise.all([around(dz, px, py), around(fz, fx0, fy0)]);
  const m = groundSize(dz, py / S) / S, A = az * Math.PI / 180, H = alt * Math.PI / 180, sx = Math.sin(A), sy = -Math.cos(A), tan = Math.tan(H), sin = Math.sin(H), cos = Math.cos(H);
  const out = new Uint8ClampedArray(256 * 256 * 4), Q = 132, sh = new Float32Array(Q * Q); // shadows at half the sharpness: four times faster, and softer
  let top = 0; for (let i = 0; i < far.length; i += 3) if (far[i] > top) top = far[i]; top += 40;
  const night = alt <= -1;
  if (!night) for (let b = 0; b < Q; b++) for (let a = 0; a < Q; a++) {
    const i = a * 2 - 3, j = b * 2 - 3;
    const h0 = g[(j + 256) * W + i + 256] + 2; let worst = -1;
    for (let d = 2.5; ; d *= 1.17) {
      const ray = h0 + d * m * tan; if (ray > top) break;
      let h;
      if (d < 250) h = g[((j + 256 + sy * d + 0.5) | 0) * W + ((i + 256 + sx * d + 0.5) | 0)];
      else { const qx = (px + i + sx * d) / k8 - fx0 + 256, qy = (py + j + sy * d) / k8 - fy0 + 256; if (qx < 0 || qy < 0 || qx > W - 2 || qy > W - 2) break; h = at(far, W, qx, qy); }
      const over = (h - ray) / (d * m); if (over > worst) { worst = over; if (worst > 0.05) break; }
    }
    sh[b * Q + a] = smooth(-0.014, 0.014, worst);
  }
  const low = 1 - smooth(2, 17, alt), dusk = smooth(-6, 5, alt);
  for (let j = 0, k = 0; j < 256; j++) for (let i = 0; i < 256; i++, k += 4) {
    const c = (j + 256) * W + i + 256, dx = (g[c + 1] - g[c - 1]) / (2 * m), dy = (g[c + W] - g[c - W]) / (2 * m), len = Math.sqrt(1 + dx * dx + dy * dy);
    if (night) { out[k] = 8; out[k + 1] = 16; out[k + 2] = 44; out[k + 3] = 168 + 24 * Math.min(1, dx * 0.5 + 0.5); continue; }
    const cast = at(sh, Q, (i + 3) / 2, (j + 3) / 2);
    const dot = Math.max(0, (-dx * sx * cos - dy * sy * cos + sin) / len), lit = Math.min(1.7, dot / Math.max(sin, 0.3)) * (1 - cast);
    const sky = 0.10 * (1 + (dx - dy) / len * 0.8); // a little light from the sky keeps shaded sides readable
    const v = lit + sky;
    if (v < 1) { out[k] = 14; out[k + 1] = 34; out[k + 2] = 82; out[k + 3] = Math.pow(1 - v, 1.15) * (158 + 40 * (1 - dusk)); }
    else { out[k] = 255; out[k + 1] = 244 - 74 * low; out[k + 2] = 220 - 128 * low; out[k + 3] = Math.min(1, v - 1) * (26 + 70 * low); }
  }
  return bitmap(out);
}

self.onmessage = async ({ data }) => {
  try { const im = await (data.kind === 'winter' ? winter(data) : sun(data)); self.postMessage({ id: data.id, im }, [im]); }
  catch (e) { self.postMessage({ id: data.id, err: String(e && e.message) }); }
};
