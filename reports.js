/* Danger reports: anyone can see them on the map, signed-in people can add one and say "still there" or "gone".
   Stored in Firestore under reports/{id} (rules in firestore.rules). Read and written over its plain web address,
   so people who only look don't load the sign-in code. Without a signal everything waits in a queue on the device. */
(() => {
  'use strict';
  const T = window.Tura, CFG = window.TURA_FIREBASE; if (!T || !CFG) return;
  const { map, el, ico, toast } = T;
  const BASE = `projects/${CFG.projectId}/databases/(default)/documents`, API = 'https://firestore.googleapis.com/v1/';
  const KEEP = 'tura.reports.v1', QUEUE = 'tura.reports.queue';
  const DAY = 864e5, HOUR = 36e5;

  // ---------- what can be reported: group, name, how many days it stays, icon ----------
  const COLOUR = { snow: '#D7263D', animal: '#8A4B14', path: '#C2570C', other: '#0F2A44' };
  const KINDS = {
    avalanche: ['snow', 'Avalanche', 4, '<path d="M2.5 20.5 12 4l3.4 5.9"/><path d="M8.5 20.5c0-3 1.6-4 3.4-4.2.3-2.4 2.3-3.6 4.2-2.8 2.2-.7 4.2.8 4.1 3 1 .6 1.4 2 1.3 4z"/>'],
    cracks: ['snow', 'Cracks or "whumpf"', 3, '<path d="M2.5 9.5c3-2 5.5-2 8 0M13.5 9.5c2.5-2 5-2 8 0"/><path d="M12 3.5 10 8l3.5 3-3 3.5 2.5 3L11.5 21"/><path d="M3 16h4M17 16h4"/>'],
    cornice: ['snow', 'Cornice', 7, '<path d="M2.5 20.5V8.5c5-3 11-3.5 16.5-1 2 1 2.5 3.5.5 4.5-1.5.7-2.5-.8-4-.5-3 .6-3.5 5-3.5 9z"/><path d="M17.5 16v4.5M20.5 16.5v2.5"/>'],
    ice: ['snow', 'Ice', 3, '<path d="M3 4.5h18"/><path d="M5 4.5 7 14l2-9.5M10 4.5l2.2 15.5 2.3-15.5M15.5 4.5l1.8 8 1.7-8"/>'],
    bear: ['animal', 'Bear', 3, '<path d="M6.9 6.3a2.7 2.7 0 1 0-2.9 4.3M17.1 6.3a2.7 2.7 0 1 1 2.9 4.3"/><path d="M12 5c5 0 8.2 3.2 8.2 7.7S16.8 20.5 12 20.5s-8.2-3.3-8.2-7.8S7 5 12 5z"/><ellipse cx="12" cy="15.5" rx="3.3" ry="2.6"/><path d="M8.5 11v.01M15.5 11v.01M12 14.5v.01" stroke-width="2.6"/>'],
    dogs: ['animal', 'Sheepdogs', 14, '<path d="M7 5 3.5 7.5 5 14l3-2.5M17 5l3.5 2.5L19 14l-3-2.5"/><path d="M7 5c3-1.3 7-1.3 10 0l-.8 7.5L14.5 19c-1.5 1.6-3.5 1.6-5 0l-1.7-6.5z"/><path d="M10 10.5v.01M14 10.5v.01M12 16v.01" stroke-width="2.6"/>'],
    snake: ['animal', 'Viper', 3, '<path d="M4 19.5h11a3.5 3.5 0 0 0 0-7H9.5a3.5 3.5 0 0 1 0-7H15"/><path d="M15 3.5h2.5a2 2 0 0 1 0 4H15zM19.5 5.5H22"/>'],
    rockfall: ['path', 'Falling rocks', 7, '<path d="M3 3.5 5.5 11l-1 4L9 20.5H3z"/><path d="m12.5 4 3.5 1 .5 3.5-3 1.5-2.5-2.5zM18 12l3 1 .3 3-2.6 1.2-2.2-2zM12.5 16l3 .8.2 3.2-3 .5-1.7-2z"/>'],
    tree: ['path', 'Fallen trees', 30, '<path d="M2.5 17.5 17 9.5M4 20.5l14.5-8"/><path d="M17 9.5c1.2-.7 2.2.3 1.5 3"/><path d="M8 14.5 6.5 9.5M12.5 12l-.5-6M15 14.5l3.5 5"/>'],
    path: ['path', 'Damaged path', 30, '<path d="M8 21c-2-4 2-5.5.5-9"/><path d="M15.5 21c-2.5-4 1.5-6.5-.5-10.5"/><path d="M5.5 9 9 7l2 2.5L14 6l4.5 2.5"/><path d="M9.5 3.5h5"/>'],
    bridge: ['path', 'Broken bridge', 30, '<path d="M2 10h6.5l1.5 3.5M22 10h-6.5L14 13.5"/><path d="M4.5 10v9M19.5 10v9M4.5 6v4M19.5 6v4"/><path d="M8.5 19c1.2-1 2.3-1 3.5 0s2.3 1 3.5 0"/>'],
    water: ['path', 'High water', 2, '<path d="M2.5 9c1.6-1.5 3.2-1.5 4.8 0s3.2 1.5 4.7 0 3.2-1.5 4.8 0 3.2 1.5 4.7 0M2.5 14c1.6-1.5 3.2-1.5 4.8 0s3.2 1.5 4.7 0 3.2-1.5 4.8 0 3.2 1.5 4.7 0M2.5 19c1.6-1.5 3.2-1.5 4.8 0s3.2 1.5 4.7 0 3.2-1.5 4.8 0 3.2 1.5 4.7 0"/>'],
    marks: ['path', 'Markings missing', 60, '<path d="M12 21V3.5M12 5h6.5l2 2.250-2 2.250H12"/><path d="M8 13.5H5.5l-2-2 2-2H8" stroke-dasharray="2.2 2.6"/><path d="M8.5 21h7"/>'],
    road: ['path', 'Road blocked', 4, '<rect x="2.5" y="7" width="19" height="6.5" rx="1.2"/><path d="m7 13.5 3.5-6.5M13 13.5 16.5 7M5.5 13.5v6.5M18.5 13.5v6.5"/>'],
    logging: ['path', 'Logging', 14, '<circle cx="7" cy="16.5" r="3.8"/><circle cx="16.5" cy="16.5" r="3.8"/><circle cx="11.8" cy="8.3" r="3.8"/><path d="M7 16.5v.01M16.5 16.5v.01M11.8 8.3v.01" stroke-width="2.6"/>'],
    other: ['other', 'Other danger', 4, '<path d="M12 4 21.5 20h-19z"/><path d="M12 10v4.5M12 17.3v.01" stroke-width="2.4"/>']
  };
  const GROUPS = [['snow', 'Snow and ice'], ['animal', 'Animals'], ['path', 'Path and road'], ['other', 'Other']];
  const badge = (k, cls = '') => { const [g, , , p] = KINDS[k] || KINDS.other; const s = el('span', `repIcon ${cls}`); s.style.background = COLOUR[g];
    s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`; return s; };
  const nameOf = (k) => (KINDS[k] || KINDS.other)[1], lifeOf = (k) => (KINDS[k] || KINDS.other)[2] * DAY;

  // ---------- storage ----------
  const load = (key, d) => { try { return JSON.parse(localStorage.getItem(key)) || d; } catch { return d; } };
  let list = load(KEEP, []), queue = load(QUEUE, []), admin = false, readAt = 0;
  const saveQueue = () => localStorage.setItem(QUEUE, JSON.stringify(queue));
  const user = () => window.TuraSync && window.TuraSync.user();
  async function codeFor(id) { // the same code the rules work out: different on every report
    const u = user(); if (!u) return null;
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(u.uid + id));
    return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  }
  const ts = (ms) => ({ timestampValue: new Date(ms).toISOString() });
  const val = (v) => (!v ? null : 'stringValue' in v ? v.stringValue : 'timestampValue' in v ? Date.parse(v.timestampValue) : 'doubleValue' in v ? +v.doubleValue : 'integerValue' in v ? +v.integerValue
    : 'booleanValue' in v ? v.booleanValue : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, val(x)])) : null);

  async function call(path, body, auth) {
    const head = { 'Content-Type': 'application/json' };
    if (auth) head.Authorization = `Bearer ${await user().getIdToken()}`;
    const r = await fetch(`${API}${path}?key=${CFG.apiKey}`, { method: 'POST', headers: head, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    if (!r.ok) { const e = new Error(`reports ${r.status}`); e.status = r.status; throw e; }
    return r.json();
  }
  async function read(force) {
    if (!navigator.onLine || (!force && Date.now() - readAt < 60e3)) return;
    const was = readAt; readAt = Date.now();
    try {
      const rows = await call(`${BASE}:runQuery`, { structuredQuery: { from: [{ collectionId: 'reports' }], limit: 500, orderBy: [{ field: { fieldPath: 'x' }, direction: 'DESCENDING' }],
        where: { fieldFilter: { field: { fieldPath: 'x' }, op: 'GREATER_THAN', value: ts(Date.now()) } } } });
      list = rows.filter((r) => r.document).map(({ document: d }) => ({ id: d.name.split('/').pop(), ...val({ mapValue: { fields: d.fields } }) }));
      localStorage.setItem(KEEP, JSON.stringify(list));
      await draw();
    } catch (e) { readAt = was; console.warn('reports', e.message); }
  }

  // ---------- sending, one after the other ----------
  let sending = false, lastAdd = 0, again = 0;
  const pathOf = (id) => `${BASE}/reports/${id}`;
  async function sendOne(q) {
    const by = await codeFor(q.id);
    if (q.op === 'add') {
      const wait = lastAdd + 11e3 - Date.now(); if (wait > 0) await new Promise((r) => setTimeout(r, wait)); // the rules allow one every 10 s
      const f = { k: { stringValue: q.k }, lat: { doubleValue: q.lat }, lng: { doubleValue: q.lng }, n: { stringValue: q.n }, s: ts(q.s), x: ts(q.x), by: { stringValue: by }, v: { mapValue: {} } };
      await call(`${BASE}:commit`, { writes: [
        { update: { name: pathOf(q.id), fields: f }, currentDocument: { exists: false }, updateTransforms: [{ fieldPath: 'c', setToServerValue: 'REQUEST_TIME' }] },
        { update: { name: `${BASE}/reporters/${user().uid}`, fields: {} }, updateTransforms: [{ fieldPath: 't', setToServerValue: 'REQUEST_TIME' }] }] }, true);
      lastAdd = Date.now();
    } else if (q.op === 'vote') {
      const fields = { v: { mapValue: { fields: { [by]: { mapValue: { fields: { y: { booleanValue: q.y }, t: ts(q.t) } } } } } } }, mask = [`v.\`${by}\``];
      if (q.x) { fields.x = ts(q.x); mask.push('x'); }
      await call(`${BASE}:commit`, { writes: [{ update: { name: pathOf(q.id), fields }, updateMask: { fieldPaths: mask }, currentDocument: { exists: true } }] }, true);
    } else await call(`${BASE}:commit`, { writes: [{ delete: pathOf(q.id) }] }, true);
  }
  async function send() {
    if (sending || !queue.length || !navigator.onLine || !user()) return;
    sending = true; clearTimeout(again); let sent = 0, trouble = false;
    for (const q of queue.filter((x) => !x.bad)) {
      if (!queue.includes(q)) continue;
      if (q.op === 'add' && q.x < Date.now()) { queue = queue.filter((x) => x !== q); continue; } // too old to matter now
      try { await sendOne(q); sent++; queue = queue.filter((x) => x !== q); }
      catch (e) {
        if (e.status === 409 || e.status === 404) { queue = queue.filter((x) => x !== q); sent++; continue; } // already there, or already removed
        if (e.status === 403 || e.status === 400) { q.tries = (q.tries || 0) + 1; if (q.tries >= 3) { if (q.op === 'add') { q.bad = true; toast("A report couldn't be sent. Tap its pin to remove it."); } else queue = queue.filter((x) => x !== q); } }
        trouble = true; break;
      } finally { saveQueue(); }
    }
    sending = false; saveQueue();
    if (sent) await read(true); await draw();
    if (trouble && queue.some((x) => !x.bad)) again = setTimeout(send, 30e3);
  }
  function put(q) { queue.push(q); saveQueue(); draw(); send(); }

  // ---------- what the map shows: the shared list with this device's waiting changes on top ----------
  function now() {
    const t = Date.now(), all = new Map(list.map((r) => [r.id, { ...r, votes: Object.values(r.v || {}) }]));
    queue.forEach((q) => {
      if (q.op === 'add') { if (!all.has(q.id)) all.set(q.id, { ...q, votes: [], waiting: true }); }
      else if (q.op === 'del') all.delete(q.id);
      else if (all.has(q.id)) { const r = all.get(q.id); r.votes = [...Object.entries(r.v || {}).filter(([k]) => k !== q.by).map((x) => x[1]), { y: q.y, t: q.t }]; if (q.x) r.x = Math.max(r.x, q.x); }
    });
    return [...all.values()].filter((r) => {
      r.seen = Math.max(r.s, ...r.votes.filter((v) => v.y).map((v) => v.t));
      r.yes = r.votes.filter((v) => v.y).length; r.gone = r.votes.filter((v) => !v.y && v.t > r.seen).length;
      return r.x > t && r.gone < 2 && Number.isFinite(r.lat) && Number.isFinite(r.lng);
    });
  }
  const layer = T.overlayLayer('reports'), pins = new Map();
  async function draw() {
    const rows = now(), ids = new Set(rows.map((r) => r.id));
    pins.forEach((p, id) => { if (!ids.has(id)) { layer.removeLayer(p.m); pins.delete(id); } });
    rows.forEach((r) => {
      // Older reports fade; one "gone" makes a pin clearly paler.
      const age = (Date.now() - r.seen) / lifeOf(r.k), op = r.gone ? 0.5 : age > 0.75 ? 0.65 : age > 0.4 ? 0.82 : 1, sig = [r.k, op, !!r.waiting, r.lat, r.lng].join();
      const was = pins.get(r.id); if (was) { was.r = r; if (was.sig === sig) return; layer.removeLayer(was.m); }
      const b = badge(r.k, r.waiting ? 'waiting' : ''), m = L.marker([r.lat, r.lng], { icon: L.divIcon({ className: 'repPin', html: b.outerHTML, iconSize: [34, 34], iconAnchor: [17, 17], popupAnchor: [0, -16] }), title: nameOf(r.k), opacity: op, zIndexOffset: 500 });
      m.on('click', () => { if (!T.busy) show(r.id); });
      pins.set(r.id, { r, m, sig }); m.addTo(layer);
    });
    document.dispatchEvent(new CustomEvent('tura:reports'));
  }
  const small = () => map.getContainer().classList.toggle('repSmall', map.getZoom() < 9.5);
  map.on('zoomend', small); small();

  // ---------- one report ----------
  function ago(t) {
    const m = Math.max(0, Math.round((Date.now() - t) / 6e4));
    if (m < 2) return 'just now'; if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60); if (h < 24) return h === 1 ? '1 hour ago' : `${h} hours ago`;
    const d = Math.round(h / 24); return d === 1 ? '1 day ago' : `${d} days ago`;
  }
  const pop = T.bubble({ lift: true });
  async function show(id) {
    const r = now().find((x) => x.id === id); if (!r) return pop.close();
    const box = el('div', 'gFacts repBox'), me = await codeFor(id), mine = r.waiting || (me && r.by === me), voted = me && (r.v || {})[me];
    const head = el('div', 'repHead'), t = el('div'); t.append(el('b', '', nameOf(r.k)), el('small', '', `Seen ${ago(r.s)}`)); head.append(badge(r.k), t); box.append(head);
    if (r.n) { const n = el('p', 'repNote', r.n); n.setAttribute('translate', 'no'); box.append(n); }
    if (r.waiting) box.append(el('small', '', r.bad ? "This couldn't be sent. Only you can see it." : !user() ? 'Waiting: sign in to send it. Only you can see it.' : 'Waiting for a signal. Only you can see it for now.'));
    if (r.yes) box.append(el('small', '', r.yes === 1 ? `Confirmed by 1 person, ${ago(r.seen)}` : `Confirmed by ${r.yes} people, last ${ago(r.seen)}`));
    if (r.gone) box.append(el('small', '', 'One person says it is gone'));
    const acts = el('div', 'repActs'), btn = (label, fn, cls = '') => { const b = el('button', `chip ${cls}`, label); b.type = 'button'; b.onclick = fn; acts.append(b); };
    if (r.waiting) btn('Remove', () => { queue = queue.filter((q) => q.id !== id); saveQueue(); pop.close(); draw(); });
    else {
      const vote = (y) => () => { if (!user()) return askSignIn(); const now0 = Date.now();
        queue = queue.filter((q) => !(q.op === 'vote' && q.id === id));
        put({ op: 'vote', id, y, t: now0, by: me, ...(y && now0 + lifeOf(r.k) > r.x ? { x: now0 + lifeOf(r.k) } : {}) }); toast('Thanks, noted'); pop.close(); };
      btn('Still there', vote(true), voted && voted.y ? 'main' : '');
      if (mine || admin) btn(mine ? 'Gone, remove it' : 'Delete', () => { put({ op: 'del', id }); pop.close(); toast('Removed'); });
      if (!mine) btn('Gone', vote(false), voted && !voted.y ? 'main' : '');
    }
    box.append(acts); pop.place(L.latLng(r.lat, r.lng), box);
  }
  // Signing in happens right here, on top of the map (flat or 3D).
  function askSignIn(sent) {
    pop.close(); top(sent ? 'One last step' : 'Sign in first');
    const slot = el('div', 'gisSlot');
    panel.append(el('p', 'repWhere', sent ? 'Sign in with Google and your report is sent. It is kept on this device until then.' : 'Sign in with Google to answer reports from other people.'), slot, el('p', 'small muted', 'You only do this once. Other people never see your name or email.'));
    window.TuraSync.button(slot); asking = true;
  }
  let asking = false;

  // ---------- making a report ----------
  const panel = el('section', 'repPanel'); panel.hidden = true; document.body.append(panel);
  let spotPin = null, draft = null;
  const desk = matchMedia('(min-width: 1024px)');
  function finish() { asking = false; panel.hidden = true; document.body.classList.remove('reporting'); if (spotPin) spotPin.remove(); spotPin = null; if (draft) { draft = null; T.busy = false; } }
  function inView() { // keep the pin in the part of the map the panel leaves free
    if (!spotPin) return; const p = spotPin.point(), s = map.getSize(), top = 90, bottom = desk.matches ? s.y - 60 : panel.getBoundingClientRect().top - 40;
    if (p.x > 40 && p.x < s.x - 100 && p.y > top && p.y < bottom) return;
    spotPin.center([0, (top + Math.max(top + 40, bottom)) / 2 - s.y / 2]);
  }
  function move(at) { draft.at = L.latLng(at); spotPin.move(draft.at); inView(); }
  function start(at) {
    if (T.busy && !draft) return toast('Close the route first');
    if (panel.hidden) { T.closeSheet(); T.showMap(); }
    map.closePopup(); pop.close(); T.layerPanel.hidden = true;
    draft = { at: at ? L.latLng(at) : null, k: null, ago: 0 }; T.busy = true; document.body.classList.add('reporting');
    pick();
    if (!at && navigator.geolocation) navigator.geolocation.getCurrentPosition((p) => {
      if (!draft || draft.at || draft.moved) return; const g = L.latLng(p.coords.latitude, p.coords.longitude); draft.gps = g;
      if (spotPin) { spotPin.move(g); draft.at = null; T.goTo(g, T.zoom() < 14 ? 15 : 0); draft.where(true); }
    }, () => {}, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  }
  function top(title, back) {
    panel.textContent = ''; const h = el('div', 'repTop');
    if (back) { const b = el('button', 'repBack'); b.type = 'button'; b.setAttribute('aria-label', 'Back'); b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>'; b.onclick = back; h.append(b); }
    const x = el('button', 'panelX', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.onclick = finish;
    h.append(el('h3', '', title), x); panel.append(h); panel.hidden = false; panel.scrollTop = 0;
  }
  function pick() {
    if (spotPin) { spotPin.remove(); spotPin = null; }
    top('What did you see?');
    GROUPS.forEach(([g, label]) => {
      const row = el('div', 'repGrid'); if (g !== 'other') panel.append(el('span', 'lbl', label));
      Object.keys(KINDS).filter((k) => KINDS[k][0] === g).forEach((k) => { const b = el('button', 'repKind'); b.type = 'button'; b.append(badge(k), el('span', '', nameOf(k))); b.onclick = () => { draft.k = k; details(); }; row.append(b); });
      if (g === 'other') panel.lastChild.append(...row.children); else panel.append(row);
    });
    panel.append(el('p', 'small muted', "No reports doesn't mean it's safe. In an emergency, call 112."));
  }
  function details() {
    top(nameOf(draft.k), pick); panel.querySelector('.repTop h3').before(badge(draft.k));
    const where = el('p', 'small repWhere'); draft.where = (gps) => { where.textContent = gps ? 'Placed where you are now. Tap the map to move it.' : 'Tap the map, or drag the pin, to where it is.'; };
    const seen = el('div', 'repSeen'); [[0, 'Just now'], [3, 'A few hours ago'], [24, 'Yesterday']].forEach(([h, t]) => { const b = el('button', 'chip' + (draft.ago === h ? ' main' : ''), t); b.type = 'button'; b.onclick = () => { draft.ago = h; [...seen.children].forEach((c) => c.classList.toggle('main', c === b)); }; seen.append(b); });
    const note = el('textarea'); note.rows = 2; note.maxLength = 200; note.placeholder = 'Add a note (optional)'; note.value = draft.n || ''; note.oninput = () => { draft.n = note.value; };
    const go = el('button', 'repSend', 'Send report'); go.type = 'button'; go.onclick = submit;
    panel.append(where, el('span', 'lbl', 'Seen'), seen, note, go, el('p', 'small muted', 'Everyone can see the place and the note, but not your name.'));
    const fixed = draft.at || draft.gps, at = fixed || T.center();
    if (draft.gps && !draft.at && T.zoom() < 14) T.goTo(at, 15);
    const b = badge(draft.k, 'placing');
    spotPin = T.dragPin(at, b, 42, (a) => { draft.moved = true; draft.at = a; draft.where(false); });
    draft.where(!!draft.gps && !draft.at); setTimeout(inView, 50);
  }
  // A tap while making a report moves the pin. Says whether it used the tap.
  const tap = (at) => { if (!draft) return false; if (spotPin) { draft.moved = true; move(at); draft.where(false); } return true; };
  map.on('click', (e) => tap(e.latlng));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) finish(); });
  async function submit() {
    if (T.zoom() < 11 && !draft.gps) { T.goTo(spotPin.at(), 13); return toast('Zoomed in: check that the pin is in the right place'); }
    const at = spotPin.at().wrap(), s = Date.now() - draft.ago * HOUR, id = crypto.randomUUID();
    const q = { op: 'add', id, k: draft.k, lat: +at.lat.toFixed(5), lng: +at.lng.toFixed(5), n: (draft.n || '').trim().slice(0, 200), s, x: s + lifeOf(draft.k) };
    finish(); T.showLayer('reports'); put(q);
    if (!user()) return askSignIn(true);
    toast(navigator.onLine ? 'Thanks. Your report is on its way.' : "Saved. It will be sent when there's a signal.");
  }

  const rb = el('button', '', 'Report'); rb.type = 'button'; rb.id = 'reportBtn'; rb.title = 'Report a danger'; rb.onclick = () => start();
  document.getElementById('routeBtn').after(rb);

  // ---------- reports near a place, for the Dangers box ----------
  function near(lat, lng, km = 5) {
    return now().filter((r) => !r.waiting).map((r) => ({ r, d: map.distance([lat, lng], [r.lat, r.lng]) / 1000 })).filter((x) => x.d <= km).sort((a, b) => a.d - b.d).slice(0, 4)
      .map(({ r, d }) => [KINDS[r.k] && ['bear', 'avalanche', 'cracks', 'rockfall'].includes(r.k) ? 3 : 2, `Reported: ${nameOf(r.k)}`, `${d.toFixed(1)} km away · seen ${ago(r.seen)}`, r.n]);
  }
  async function whoAmI() {
    admin = false; const u = user();
    if (u) try { const r = await fetch(`${API}${BASE}/admins/${u.uid}?key=${CFG.apiKey}`, { headers: { Authorization: `Bearer ${await u.getIdToken()}` } }); admin = r.ok; } catch { /* offline */ }
  }
  document.addEventListener('tura:user', () => { whoAmI(); send(); if (user() && asking) { finish(); toast(queue.length ? 'Signed in. Your report is on its way.' : 'Signed in'); } });
  window.addEventListener('online', () => { send(); read(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { send(); read(); } });
  setInterval(() => { if (!document.hidden) { read(); draw(); } }, 5 * 6e4);
  window.TuraReports = { start, tap, near, show, kinds: KINDS, badge, now };
  draw(); setTimeout(() => read(true), 1500);
})();
