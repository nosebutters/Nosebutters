/* A tour from start to finish: when to be back and when to turn around, a plan to send to someone
   at home, and a GPS recording that ends up in the trip log.
   Nothing is sent by the app itself: the plan goes to the phone's own share menu.
   The recording needs the app open with the screen on; it is written to the device as it goes,
   so it survives the app being closed by accident. */
(() => {
  'use strict';
  const T = window.Tura; if (!T) return;
  const { map, el, ico, toast } = T;
  const $ = (id) => document.getElementById(id);
  const S = (body, col = 'currentColor') => `<svg viewBox="0 0 24 24"><g fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
  const FLAG = S('<path d="M6 21V4M6 5h11l-2.5 4L17 13H6"/>');
  const btn = (label, fn, cls) => { const b = el('button', cls || 'chip', label); b.type = 'button'; b.onclick = fn; return b; };
  const two = (n) => String(n).padStart(2, '0');
  const hm = (d) => { const x = new Date(d); return `${two(x.getHours())}:${two(x.getMinutes())}`; };
  const HOUR = 3600e3, MIN = 60e3;
  const ro = () => !!(window.TuraLang && window.TuraLang.on());
  const span = (ms) => { const m = Math.max(0, Math.round(ms / MIN)); return m >= 60 ? `${Math.floor(m / 60)} h ${two(m % 60)}` : `${m} min`; };

  // =====================================================================
  // The plan
  // =====================================================================
  // Mountain rescue by country; 112 works in all of them.
  const RESCUE = { RO: ['Salvamont', '0725 826 668'], AT: ['Bergrettung', '140'], CH: ['Rega', '1414'], IT: ['Soccorso Alpino', '118'] };

  function overlay() {
    const ov = el('div', 'sendOv'), box = el('div', 'sendBox tourBox');
    const x = btn('×', () => ov.remove(), 'panelX'); x.setAttribute('aria-label', 'Close');
    box.append(x); ov.append(box);
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
    document.body.append(ov);
    return { ov, box };
  }

  // What we are planning for: the open route, or a spot.
  function routeTarget() {
    const { route } = TuraRoute.state(), st = TuraRoute.stats(); if (!route || !st || !st.hasEle) return null;
    const a = route.pts[0], z = route.pts[route.pts.length - 1];
    const loop = map.distance(a, z) < 500;
    return { name: route.name || 'Route', at: st.top, pts: route.pts, st, hrs: loop ? st.hrs : st.hrs * 1.6, routeId: route.saved ? route.id : null };
  }
  const spotTarget = (s) => ({ name: ($('spotName').value || s.name || 'Tour').trim(), at: s, spotId: T.spots().some((x) => x.id === s.id) ? s.id : null });

  async function openPlan(t) {
    if (!t) return;
    const { ov, box } = overlay();
    box.append(el('h3', '', 'Your tour'), el('p', 'muted small tourName', t.name));
    const wait = el('p', 'muted', 'Getting sunset and forecast…'); box.append(wait);
    const [w, a] = await Promise.all([Conditions.weather(t.at.lat, t.at.lng).catch(() => T.kept(t.at).w || null), Conditions.avalanche(t.at.lat, t.at.lng).catch(() => T.kept(t.at).a || null)]);
    if (!ov.isConnected) return;
    wait.remove();

    const now = new Date(), ski = T.mode() === 'ski';
    // Late in the day, plan for tomorrow.
    const late = !!(w && w.sun && now > new Date(new Date(w.sun.set) - 2 * HOUR) && w.sunNext);
    const sun = w && (late ? w.sunNext : w.sun);
    const first = sun ? new Date(new Date(sun.rise) - 30 * MIN) : now;
    let start = new Date(Math.ceil(Math.max(first, now) / (15 * MIN)) * 15 * MIN);
    const set = sun ? new Date(sun.set) : null;
    const tb = () => (w && set ? Conditions.turnBack({ hours: w.hours, set, from: start, ski }) : null);
    const guess = () => (t.hrs ? new Date(Math.ceil((+start + t.hrs * HOUR) / (15 * MIN)) * 15 * MIN) : set ? new Date(Math.floor((set - HOUR) / (15 * MIN)) * 15 * MIN) : new Date(+start + 6 * HOUR));
    let turn = tb(), back = guess(), backSet = false, turnSet = false;

    const day = (base, v) => { const [h, m] = v.split(':').map(Number); const d = new Date(base); d.setHours(h, m, 0, 0); return d; };
    const field = (label, d, fn) => {
      const l = el('label', 'tourF'), i = el('input'); i.type = 'time'; i.value = d ? hm(d) : ''; i.onchange = () => { if (i.value) fn(day(start, i.value)); fill(); };
      l.append(el('span', '', label), i); return [l, i];
    };
    const [f1, i1] = field('Start', start, (d) => { start = d; if (!backSet) back = guess(); if (!turnSet) turn = tb(); });
    const [f2, i2] = field('Turn back by', turn && turn.at, (d) => { turn = { at: d, why: '' }; turnSet = true; });
    const [f3, i3] = field('Back home by', back, (d) => { back = d; backSet = true; });
    const grid = el('div', 'tourGrid'); grid.append(f1, f2, f3);
    const why = el('div', 'tourWhy');
    function fill() {
      i1.value = hm(start); i2.value = turn ? hm(turn.at) : ''; i3.value = hm(back);
      why.textContent = '';
      const say = (txt, bad) => why.append(el('p', bad ? 'bad' : '', txt));
      if (late) say('For tomorrow.');
      if (turn && turn.why) say(turn.at - start < HOUR ? `Not a good time to be up there: ${turn.why}.` : `Turn back by ${hm(turn.at)}: ${turn.why}.`, turn.at - start < HOUR);
      if (set && back > set) say(`That is after dark. Sunset is at ${hm(set)}.`, true);
      if (back <= start) say('The return time is before the start.', true);
    }
    fill();
    const info = () => ({ ...t, w, a, start, turn: turn && turn.at, back });
    const acts = el('div', 'tourActs');
    const share = btn('Share with someone at home', () => sharePlan(info())); share.className = 'tourBtn'; share.prepend(ico(Icons.line.share().replace('#0f2a44', 'currentColor'), 'ti'));
    const rec = btn(R ? 'Already recording' : 'Record this tour', () => { ov.remove(); startRec(info()); }, 'tourBtn main'); rec.disabled = !!R; rec.prepend(ico(S('<circle cx="12" cy="12" r="6" fill="#ff5a4f" stroke="none"/>'), 'ti'));
    acts.append(rec, share);
    box.append(grid, why, acts, el('p', 'muted small', 'You choose who gets the plan; the app sends nothing by itself. While recording, keep the app open and the phone charged.'));
  }

  // The text goes out of the app, so it is written here in both languages.
  async function planText(p) {
    const R0 = ro(), loc = R0 ? 'ro-RO' : 'en-GB';
    const date = p.start.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' });
    const call = new Date(+p.back + 2 * HOUR), lines = [];
    const country = p.a && p.a.svc ? p.a.svc.slice(0, 2) : Access.inRomania(p.at.lat, p.at.lng) ? 'RO' : '';
    const res = RESCUE[country];
    const who = (res ? `${res[0]} ${res[1]} ${R0 ? 'sau' : 'or'} ` : '') + '112';
    lines.push(R0 ? `Planul meu de tură: ${p.name}` : `My tour plan: ${p.name}`);
    lines.push(R0 ? `${date}, plec la ${hm(p.start)}, mă întorc până la ${hm(p.back)}` : `${date}, starting ${hm(p.start)}, back by ${hm(p.back)}`);
    if (p.st) lines.push(R0 ? `${p.st.km.toFixed(1)} km, ${Math.round(p.st.up)} m urcare, punctul cel mai înalt ${Math.round(p.st.max)} m` : `${p.st.km.toFixed(1)} km, ${Math.round(p.st.up)} m up, highest point ${Math.round(p.st.max)} m`);
    if (p.a && p.a.kind === 'rating') lines.push(R0 ? `Pericol de avalanșă: ${p.a.level} din 5` : `Avalanche danger: ${p.a.level} of 5`);
    lines.push('', R0 ? `Dacă nu dau niciun semn până la ${hm(call)}, sună la ${who}.` : `If you haven't heard from me by ${hm(call)}, call ${who}.`);
    lines.push('', R0 ? 'Harta:' : 'Map:');
    let url = T.link(`spot=${p.at.lat.toFixed(5)},${p.at.lng.toFixed(5)},${encodeURIComponent(p.name)}`);
    if (p.pts) {
      // The whole route in the link, simplified until it stays a reasonable length.
      try {
        for (const tol of [10, 25, 60, 150, 400]) {
          const code = await TuraPack.pack({ n: p.name, p: TuraPack.thin(p.pts, tol).map((x) => [+x[0].toFixed(5), +x[1].toFixed(5)]) });
          url = T.link(`route=${code}`); if (code.length < 900) break;
        }
      } catch { /* very old browser: the highest point will do */ }
    }
    return { text: lines.join('\n'), url };
  }
  async function sharePlan(p) {
    const { text, url } = await planText(p), all = `${text}\n${url}`;
    // One block of text, link included: some apps drop the text when a link comes separately.
    if (navigator.share) { try { await navigator.share({ text: all }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(all); toast('Plan copied. Paste it into a message.'); } catch { prompt('Copy this plan', all); }
  }
  // Someone opens the link: show the route, without adding it to their saved ones.
  async function openShared() {
    const m = location.hash.match(/^#route=([A-Za-z0-9_-]+)$/); if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    try {
      const d = await TuraPack.unpack(m[1]);
      const pts = d.p.filter((x) => Array.isArray(x) && Math.abs(x[0]) <= 90 && Math.abs(x[1]) <= 180);
      if (pts.length < 2) throw new Error('empty');
      TuraRoute.open({ id: crypto.randomUUID(), name: String(d.n || 'Route').slice(0, 80), pts, ele: null, saved: false });
    } catch { toast('That route link could not be read'); }
  }
  window.addEventListener('hashchange', openShared);

  // =====================================================================
  // Recording
  // =====================================================================
  const KEY = 'tura.rec';
  let R = null;            // the recording: { name, spotId, routeId, t0, turn, back, pts: [[lat,lng,ele,time]], km, up, down, paused, idle, said }
  let watch = null, lock = null, tick = 0, savedAt = 0, follow = true, tone = null, lastFix = 0, err = '';
  const track = L.polyline([], { color: '#D64545', weight: 5, opacity: .9 });
  const bar = el('section', 'recBar'); bar.id = 'recBar'; bar.hidden = true; document.body.append(bar);

  const store = (force) => {
    if (!R || (!force && Date.now() - savedAt < 15e3)) return;
    savedAt = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(R)); } catch { /* storage full: keep going in memory */ }
  };
  const ll2 = (p) => [p[0], p[1]]; // Leaflet doesn't accept the extra height and time
  const elapsed = () => (R.paused || Date.now()) - R.t0 - R.idle;

  function startRec(p) {
    if (!navigator.geolocation) return toast('This device has no GPS');
    const now = Date.now();
    // Times planned for tomorrow don't belong to a tour started now.
    const mine = (d) => (d && +d > now && +d - now < 20 * HOUR ? +d : null);
    R = { name: p.name || '', spotId: p.spotId || null, routeId: p.routeId || null, t0: now, turn: mine(p.turn), back: mine(p.back), pts: [], km: 0, up: 0, down: 0, ref: null, alt: null, paused: 0, idle: 0, said: {} };
    try { tone = tone || new (window.AudioContext || window.webkitAudioContext)(); tone.resume(); } catch { /* no sound */ }
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
    store(true); run(); T.closeSheet(); TuraRoute.minimise();
    toast('Recording. Keep the app open.');
  }

  function run() {
    follow = true; err = ''; bar.hidden = false; document.body.classList.add('recording');
    track.setLatLngs(R.pts.map(ll2)).addTo(map);
    clearInterval(tick); tick = setInterval(() => { draw(); alarms(); store(); }, 5e3);
    listen(); awake(); draw(); alarms();
  }
  function listen() {
    if (watch != null) navigator.geolocation.clearWatch(watch);
    watch = R.paused ? null : navigator.geolocation.watchPosition(onFix, (e) => { err = e.code === 1 ? 'Location is blocked. Allow it in the browser settings.' : 'Waiting for GPS…'; draw(); }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 30e3 });
  }
  async function awake() {
    try { if (R && !R.paused && document.visibilityState === 'visible' && navigator.wakeLock && (!lock || lock.released)) lock = await navigator.wakeLock.request('screen'); } catch { /* low battery or not supported */ }
  }

  function onFix({ coords: c }) {
    if (!R || R.paused) return;
    lastFix = Date.now(); err = '';
    const ll = [c.latitude, c.longitude];
    T.me(ll); if (follow) map.setView(ll, Math.max(map.getZoom(), 14), { animate: true });
    if (c.accuracy > 40) { err = 'Weak GPS signal'; return draw(); }
    // Height from GPS jumps around: smooth it, and only count climbs of 10 m or more.
    if (c.altitude != null) {
      R.alt = R.alt == null ? c.altitude : R.alt * 0.8 + c.altitude * 0.2;
      if (R.ref == null) R.ref = R.alt;
      const d = R.alt - R.ref; if (Math.abs(d) >= 10) { if (d > 0) R.up += d; else R.down -= d; R.ref = R.alt; }
    }
    const last = R.pts[R.pts.length - 1];
    // Standing still also wanders a few metres, so only a real step counts.
    const step = last ? map.distance(ll2(last), ll) : 0;
    if (!last || step >= Math.max(8, c.accuracy / 2)) {
      R.km += step / 1000;
      R.pts.push([+ll[0].toFixed(6), +ll[1].toFixed(6), R.alt == null ? null : Math.round(R.alt), Date.now()]);
      track.addLatLng(ll); store();
    }
    draw();
  }

  function draw() {
    if (!R) return;
    bar.textContent = '';
    const stat = (v, lab) => { const d = el('div'); d.append(el('b', '', v), el('small', '', lab)); return d; };
    const top = el('div', 'recTop');
    top.append(el('i', `recDot${R.paused ? ' off' : ''}`), stat(span(elapsed()), R.paused ? 'Paused' : 'Time'), stat(`${R.km.toFixed(1)} km`, 'Distance'), stat(`${Math.round(R.up)} m`, 'Up'));
    top.append(btn(R.paused ? 'Resume' : 'Pause', pause, 'chip'), btn('Finish', finish, 'chip main'));
    bar.append(top);
    const quiet = !R.paused && !err && lastFix && Date.now() - lastFix > 60e3 ? 'Waiting for GPS…' : err;
    if (quiet) bar.append(el('div', 'recMsg', quiet));
    if (R.turn && !R.said.off) {
      const left = R.turn - Date.now();
      const m = el('div', `recTurn${left <= 0 ? ' now' : left < 30 * MIN ? ' soon' : ''}`);
      m.append(ico(FLAG, 'ti'), el('span', '', left > 0 ? `Turn back by ${hm(R.turn)}` : 'Time to turn back'), el('small', '', left > 0 ? `in ${span(left)}` : `since ${hm(R.turn)}`));
      if (left <= 0) m.append(btn('On my way', () => { R.said.off = 1; store(true); draw(); }, 'chip'));
      bar.append(m);
    }
  }

  function alarms() {
    if (!R) return;
    const now = Date.now(), once = (k, at, until, msg) => {
      if (!at || R.said[k] || now < at || now > until) return;
      R.said[k] = 1; store(true); shout(msg);
    };
    if (!R.said.off) {
      once('soon', R.turn && R.turn - 15 * MIN, R.turn - MIN, ro() ? `Peste 15 minute trebuie să te întorci (${hm(R.turn)}).` : `Turn back in 15 minutes (${hm(R.turn)}).`);
      once('turn', R.turn, R.turn + 6 * HOUR, ro() ? 'E timpul să te întorci.' : 'Time to turn back.');
    }
    once('back', R.back, R.back + 6 * HOUR, ro() ? `Ai zis că te întorci până la ${hm(R.back)}. Anunță-i că ești bine.` : `You planned to be back by ${hm(R.back)}. Let them know you are fine.`);
  }
  async function shout(msg) {
    toast(msg, { label: 'OK', run: () => {} });
    try { navigator.vibrate && navigator.vibrate([400, 150, 400, 150, 400]); } catch { /* no vibration */ }
    try {
      [0, .35, .7].forEach((at) => { const o = tone.createOscillator(), g = tone.createGain(); o.frequency.value = 880; g.gain.value = .25; o.connect(g).connect(tone.destination); o.start(tone.currentTime + at); o.stop(tone.currentTime + at + .2); });
    } catch { /* no sound */ }
    try {
      if ('Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker) (await navigator.serviceWorker.ready).showNotification('Tura', { body: msg, icon: 'icons/icon-192.png', tag: 'tura-tour', renotify: true });
    } catch { /* the message on screen is enough */ }
  }

  function pause() {
    if (R.paused) { R.idle += Date.now() - R.paused; R.paused = 0; } else { R.paused = Date.now(); if (lock) { lock.release().catch(() => {}); lock = null; } }
    store(true); listen(); awake(); draw();
  }
  function stop() {
    if (watch != null) navigator.geolocation.clearWatch(watch);
    watch = null; clearInterval(tick); if (lock) lock.release().catch(() => {}); lock = null;
    R = null; localStorage.removeItem(KEY); track.remove(); bar.hidden = true; document.body.classList.remove('recording');
  }

  function finish() {
    if (!R.paused) pause();
    if (R.pts.length < 2) {
      const old = R; stop();
      return toast('Nothing recorded yet, so nothing was saved', { label: 'Continue', run: () => { R = old; pause(); run(); } });
    }
    const { ov, box } = overlay();
    const name = el('input', 'tourIn'); name.value = R.name; name.placeholder = 'Name this tour'; name.setAttribute('aria-label', 'Name this tour');
    const notes = el('textarea', 'tourIn'); notes.rows = 2; notes.placeholder = 'Notes: snow, who you went with…'; notes.setAttribute('aria-label', 'Notes');
    const grid = el('div', 'tourSum');
    [[span(elapsed()), 'Time'], [`${R.km.toFixed(1)} km`, 'Distance'], [`${Math.round(R.up)} m`, 'Up']].forEach(([v, l]) => { const d = el('div'); d.append(el('b', '', v), el('small', '', l)); grid.append(d); });
    const acts = el('div', 'tourActs');
    const save = btn('Save to trip log', () => { save.disabled = true; saveTrip(name.value.trim(), notes.value.trim()); ov.remove(); }, 'tourBtn main');
    acts.append(save, btn('Keep recording', () => { ov.remove(); pause(); }, 'tourBtn'),
      btn('Discard', () => { const old = R; ov.remove(); stop(); toast('Recording deleted', { label: 'Undo', run: () => { R = old; run(); } }); }, 'tourBtn quiet'));
    box.append(el('h3', '', 'Finish tour'), grid, name, notes, acts);
  }
  function saveTrip(name, notes) {
    // Keep the shape, drop the rest: a day's track has to fit in the synced account.
    let tol = 5, pts = TuraPack.thin(R.pts, tol);
    while (pts.length > 500) { tol *= 1.6; pts = TuraPack.thin(R.pts, tol); }
    // Belongs to the spot it was started from, or to a saved spot it passed within 500 m.
    let spotId = R.spotId;
    if (!spotId) { let best = 500; T.spots().forEach((s) => pts.forEach((p) => { const d = map.distance(ll2(p), [s.lat, s.lng]); if (d < best) { best = d; spotId = s.id; } })); }
    const eles = R.pts.map((p) => p[2]).filter((e) => e != null), d = new Date(R.t0);
    const trip = { id: crypto.randomUUID(), spotId, name: name || 'Tour', notes, photos: [], wx: null, avy: null,
      date: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`,
      track: pts.map((p) => [+p[0].toFixed(5), +p[1].toFixed(5), p[2]]),
      stats: { km: +R.km.toFixed(2), up: Math.round(R.up), down: Math.round(R.down), max: eles.length ? Math.max(...eles) : null, mins: Math.round(elapsed() / MIN) } };
    stop(); TuraTrips.add(trip);
    toast('Saved to your trip log', { label: 'Show', run: () => TuraTrips.open(trip) });
  }

  map.on('dragstart', () => { follow = false; });
  $('locBtn').addEventListener('click', () => { follow = true; });
  document.addEventListener('visibilitychange', () => { if (!R) return; store(true); if (document.visibilityState === 'visible') { awake(); if (!R.paused) listen(); draw(); alarms(); } });
  window.addEventListener('pagehide', () => store(true));

  // Closed in the middle of a tour: carry on where it stopped.
  try { R = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { R = null; }
  if (R && Array.isArray(R.pts)) { run(); toast(R.paused ? 'Your recording is still here, paused' : 'Recording continues'); } else R = null;

  // =====================================================================
  // Ways in
  // =====================================================================
  const go = btn('Start a tour', () => openPlan(TuraRoute.inCard() ? routeTarget() : spotTarget(T.current())), 'goBtn'); go.id = 'goTour'; go.prepend(ico(FLAG, 'ti'));
  $('sheet').append(go);
  openShared();
  window.TuraTour = { plan: () => openPlan(routeTarget()), planText, FLAG, rec: () => R };
})();
