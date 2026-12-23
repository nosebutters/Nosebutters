/* More for each spot: best day this week, compare saved spots, webcams,
   a trip log with photos, saving a map area for offline use, and alerts. */
(() => {
  'use strict';
  const T = window.Tura; if (!T) return;
  const { map, el, ico, sq, toast } = T;
  const $ = (id) => document.getElementById(id);
  const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short' });
  const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const btn = (label, fn, cls) => { const b = el('button', cls || 'chip', label); b.type = 'button'; b.onclick = fn; return b; };
  const after = (ref, node) => ref.parentNode.insertBefore(node, ref.nextSibling);

  // =====================================================================
  // Best day this week: a 0-10 score per day from wind, precipitation,
  // sunshine, visibility (fog/storms) and the current avalanche level.
  // =====================================================================
  const DAILY = 'weather_code,wind_gusts_10m_max,precipitation_probability_max,snowfall_sum,sunshine_duration,daylight_duration,temperature_2m_max';
  function scoreDays(d0, level) {
    // Missing fields count as 0, so one absent value can't break the table.
    const d = new Proxy(d0, { get: (o, k) => o[k] || [] });
    return d.time.map((date, i) => {
      let s = 10; const why = [];
      const g = d.wind_gusts_10m_max[i] || 0;
      if (g > 70) { s -= 5; why.push('storm gusts'); } else if (g > 50) { s -= 3; why.push('strong gusts'); } else if (g > 35) { s -= 1.5; why.push('gusty'); }
      const p = d.precipitation_probability_max[i] || 0; s -= (p / 100) * 3; if (p >= 60) why.push('likely rain/snow');
      const sn = d.snowfall_sum[i] || 0; if (sn >= 5) { s -= 1.5; why.push(`${Math.round(sn)} cm snowing`); }
      const prev = i ? d.snowfall_sum[i - 1] || 0 : 0; if (prev >= 5 && sn < 2) { if (T.mode && T.mode() === 'hike') { s -= 1; why.push('fresh snow on the path'); } else { s += 1; why.push('fresh snow from the day before'); } }
      const sun = d.daylight_duration[i] ? (d.sunshine_duration[i] || 0) / d.daylight_duration[i] : 0.4; s += (sun - 0.4) * 3;
      if (sun > 0.6) why.push('sunny');
      const c = d.weather_code[i]; if ([45, 48].includes(c)) { s -= 2; why.push('fog'); } if (c >= 95) { s -= 3; why.push('thunderstorms'); }
      if (level >= 3) { s -= (level - 2) * 1.5; if (i === 0) why.push(`avalanche ${level}`); }
      return { date, score: Math.max(0, Math.min(10, Math.round(s * 10) / 10)), why, code: c, tmax: d.temperature_2m_max[i], gust: g, snow: sn };
    });
  }
  const scoreColor = (s) => (s >= 7.5 ? '#2E9E5B' : s >= 5.5 ? '#9BC53D' : s >= 3.5 ? '#E08A00' : '#D64545');
  async function weekFor(spots) {
    const url = `https://api.open-meteo.com/v1/forecast?daily=${DAILY}&forecast_days=7&timezone=auto`
      + `&latitude=${spots.map((s) => s.lat.toFixed(4)).join(',')}&longitude=${spots.map((s) => s.lng.toFixed(4)).join(',')}`;
    let j = await (await fetch(url)).json();
    if (!Array.isArray(j)) j = [j];
    return j;
  }

  // Section in the spot card, right after the weather.
  const best = el('div', 'sec'); best.id = 'bestDays';
  after($('wxBlock'), best);
  let avyLevel = 0, lastSpot = null;
  async function drawBest(spot) {
    best.textContent = '';
    const head = el('div', 'secHead'); head.append(el('h4', '', 'Best day this week'), el('span', 'trend', ''));
    best.append(head, el('p', 'muted', 'Loading…'));
    try {
      const [j] = await weekFor([spot]);
      if (T.current() !== spot) return;
      const days = scoreDays(j.daily, avyLevel);
      const top = days.reduce((a, b) => (b.score > a.score ? b : a));
      best.lastChild.remove();
      head.lastChild.textContent = `${days.indexOf(top) === 0 ? 'Today' : DAY.format(new Date(top.date))} · ${top.score}/10`;
      const strip = el('div', 'bestStrip');
      days.forEach((d, i) => {
        const c = el('div', 'bd' + (d === top ? ' top' : ''));
        const barH = Math.max(6, d.score * 5);
        const b = el('i'); b.style.height = barH + 'px'; b.style.background = scoreColor(d.score);
        c.append(el('small', '', i === 0 ? 'Today' : DAY.format(new Date(d.date))), ico(Icons.weather(d.code, 1), 'wi'), b, el('b', '', String(Math.round(d.score))));
        c.title = d.why.join(', ') || 'calm';
        strip.append(c);
      });
      best.append(strip, el('p', 'small muted', `Why ${days.indexOf(top) === 0 ? 'today' : DAY.format(new Date(top.date))}: ${top.why.join(', ') || 'calm and dry'}. Scored from wind, precipitation, sunshine and avalanche level.`));
    } catch { best.lastChild.textContent = 'Needs an internet connection'; }
  }
  document.addEventListener('tura:spot', (e) => { lastSpot = e.detail; avyLevel = 0; drawBest(e.detail); drawTrips(e.detail); drawLinks(e.detail); });
  document.addEventListener('tura:avalanche', (e) => {
    if (e.detail.a && e.detail.a.kind === 'rating') { const was = avyLevel; avyLevel = e.detail.a.level; snap.avy = avyLevel; if (avyLevel >= 3 && was !== avyLevel && lastSpot) drawBest(lastSpot); }
  });
  // A spot opened from a shared link is already showing before this file loads.
  if (T.current()) { lastSpot = T.current(); drawBest(lastSpot); setTimeout(() => { drawTrips(lastSpot); drawLinks(lastSpot); }, 0); }
  const snap = {};
  document.addEventListener('tura:weather', (e) => { snap.temp = e.detail.w.temp; snap.snow24 = e.detail.w.snow24; snap.depth = e.detail.w.snowDepth; snap.word = e.detail.w.word; });

  // =====================================================================
  // Webcams and snow maps near the spot (links out to Windy).
  // =====================================================================
  function drawLinks(spot) {
    let box = $('nearLinks');
    if (!box) {
      box = el('div'); box.id = 'nearLinks';
      $('access').insertBefore(box, $('rescueRow'));
    }
    box.textContent = '';
    const row = (icon, title, sub, href) => {
      const a = el('a', 'arow'); a.href = href; a.target = '_blank'; a.rel = 'noopener';
      const at = el('span', 'at'); at.append(el('b', '', title), el('small', '', sub));
      a.append(ico(Icons.line[icon](), 'ai'), at, el('span', 'link', 'Open'));
      box.append(a);
    };
    const ll = `${spot.lat.toFixed(3)},${spot.lng.toFixed(3)}`;
    row('vis', 'Webcams near here', 'Live pictures from huts, resorts and villages · Windy', `https://www.windy.com/-Webcams/webcams?${ll},11`);
    row('depth', 'Snow depth map', 'Snow cover around this spot · Windy', `https://www.windy.com/-Snow-depth-snowcover?snowcover,${ll},10`);
  }

  // =====================================================================
  // Trip log: date, notes, a snapshot of conditions and photos.
  // Photos go in IndexedDB (too big for localStorage).
  // =====================================================================
  const TRIPS = 'tura.trips.v1';
  let trips = JSON.parse(localStorage.getItem(TRIPS) || '[]');
  const saveTrips = () => localStorage.setItem(TRIPS, JSON.stringify(trips));
  document.addEventListener('tura:trips', () => { trips = JSON.parse(localStorage.getItem(TRIPS) || '[]'); const c = T.current(); if (c) drawTrips(c); if (!$('list').hidden) drawTripList(); });
  let dbP;
  const db = () => (dbP = dbP || new Promise((res, rej) => {
    const r = indexedDB.open('tura', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('photos');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const idb = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('photos', mode); const q = fn(t.objectStore('photos')); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };
  async function shrink(file) {
    const img = await createImageBitmap(file);
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.82));
  }
  const tripsBox = el('div', 'sec'); tripsBox.id = 'tripsBox';
  $('sheet').append(tripsBox);
  const urls = [];
  async function drawTrips(spot) {
    urls.splice(0).forEach((u) => URL.revokeObjectURL(u));
    tripsBox.textContent = '';
    const head = el('div', 'secHead'); head.append(el('h4', '', 'Trip log'));
    tripsBox.append(head);
    const saved = T.spots().some((s) => s.id === spot.id);
    if (!saved) { tripsBox.append(el('p', 'muted small', 'Save this spot to keep a log of your trips here.')); return; }
    head.append(btn('+ Log a trip', () => tripForm(spot)));
    const mine = trips.filter((t) => t.spotId === spot.id).sort((a, b) => b.date.localeCompare(a.date));
    if (!mine.length) tripsBox.append(el('p', 'muted small', 'No trips yet.'));
    mine.forEach((t) => {
      const c = el('div', 'trip');
      if (t.track) c.append(trackRow(t));
      const top = el('div', 'tripTop');
      top.append(el('b', '', DATE.format(new Date(t.date))));
      const facts = [];
      if (t.wx && t.wx.temp != null) facts.push(`${Math.round(t.wx.temp)}°`);
      if (t.wx && t.wx.word) facts.push(t.wx.word);
      if (t.wx && t.wx.depth != null) facts.push(`${Math.round(t.wx.depth * 100)} cm snow`);
      top.append(el('small', 'muted', facts.join(' · ')));
      if (t.avy) top.append(sq(t.avy));
      const del = btn('Delete', async () => {
        trips = trips.filter((x) => x.id !== t.id); saveTrips();
        drawTrips(spot);
        // Photos are only removed once the chance to undo has passed.
        toast('Trip deleted', { label: 'Undo', run: () => { trips.push(t); saveTrips(); if (T.current() === spot) drawTrips(spot); } },
          async () => { for (const p of t.photos || []) await idb('readwrite', (s) => s.delete(p)).catch(() => {}); });
      }, 'chip ghost');
      top.append(del);
      c.append(top);
      if (t.notes) c.append(el('p', '', t.notes));
      if (t.photos && t.photos.length) {
        const g = el('div', 'tripPics'); c.append(g);
        t.photos.forEach(async (id) => {
          const blob = await idb('readonly', (s) => s.get(id)).catch(() => null);
          if (!blob) return;
          const u = URL.createObjectURL(blob); urls.push(u);
          const a = el('a'); a.href = u; a.target = '_blank';
          const im = el('img'); im.src = u; im.alt = 'Trip photo'; im.loading = 'lazy';
          a.append(im); g.append(a);
        });
      }
      tripsBox.append(c);
    });
  }
  // ---------- recorded tours ----------
  const tripFacts = (t) => { const s = t.stats || {}; return [`${(s.km || 0).toFixed(1)} km`, `${s.up || 0} m up`, s.mins >= 60 ? `${Math.floor(s.mins / 60)} h ${String(s.mins % 60).padStart(2, '0')}` : `${s.mins || 0} min`].join(' · '); };
  function trackRow(t) {
    const b = btn('', () => openTrip(t), 'trackRow');
    const tx = el('span'); tx.append(el('b', '', t.name || 'Tour'), el('small', '', tripFacts(t)));
    b.append(ico(Icons.line.snowLine(), 'si'), tx, el('span', 'link', 'Show')); return b;
  }
  // A recorded track opens like a route: line on the map, profile, distance.
  function openTrip(t) {
    TuraRoute.open({ id: `trip-${t.id}`, name: t.name || 'Tour', pts: t.track.map((p) => [p[0], p[1]]), ele: null, saved: false });
  }
  function drawTripList() {
    let box = $('tripList');
    if (!box) { box = el('div'); box.id = 'tripList'; $('list').append(box); }
    box.textContent = '';
    const rec = trips.filter((t) => t.track).sort((a, b) => b.date.localeCompare(a.date));
    if (!rec.length) return;
    const head = el('div', 'listHead'); head.append(el('h3', '', 'Recorded tours')); box.append(head);
    const ul = el('ul', 'routeRows'); box.append(ul);
    rec.forEach((t) => {
      const li = el('li', 'savedRow'), left = el('div');
      const facts = el('small'); // each fact stays whole when the line is too long, so no unit ends up alone
      [DATE.format(new Date(t.date)), ...tripFacts(t).split(' · ')].forEach((f, i) => { if (i) facts.append(' · '); facts.append(el('span', 'nb', f)); });
      left.append(el('b', '', t.name || 'Tour'), facts);
      const x = btn('×', (e) => {
        e.stopPropagation(); trips = trips.filter((y) => y.id !== t.id); saveTrips(); drawTripList();
        toast('Trip deleted', { label: 'Undo', run: () => { trips.push(t); saveTrips(); drawTripList(); } });
      }, 'rx'); x.setAttribute('aria-label', 'Delete');
      li.append(ico(Icons.line.snowLine(), 'si'), left, x); li.onclick = () => openTrip(t); ul.append(li);
    });
  }
  document.addEventListener('tura:list', drawTripList);
  window.TuraTrips = { open: openTrip, add: (t) => { trips.push(t); saveTrips(); if (T.current()) drawTrips(T.current()); if (!$('list').hidden) drawTripList(); } };

  function tripForm(spot) {
    const f = el('form', 'tripForm');
    const date = el('input'); date.type = 'date'; date.value = new Date().toISOString().slice(0, 10);
    const notes = el('textarea'); notes.rows = 3; notes.placeholder = 'Route, snow, who you went with…';
    const pics = el('input'); pics.type = 'file'; pics.accept = 'image/*'; pics.multiple = true;
    const lab = (t, n) => { const l = el('label'); l.append(el('span', 'small muted', t), n); return l; };
    const ok = el('button', 'chip main', 'Save trip'); ok.type = 'submit';
    f.append(lab('Date', date), lab('Notes', notes), lab('Photos', pics), ok, btn('Cancel', () => f.remove(), 'chip ghost'));
    f.onsubmit = async (e) => {
      e.preventDefault(); ok.disabled = true; ok.textContent = 'Saving…';
      const ids = [];
      for (const file of [...pics.files].slice(0, 12)) {
        try { const b = await shrink(file); const id = crypto.randomUUID(); await idb('readwrite', (s) => s.put(b, id)); ids.push(id); } catch { /* skip */ }
      }
      const today = date.value === new Date().toISOString().slice(0, 10);
      trips.push({ id: crypto.randomUUID(), spotId: spot.id, date: date.value, notes: notes.value.trim(), photos: ids,
        wx: today ? { temp: snap.temp, word: snap.word, depth: snap.depth } : null, avy: today ? snap.avy || null : null });
      saveTrips(); toast('Trip saved'); drawTrips(spot);
    };
    tripsBox.querySelector('.secHead').after(f);
    date.focus();
  }

  // =====================================================================
  // Compare saved spots: one table, best day for each.
  // =====================================================================
  const cmp = el('section', 'screen'); cmp.id = 'cmpScreen'; cmp.hidden = true;
  cmp.innerHTML = '<header class="screenHead"><button type="button" class="back">‹ Back</button><div class="screenTitle"><b>Compare saved spots</b><small>Now, the next 2 days and the best day this week</small></div></header><div class="screenBody"></div>';
  document.body.append(cmp);
  const cmpBody = cmp.querySelector('.screenBody');
  const closeCmp = () => { cmp.hidden = true; };
  cmp.querySelector('.back').onclick = () => { if (history.state && history.state.cmp) history.back(); else closeCmp(); };
  window.addEventListener('popstate', () => { if (!cmp.hidden) closeCmp(); });
  window.TuraCompare = () => openCompare();
  async function openCompare() {
    const spots = T.spots();
    if (spots.length < 2) return toast('Save at least two spots to compare');
    cmp.hidden = false; history.pushState({ cmp: 1 }, '');
    cmpBody.textContent = ''; cmpBody.append(el('p', 'muted', 'Loading…'));
    let week = [];
    try { week = await weekFor(spots); } catch { cmpBody.lastChild.textContent = 'Needs an internet connection'; return; }
    const avy = await Promise.all(spots.map((s) => Conditions.avalanche(s.lat, s.lng).catch(() => null)));
    const tbl = el('div', 'cmpTable');
    const hd = el('div', 'cmpRow cmpHead');
    ['Spot', 'Danger', 'Today', 'Snow 48 h', 'Gusts', 'This week', 'Best day'].forEach((h) => hd.append(el('span', '', h)));
    tbl.append(hd);
    const rows = spots.map((s, i) => {
      const d = week[i] && week[i].daily; const a = avy[i];
      const level = a && a.kind === 'rating' ? a.level : 0;
      const days = d ? scoreDays(d, level) : [];
      const top = days.length ? days.reduce((x, y) => (y.score > x.score ? y : x)) : null;
      return { s, d, level, days, top };
    }).sort((x, y) => (y.top ? y.top.score : 0) - (x.top ? x.top.score : 0));
    rows.forEach(({ s, d, level, days, top }) => {
      const r = el('div', 'cmpRow');
      const nm = el('span', 'cmpName'); nm.append(el('b', '', s.name), el('small', 'muted', s.alt != null ? `${s.alt} m` : ''));
      const dg = el('span'); dg.append(level ? sq(level) : el('small', 'muted', '–'));
      const td = el('span', 'cmpNow');
      const v = (k, i) => (d && d[k] ? d[k][i] : null);
      if (d) td.append(ico(Icons.weather(v('weather_code', 0), 1), 'wi'), el('b', '', `${Math.round(v('temperature_2m_max', 0))}°`));
      const sn = el('span', '', d ? `${Math.round((v('snowfall_sum', 0) || 0) + (v('snowfall_sum', 1) || 0))} cm` : '–');
      const gu = el('span', '', d ? `${Math.round(v('wind_gusts_10m_max', 0) || 0)} km/h` : '–');
      const wk = el('span', 'cmpWeek');
      days.forEach((x) => { const i = el('i'); i.style.background = scoreColor(x.score); i.title = `${DAY.format(new Date(x.date))}: ${x.score}/10`; wk.append(i); });
      const bd = el('span', 'cmpBest', top ? `${days.indexOf(top) === 0 ? 'Today' : DAY.format(new Date(top.date))} · ${top.score}` : '–');
      r.append(nm, dg, td, sn, gu, wk, bd);
      r.onclick = () => { closeCmp(); history.back(); map.setView([s.lat, s.lng], 13); T.openSpot(s); if (T.setBack) T.setBack('compare'); };
      tbl.append(r);
    });
    cmpBody.textContent = '';
    cmpBody.append(tbl, el('p', 'small muted', 'Sorted by the best day this week. Score out of 10 from wind, precipitation, sunshine and avalanche level. Tap a spot to open it.'));
  }

  // =====================================================================
  // Save the visible map area for offline use (up to ~400 tiles).
  // Mapy tiles may not be stored, so the Topo map is saved instead.
  // =====================================================================
  function tileUrls(layer, z0, z1) {
    const out = [];
    const layers = layer instanceof L.LayerGroup ? layer.getLayers() : [layer];
    const b = map.getBounds();
    layers.forEach((tl) => {
      if (!tl._url) return;
      const subs = tl.options.subdomains || 'abc';
      for (let z = z0; z <= z1; z++) {
        const n = 2 ** z;
        const x0 = Math.floor(((b.getWest() + 180) / 360) * n), x1 = Math.floor(((b.getEast() + 180) / 360) * n);
        const yOf = (lat) => Math.floor(((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * n);
        const y0 = yOf(b.getNorth()), y1 = yOf(b.getSouth());
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
          out.push(L.Util.template(tl._url, { s: subs[(x + y) % subs.length], z, x, y, r: '' }));
        }
      }
    });
    return out;
  }
  async function saveOffline() {
    const base = T.base();
    const layer = base.id === 'mapy' ? T.bases().topo.layer : base.layer;
    const z = Math.max(8, Math.min(Math.round(map.getZoom()), 15));
    let z1 = Math.min(16, z + 3), list = tileUrls(layer, z, z1);
    while (list.length > 400 && z1 > z) { z1--; list = tileUrls(layer, z, z1); }
    if (list.length > 400) return toast('Zoom in a bit more to save this area');
    toast(`Saving ${list.length} map pieces…`);
    let done = 0, i = 0;
    const worker = async () => { while (i < list.length) { const u = list[i++]; try { await fetch(u, { mode: 'no-cors' }); } catch { /* skip */ } done++; } };
    await Promise.all([1, 2, 3, 4].map(worker));
    if (window.TuraPlaces) await TuraPlaces.keep(map.getBounds());
    // Weather and avalanche for saved spots in this area, so the cards work offline too.
    const b = map.getBounds();
    T.spots().filter((s) => b.contains([s.lat, s.lng])).forEach((s) => { Conditions.weather(s.lat, s.lng).catch(() => {}); Conditions.avalanche(s.lat, s.lng).catch(() => {}); });
    toast(`Saved this area${base.id === 'mapy' ? ' (Topo map)' : ''}: ${done} pieces, zoom ${z}–${z1}`);
  }
  const off = btn('Save this area for offline', (e) => { e.stopPropagation(); T.layerPanel.hidden = true; saveOffline(); }, 'chip wide');
  const offNote = el('p', 'small muted', 'Keeps the map you see now (and closer zooms) on this device, for when there is no signal.');
  const addOffline = () => { T.layerSlots.offline.append(off, offNote); };
  addOffline();
  new MutationObserver(() => { if (!T.layerPanel.contains(off)) addOffline(); }).observe(T.layerPanel, { childList: true });

  // =====================================================================
  // Alerts: avalanche level changes and 10 cm+ of fresh snow for saved spots.
  // Checked when the app opens (and every 3 hours while open); on Android an
  // installed app can also check in the background about twice a day.
  // =====================================================================
  const ALERT_ON = 'tura.alerts.on';
  const alertsOn = () => localStorage.getItem(ALERT_ON) === '1';
  const syncSpots = () => TuraAlerts.writeJson(TuraAlerts.SPOTS_URL, T.spots().map((s) => ({ id: s.id, name: s.name, lat: s.lat, lng: s.lng })));
  document.addEventListener('tura:spots', syncSpots);
  syncSpots();
  const banner = el('div', 'alertBanner'); banner.hidden = true; document.body.append(banner);
  async function runAlerts() {
    if (!alertsOn()) return;
    const msgs = await TuraAlerts.check(T.spots()).catch(() => []);
    if (!msgs.length) return;
    banner.textContent = '';
    msgs.forEach((m) => {
      const r = el('button', 'alertRow'); r.type = 'button';
      r.append(m.kind === 'avy' ? sq(m.level) : ico(Icons.line.snow(), 'si'), el('span', '', m.text));
      r.onclick = () => { banner.hidden = true; map.setView([m.spot.lat, m.spot.lng], 13); const s = T.spots().find((x) => x.id === m.spot.id); if (s) T.openSpot(s); };
      banner.append(r);
    });
    banner.append(btn('Dismiss', () => { banner.hidden = true; }, 'chip ghost'));
    banner.hidden = false;
    if ('Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker) {
      const reg = await navigator.serviceWorker.ready;
      msgs.forEach((m) => reg.showNotification('Tura', { body: m.text, icon: 'icons/icon-192.png', tag: `${m.kind}-${m.spot.id}` }));
    }
  }
  async function setAlerts(on) {
    if (on) {
      if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
      localStorage.setItem(ALERT_ON, '1');
      try {
        const reg = await navigator.serviceWorker.ready;
        if (reg.periodicSync) await reg.periodicSync.register('tura-alerts', { minInterval: 12 * 3600e3 });
      } catch { /* not supported: checks run when the app opens */ }
      await TuraAlerts.check(T.spots()).catch(() => {}); // remember today's levels as the starting point
      toast('Alerts on');
    } else {
      localStorage.removeItem(ALERT_ON);
      try { const reg = await navigator.serviceWorker.ready; if (reg.periodicSync) await reg.periodicSync.unregister('tura-alerts'); } catch { /* fine */ }
      toast('Alerts off');
    }
  }
  setTimeout(runAlerts, 4000);
  setInterval(runAlerts, 3 * 3600e3);

  // Saved list: compare + alerts controls at the top.
  document.addEventListener('tura:list', () => {
    const list = $('list');
    let bar = $('listTools');
    if (!bar) { bar = el('div', 'listActs'); bar.id = 'listTools'; list.querySelector('header').append(bar); }
    bar.textContent = '';
    bar.append(btn('Compare', openCompare));
    const a = el('label', 'chip toggle');
    const cb = el('input'); cb.type = 'checkbox'; cb.checked = alertsOn();
    cb.onchange = () => setAlerts(cb.checked);
    a.append(cb, el('span', '', 'Alerts'));
    a.title = 'Tell me when avalanche danger changes or 10 cm+ of snow is coming at a saved spot';
    bar.append(a);
  });
})();
