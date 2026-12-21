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
    box.append(head, el('p', 'muted small', 'Your spots, routes and trips live only on this device. Save a backup file to keep them safe or to move them to another phone or PC.'));
  });

  // ---------- dark mode ----------
  const DARK = 'tura.dark';
  const applyDark = (on) => {
    document.body.classList.toggle('dark', on);
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = on ? '#0d1b2a' : '#ffffff';
  };
  applyDark(localStorage.getItem(DARK) === '1');
  const row = el('label', 'ovRow'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = localStorage.getItem(DARK) === '1';
  cb.onchange = () => { localStorage.setItem(DARK, cb.checked ? '1' : ''); applyDark(cb.checked); };
  row.append(el('span', '', 'Dark mode'), cb);
  const add = () => { T.layerPanel.append(row); };
  add();
  new MutationObserver(() => { if (!T.layerPanel.contains(row)) add(); }).observe(T.layerPanel, { childList: true });
})();
