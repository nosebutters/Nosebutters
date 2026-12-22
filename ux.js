/* Comfort features: backup and restore to a file, and dark mode. */
(() => {
  'use strict';
  const T = window.Tura; if (!T) return;
  const { el, toast } = T;
  const $ = (id) => document.getElementById(id);
  const KEYS = ['tura.spots.v1', 'tura.routes.v1', 'tura.trips.v1'];

  // ---------- photos (IndexedDB) ----------
  const db = () => new Promise((res, rej) => {
    const r = indexedDB.open('tura', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('photos');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const allPhotos = async () => {
    const d = await db();
    return new Promise((res) => {
      const out = {}; const t = d.transaction('photos', 'readonly'); const c = t.objectStore('photos').openCursor();
      c.onsuccess = () => { const cur = c.result; if (cur) { out[cur.key] = cur.value; cur.continue(); } };
      t.oncomplete = () => res(out); t.onerror = () => res(out);
    });
  };
  const toDataUrl = (blob) => new Promise((res) => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(blob); });

  // ---------- backup ----------
  async function exportAll() {
    const data = { app: 'Tura', version: 1, saved: new Date().toISOString(), photos: {} };
    KEYS.forEach((k) => { data[k] = JSON.parse(localStorage.getItem(k) || '[]'); });
    try { const ph = await allPhotos(); for (const [id, blob] of Object.entries(ph)) data.photos[id] = await toDataUrl(blob); } catch { /* no photos */ }
    const a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    a.download = `tura-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast(`Backup saved: ${data[KEYS[0]].length} spots, ${data[KEYS[1]].length} routes, ${data[KEYS[2]].length} trips`);
  }
  const file = el('input'); file.type = 'file'; file.accept = '.json,application/json'; file.hidden = true; document.body.append(file);
  file.onchange = async () => {
    const f = file.files[0]; file.value = '';
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data.app !== 'Tura') return toast('That is not a Tura backup file');
      // Merge: keep what is here, add what is missing (matched by id).
      let added = 0;
      KEYS.forEach((k) => {
        const mine = JSON.parse(localStorage.getItem(k) || '[]'); const ids = new Set(mine.map((x) => x.id));
        (data[k] || []).forEach((x) => { if (x && x.id && !ids.has(x.id)) { mine.push(x); added++; } });
        localStorage.setItem(k, JSON.stringify(mine));
      });
      const d = await db();
      for (const [id, url] of Object.entries(data.photos || {})) {
        if (typeof url !== 'string' || !url.startsWith('data:image/')) continue;
        const blob = await (await fetch(url)).blob();
        await new Promise((res) => { const t = d.transaction('photos', 'readwrite'); t.objectStore('photos').put(blob, id); t.oncomplete = res; t.onerror = res; });
      }
      toast(added ? `Restored ${added} items` : 'Nothing new in that backup');
      if (added) setTimeout(() => location.reload(), 1200);
    } catch { toast('Could not read that backup file'); }
  };
  document.addEventListener('tura:list', () => {
    let box = $('backupBox');
    if (!box) { box = el('div'); box.id = 'backupBox'; }
    $('list').append(box); // keep it last
    box.textContent = '';
    const head = el('div', 'listHead'); head.append(el('h3', '', 'Backup'));
    const acts = el('div', 'listActs');
    const b1 = el('button', 'chip', 'Save to file'); b1.type = 'button'; b1.onclick = exportAll;
    const b2 = el('button', 'chip', 'Restore'); b2.type = 'button'; b2.onclick = () => file.click();
    acts.append(b1, b2); head.append(acts);
    box.append(head, el('p', 'muted small', 'Save a backup file to keep a copy of your spots, routes and trips, or send them to your phone without an account.'));
  });

  // ---------- dark mode ----------
  const DARK = 'tura.dark';
  const applyDark = (on) => {
    document.body.classList.toggle('dark', on);
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = on ? '#0d1b2a' : '#ffffff';
  };
  applyDark(localStorage.getItem(DARK) === '1');
  const row = el('label', 'ovRow'); const cb = el('input', 'switch'); cb.type = 'checkbox'; cb.checked = localStorage.getItem(DARK) === '1';
  cb.onchange = () => { localStorage.setItem(DARK, cb.checked ? '1' : ''); applyDark(cb.checked); };
  row.append(el('span', '', 'Dark mode'), cb);
  const add = () => { T.layerSlots.settings.append(row); };
  add();
  new MutationObserver(() => { if (!T.layerPanel.contains(row)) add(); }).observe(T.layerPanel, { childList: true });
})();

/* Send to another device: a link (and QR code) that carries your spots and routes.
   Nothing goes to a server: everything is packed into the part of the link after #. */
(() => {
  'use strict';
  const T = window.Tura; if (!T) return;
  const { el, toast } = T;
  const $ = (id) => document.getElementById(id);
  const KEYS = { s: 'tura.spots.v1', r: 'tura.routes.v1', t: 'tura.trips.v1' };
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64 = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const pack = async (obj) => b64(new Uint8Array(await new Response(new Blob([JSON.stringify(obj)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()));
  const unpack = async (t) => JSON.parse(await new Response(new Blob([unb64(t)]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text());

  // Thin a long track down to the points that matter (keeps the shape within ~tol metres).
  function thin(pts, tol) {
    if (pts.length < 3) return pts;
    const k = Math.cos(pts[0][0] * Math.PI / 180) * 111320, m = 111320;
    const off = (p, a, b) => { const ax = a[1] * k, ay = a[0] * m, bx = b[1] * k - ax, by = b[0] * m - ay, px = p[1] * k - ax, py = p[0] * m - ay; const L = bx * bx + by * by || 1; const t = Math.max(0, Math.min(1, (px * bx + py * by) / L)); return Math.hypot(px - t * bx, py - t * by); };
    const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
    const st = [[0, pts.length - 1]];
    while (st.length) { const [a, b] = st.pop(); let md = 0, mi = -1; for (let i = a + 1; i < b; i++) { const d = off(pts[i], pts[a], pts[b]); if (d > md) { md = d; mi = i; } } if (md > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); } }
    return pts.filter((_, i) => keep[i]);
  }
  const r5 = (v) => Math.round(v * 1e5) / 1e5;
  window.TuraPack = { pack, unpack, thin };
  async function build(tol) {
    const get = (k) => JSON.parse(localStorage.getItem(k) || '[]');
    const d = {
      s: get(KEYS.s).map((x) => ({ ...x, lat: r5(x.lat), lng: r5(x.lng) })),
      r: get(KEYS.r).map((x) => ({ id: x.id, name: x.name, saved: true, pts: thin(x.pts, tol).map((p) => [r5(p[0]), r5(p[1])]), ...(x.backFrom ? { backFrom: null } : {}) })),
      t: get(KEYS.t).map((x) => ({ ...x, photos: [], ...(x.track ? { track: thin(x.track, tol) } : {}) }))
    };
    return { d, code: await pack(d) };
  }
  async function makeLink() {
    let res = await build(8);
    if (res.code.length > 2300) res = await build(25);   // try to fit in one QR code
    return { ...res, url: `${location.origin}${location.pathname}#import=${res.code}` };
  }

  async function openSend() {
    let L; try { L = await makeLink(); } catch (e) { return toast('This browser cannot make a transfer link'); }
    const n = `${L.d.s.length} spots, ${L.d.r.length} routes, ${L.d.t.length} trips`;
    const ov = el('div', 'sendOv'); const box = el('div', 'sendBox');
    const x = el('button', 'panelX', '×'); x.type = 'button'; x.onclick = () => ov.remove();
    box.append(x, el('h3', '', 'Send to your phone'), el('p', 'muted small', `${n}. Photos stay on this device.`));
    let qrOk = false;
    if (window.qrcode && L.url.length < 2900) {
      try { const q = qrcode(0, 'L'); q.addData(L.url); q.make(); const w = el('div', 'sendQr'); w.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); box.append(w, el('p', 'small', 'Point your phone camera at this code and open the link. Tura adds what is missing and keeps what is already there.')); qrOk = true; } catch (e) { /* too big for a code */ }
    }
    if (!qrOk) box.append(el('p', 'small', 'Too much to fit in a QR code. Copy the link and send it to yourself (WhatsApp, email), then open it on the phone.'));
    const row = el('div', 'listActs');
    const c = el('button', 'chip', 'Copy link'); c.type = 'button';
    c.onclick = async () => { try { await navigator.clipboard.writeText(L.url); toast('Link copied'); } catch { prompt('Copy this link', L.url); } };
    row.append(c);
    if (navigator.share) { const s = el('button', 'chip', 'Share…'); s.type = 'button'; s.onclick = () => navigator.share({ title: 'Tura', url: L.url }).catch(() => {}); row.append(s); }
    box.append(row);
    ov.append(box); ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
    document.body.append(ov);
  }

  // Receiving side.
  async function receive() {
    const m = location.hash.match(/^#import=([A-Za-z0-9_-]+)$/); if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    try {
      const d = await unpack(m[1]); let added = 0;
      Object.entries(KEYS).forEach(([k, key]) => {
        const mine = JSON.parse(localStorage.getItem(key) || '[]'); const ids = new Set(mine.map((x) => x.id));
        (d[k] || []).forEach((x) => { if (x && x.id && !ids.has(x.id)) { if (k === 'r') delete x.backFrom; mine.push(x); added++; } });
        localStorage.setItem(key, JSON.stringify(mine));
      });
      if (added) { localStorage.setItem('tura.justImported', String(added)); location.reload(); }
      else toast('Everything in that link is already here');
    } catch (e) { toast('That transfer link could not be read'); }
  }
  receive();
  window.addEventListener('hashchange', receive);
  const ji = localStorage.getItem('tura.justImported');
  if (ji) { localStorage.removeItem('tura.justImported'); setTimeout(() => toast(`Added ${ji} items from your other device`), 800); }

  document.addEventListener('tura:list', () => {
    const box = $('backupBox'); if (!box || box.querySelector('.sendBtn')) return;
    const acts = box.querySelector('.listActs');
    const b = el('button', 'chip sendBtn', 'Send to phone'); b.type = 'button'; b.onclick = openSend;
    acts.prepend(b);
  });
})();
