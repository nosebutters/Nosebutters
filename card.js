/* The top of the spot card, and what folds away under it.
   - One box with a verdict for the day, the best hours, and what changed since yesterday.
   - Everything else is a list of one-line sections that open when tapped; you choose which ones start open. */
(() => {
  'use strict';
  const T = window.Tura; if (!T) return;
  const { el, ico, sq } = T;
  const $ = (id) => document.getElementById(id);
  const sheet = $('sheet'), box = $('glance');
  const S = (col, body) => `<svg viewBox="0 0 24 24"><g fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
  const hh = (t) => t.slice(11, 13);
  const after = (t) => String((+hh(t) + 1) % 24).padStart(2, '0');

  // =====================================================================
  // Verdict: a guide from the forecast and the avalanche bulletin.
  // =====================================================================
  // Daylight hours left today, or tomorrow's once today is nearly over.
  function dayHours(w) {
    const hrs = Conditions.ahead(w); if (!hrs.length) return null;
    const today = hrs[0].time.slice(0, 10);
    const light = (d) => hrs.filter((h) => h.isDay && h.time.slice(0, 10) === d);
    let list = light(today), when = 'Today';
    if (list.length < 3) {
      const next = hrs.find((h) => h.time.slice(0, 10) !== today);
      list = next ? light(next.time.slice(0, 10)) : []; when = 'Tomorrow';
    }
    return list.length ? { list, when } : null;
  }

  function verdict(w, a, mode) {
    const day = dayHours(w); if (!day) return null;
    const H = day.list, ski = mode === 'ski', out = [];
    const max = (k) => Math.max(...H.map((h) => h[k] || 0)), sum = (k) => H.reduce((s, h) => s + (h[k] || 0), 0);
    const add = (sev, text) => out.push({ sev, text });
    const level = a && a.kind === 'rating' ? a.level : 0;
    if (level >= 4) add(3, `${a.levelName} avalanche danger (${level})`);
    else if (level === 3) add(2, 'Considerable avalanche danger (3)');
    if (level && a.until && Date.now() - new Date(a.until) > 12 * 3600e3) add(2, 'The avalanche report is out of date');
    const gust = max('gust');
    if (gust >= 80) add(3, `Storm gusts up to ${Math.round(gust)} km/h`);
    else if (gust >= 50) add(2, `Strong gusts up to ${Math.round(gust)} km/h`);
    // Ridges get more wind than the forecast for the spot itself shows.
    const ridge = max('ridge');
    if (ridge >= (gust < 50 ? 50 : 80) && gust < 80) add(ridge >= 80 ? 3 : 2, `Strong wind on ridges, up to ${Math.round(ridge)} km/h`);
    const storms = H.filter((h) => h.code >= 95);
    if (storms.length) add(storms.length >= H.length / 2 ? 3 : 2, `Thunderstorms from ${hh(storms[0].time)}:00`);
    if (H.filter((h) => h.vis != null && h.vis < 1000).length >= H.length / 2) add(2, 'Poor visibility most of the day');
    const snow = sum('snow'), rain = H.reduce((s, h) => s + ((h.snow || 0) >= 0.1 ? 0 : h.rain || 0), 0);
    if (snow >= 8) add(2, `Heavy snowfall, ${Math.round(snow)} cm`);
    if (rain >= 8) add(2, `Heavy rain, ${Math.round(rain)} mm`);
    if (ski && w.snow24 >= 20) add(w.snow24 >= 30 && level >= 3 ? 3 : 2, `${Math.round(w.snow24)} cm of fresh snow, not settled yet`);
    const cold = Math.min(...H.map((h) => h.temp));
    if (cold <= -18) add(2, `Very cold, down to ${Math.round(cold)}°`);
    if (!ski && w.snowDepth >= 0.3) add(2, 'Deep snow on the paths');
    if (!level && w.snowDepth >= 0.2 && (ski || a.kind === 'error')) add(2, a.kind === 'error' ? "Couldn't load the avalanche report" : 'No avalanche report here');
    out.sort((x, y) => y.sev - x.sev);
    const worst = out.length ? out[0].sev : 0;
    if (!worst) {
      out.push({ text: gust < 30 ? 'Light wind' : 'Some wind' });
      if (level) out.push({ text: `${a.levelName} avalanche danger (${level})` });
    }
    return { kind: worst >= 3 ? 'avoid' : worst ? 'careful' : 'good', reasons: out.map((r) => r.text), when: day.when, best: bestHours(H, w, ski) };
  }

  // The longest good stretch of daylight: each hour gets 0-10, then the best run of two hours or more.
  function bestHours(H, w, ski) {
    const score = (h) => {
      let s = 10; const g = h.gust || 0;
      s -= g >= 70 ? 6 : g >= 50 ? 4 : g >= 35 ? 2 : 0;
      if (h.code >= 95) s -= 6;
      if (h.code === 45 || h.code === 48) s -= 4;
      else if (h.vis != null) s -= h.vis < 1000 ? 5 : h.vis < 5000 ? 2 : 0;
      if ((h.rain || 0) >= 0.1 || (h.snow || 0) >= 0.1) s -= (h.rain || 0) >= 2 || (h.snow || 0) >= 1 ? 4 : 2;
      if (h.code >= 3) s -= 1;
      if (ski && h.temp >= 2 && h.code <= 2 && +hh(h.time) >= 11 && w.snowDepth >= 0.2) s -= 3; // the sun softens the snow
      return s;
    };
    const sc = H.map(score), top = Math.max(...sc);
    if (top < 6) return { none: true };
    const floor = Math.max(6, top - 2);
    let best = null;
    for (let i = 0; i < H.length;) {
      if (sc[i] < floor) { i++; continue; }
      let j = i, total = 0; while (j < H.length && sc[j] >= floor) total += sc[j++];
      if (!best || total > best.total) best = { i, j, total };
      i = j;
    }
    const run = H.slice(best.i, best.j);
    const codes = run.map((h) => h.code).sort((x, y) => x - y);
    return { from: hh(run[0].time), to: after(run[run.length - 1].time), all: run.length === H.length,
      code: codes[Math.floor(codes.length / 2)], gust: Math.max(...run.map((h) => h.gust || 0)) };
  }

  // =====================================================================
  // What changed since yesterday: only what is worth a mention.
  // =====================================================================
  function changes(w, a, before) {
    const out = [];
    if (a && a.level && before && before !== a.level) out.push(`avalanche danger ${a.level > before ? 'up' : 'down'} from ${before} to ${a.level}`);
    if (w.snow24 >= 1) out.push(`${Math.round(w.snow24)} cm new snow`);
    if (w.yesterday && Date.now() - w.at < 6 * 3600e3) {
      const dw = w.wind - w.yesterday.wind, dt = w.temp - w.yesterday.temp;
      if (Math.abs(dw) >= 10) out.push(dw > 0 ? 'windier' : 'less wind');
      if (Math.abs(dt) >= 4) out.push(`${Math.abs(Math.round(dt))}° ${dt > 0 ? 'warmer' : 'colder'}`);
    } else if (!out.length) return null; // an old saved copy: nothing to compare with
    return out;
  }

  // Solid signs with a heavy mark, each with its own shape or colour, so they read at a glance when small.
  const round = (col, mark) => `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="${col}"/><path d="${mark}" fill="none" stroke="#fff" stroke-width="3"/></svg>`;
  const LOOK = {
    good: ['Good day', round('#2E9E5B', 'M6.8 12.6l3.6 3.6 6.8-7.6')],
    careful: ['Be careful', '<svg viewBox="0 0 24 24"><path d="M12 3.2 21.8 20.4H2.2z" fill="#FFB020" stroke="#FFB020" stroke-width="3.4"/><path d="M12 8.6v5.4" stroke="#0f2a44" stroke-width="3"/><circle cx="12" cy="18.4" r="1.75" fill="#0f2a44" stroke="none"/></svg>'],
    avoid: ['Avoid', round('#D64545', 'M8 8l8 8M16 8l-8 8')]
  };
  // The same verdict as a small round sign, for the rows of the Saved list.
  function sign(node, v) {
    if (!v) return;
    node.className = `vSign ${v.kind}`; node.innerHTML = LOOK[v.kind][1];
    node.setAttribute('role', 'img'); node.setAttribute('aria-label', LOOK[v.kind][0]); node.title = LOOK[v.kind][0];
    // In the evening the signs already speak about the next day: say so once, above the list.
    if (v.when === 'Tomorrow' && !$('signNote')) { const n = el('p', 'muted small', 'The signs are for tomorrow.'); n.id = 'signNote'; $('savedList').before(n); }
  }
  document.addEventListener('tura:list', () => { const n = $('signNote'); if (n) n.remove(); });
  // Ski and hike judge a day differently.
  document.addEventListener('tura:mode', () => { if (!$('list').hidden) T.openList(); });

  let cur = null, w = null, a = null, before = null, timer = 0;
  function line(icon, ...parts) { const r = el('div', 'gRow'); const t = el('div'); t.append(...parts); r.append(ico(icon, 'gRi'), t); return r; }
  function dotted(list) { // each piece in its own element, so it can be translated on its own
    const s = el('span'); list.forEach((x, i) => { if (i) s.append(' · '); s.append(el('span', '', x)); }); return s;
  }
  function draw() {
    box.textContent = '';
    box.className = 'glance';
    const v = w && a ? verdict(w, a, T.mode()) : null;
    if (!v) { box.append(el('p', 'muted small', w && a ? 'The saved forecast is too old for a verdict.' : 'Checking conditions…')); return; }
    box.classList.add(v.kind);
    const head = el('div', 'gTop'), txt = el('div');
    const t = el('div', 'gT'); t.append(el('b', '', LOOK[v.kind][0]), el('small', '', v.when));
    txt.append(t, dotted(v.reasons.slice(0, 2)));
    head.append(ico(LOOK[v.kind][1], 'gI'), txt);
    box.append(head);
    const b = v.best;
    if (b.none) box.append(line(Icons.line.sun(), el('b', '', 'No good weather window'), dotted([v.when === 'Today' ? 'for the rest of today' : 'tomorrow'])));
    else box.append(line(Icons.line.sun(), el('b', '', b.all ? 'Same weather all day' : `Best weather ${b.from}:00–${b.to}:00`), dotted([Conditions.wxWord(b.code), b.gust >= 30 ? `gusts ${Math.round(b.gust)} km/h` : 'light wind'].filter(Boolean))));
    const ch = changes(w, a, before);
    if (ch) box.append(line(S('#1E7FD6', '<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v4h4M12 8v4l3 2"/>'), el('b', '', 'Since yesterday'), dotted(ch.length ? ch : ['about the same'])));
    box.append(el('small', 'gNote', 'A guide, not a guarantee.'));
  }

  document.addEventListener('tura:spot', (e) => {
    cur = e.detail; w = a = before = null; draw();
    // No answer about avalanches: say so rather than wait for ever.
    clearTimeout(timer); timer = setTimeout(() => { if (!a) { a = { kind: 'error' }; draw(); } }, 9000);
  });
  const onA = async (det) => {
    a = det.a; draw();
    if (a.kind !== 'rating' || !a.regionId) return;
    const d = new Date(Date.now() - 86400e3), spot = cur;
    const lv = await Conditions.levelOn(a, new Date(d - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 10));
    if (cur === spot && lv) { before = lv; draw(); }
  };
  const onW = (det) => { w = det.w; if (!a && T.lastA && T.lastA.spot === det.spot) onA(T.lastA); draw(); };
  document.addEventListener('tura:weather', (e) => onW(e.detail));
  document.addEventListener('tura:avalanche', (e) => onA(e.detail));
  document.addEventListener('tura:mode', () => { if (cur) draw(); });

  // =====================================================================
  // Sections: one line each, open when tapped. Tapping is for this visit; the menu above them
  // sets which ones are open whenever a spot is opened.
  // =====================================================================
  const OPEN = 'tura.sections';
  const chosen = new Set(JSON.parse(localStorage.getItem(OPEN) || '[]')), open = new Set(chosen);
  const L = Icons.line;
  const text = (sel) => { const n = sheet.querySelector(sel); return n ? n.textContent.trim() : ''; };
  const notes = $('spotNotes').closest('.sec'); notes.id = 'notesBox';
  const pick = el('button', 'pickBtn'); pick.type = 'button';
  pick.append(ico(S('currentColor', '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>'), 'ti'), el('span', '', 'Choose open cards'));
  sheet.append(pick);
  // On a wide panel the smaller cards sit in two columns that fill up on their own, so an open card never
  // leaves a hole next to it. On a phone the columns dissolve and the cards follow each other in this order.
  const holder = el('div', 'cardWall'), wall = el('div', 'wall'), cols = [el('div', 'wCol'), el('div', 'wCol')];
  const SMALL = { bestDays: 300, access: 720, hikeBox: 520, tripsBox: 150, notesBox: 210 }; // usual height when open
  holder.append(wall); sheet.append(holder);
  const SECTIONS = [
    ['avy', 'Avalanche', L.size, () => { const r = T.lastA && T.lastA.spot === cur && T.lastA.a; return r && r.kind === 'rating' ? [r.levelName, sq(r.level)] : [text('#avyName')]; }],
    ['wxMore', 'Weather now', () => L.temp(-1), () => (w ? [`${Math.round(w.temp)}°`, ` · ${Math.round(w.wind)} km/h`] : [])],
    ['skiDay', 'Ski day', L.snow, () => [text('#skiDay .sdTile b')]],
    ['bestDays', 'Best day', L.sun, () => [text('#bestDays .trend')]],
    ['access', 'Access', L.car, () => { const n = $('closures').children.length; return n ? [n === 1 ? '1 road closed' : `${n} roads closed`] : []; }],
    ['hikeBox', 'Dangers', L.road, () => { const n = $('hikeBox').querySelectorAll('.hikeRow:not(.bear)').length; return [n ? `${n} to know about` : 'Nothing notable']; }],
    ['tripsBox', 'Trip log', L.trips, () => { const n = $('tripsBox').querySelectorAll('.trip').length; return n ? [n === 1 ? '1 trip' : `${n} trips`] : []; }],
    ['notesBox', 'Your notes', L.pen, () => [$('spotNotes').value.trim().split('\n')[0]]]
  ].map(([id, title, icon, sum], i) => {
    const sec = $(id), head = el('button', 'foldHead'); head.type = 'button';
    const right = el('span', 'fSum');
    head.append(ico(icon(), 'fi'), el('b', '', title), right, el('i', 'fArr'));
    head.setAttribute('aria-controls', id);
    sec.classList.add('fold');
    const card = el('div', 'wCard' + (id in SMALL ? '' : ' wide')); card.style.order = i;
    card.append(head, sec); (id in SMALL ? cols[0] : wall).append(card);
    const paint = () => { const on = open.has(id); head.classList.toggle('open', on); sec.classList.toggle('shut', !on); head.setAttribute('aria-expanded', on); };
    head.onclick = () => {
      const y = head.getBoundingClientRect().top;
      open.has(id) ? open.delete(id) : open.add(id); paint(); arrange();
      sheet.scrollTop += head.getBoundingClientRect().top - y; // the card you tapped stays under your finger
    };
    paint();
    return { id, title, icon, sec, head, card, right, sum, paint, was: null };
  });
  wall.append(...cols);
  // Which small card goes where, so that both columns end level. Depends only on what is open, never on content
  // still loading, so the cards don't wander.
  let laid = '';
  function arrange() {
    const small = SECTIONS.filter((s) => s.id in SMALL && !s.sec.hidden), isOpen = (s) => open.has(s.id), up = small.filter(isOpen), down = small.filter((s) => !isOpen(s));
    const key = small.map((s) => s.id + isOpen(s)).join(); if (key === laid) return; laid = key;
    // Of all ways to split the cards, take the most even one, best with the notes growing to fill the rest.
    let put = null, least = Infinity;
    for (let m = 0; m < 2 ** small.length; m++) {
      const two = [small.filter((s, i) => !(m >> i & 1)), small.filter((s, i) => m >> i & 1)];
      if (!two.every((l) => l.some(isOpen))) continue;
      const h = two.map((l) => l.reduce((n, s) => n + (isOpen(s) ? SMALL[s.id] : 54) + 12, 0)), low = h[1] < h[0] ? 1 : 0;
      const cost = Math.abs(h[0] - h[1]) * (two[low].filter(isOpen).pop().id === 'notesBox' ? 1 : 2);
      if (cost < least) { least = cost; put = two; }
    }
    // Nothing to put side by side, or too uneven: open cards get a row each, the closed ones pair up.
    const rows = !put || least > 500; wall.classList.toggle('rows', rows);
    small.forEach((s) => s.card.classList.remove('full', 'last'));
    if (rows) { up.forEach((s) => s.card.classList.add('full')); if (down.length % 2) down[down.length - 1].card.classList.add('full'); return; }
    put.forEach((list, c) => {
      list.forEach((s, i) => { if (cols[c].children[i] !== s.card) cols[c].insertBefore(s.card, cols[c].children[i] || null); });
      list.filter(isOpen).pop().card.classList.add('last');
    });
  }
  const reset = () => { open.clear(); chosen.forEach((id) => open.add(id)); SECTIONS.forEach((s) => s.paint()); arrange(); };
  document.addEventListener('tura:spot', reset);
  pick.onclick = () => {
    const ov = el('div', 'sendOv'), menu = el('div', 'sendBox pickBox'), x = el('button', 'panelX', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close');
    const close = () => ov.remove(); x.onclick = close; ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
    const save = () => { localStorage.setItem(OPEN, JSON.stringify([...chosen])); reset(); };
    menu.append(x, el('h3', '', 'Open cards'), el('p', 'muted small', 'The ones you switch on are already open on every spot. You can still tap any card to open or close it.'));
    const boxes = SECTIONS.map((s) => {
      const r = el('label', 'pickRow'), cb = el('input', 'switch'); cb.type = 'checkbox'; cb.checked = chosen.has(s.id);
      cb.onchange = () => { cb.checked ? chosen.add(s.id) : chosen.delete(s.id); save(); };
      r.append(ico(s.icon(), 'fi'), el('span', '', s.title), cb); menu.append(r);
      return cb;
    });
    const all = (on) => { SECTIONS.forEach((s) => (on ? chosen.add(s.id) : chosen.delete(s.id))); boxes.forEach((b) => { b.checked = on; }); save(); };
    const acts = el('div', 'pickActs');
    [['Open all', true], ['Close all', false]].forEach(([t, on]) => { const b = el('button', 'tourBtn', t); b.type = 'button'; b.onclick = () => all(on); acts.append(b); });
    menu.append(acts); ov.append(menu); document.body.append(ov);
  };
  function refresh() {
    arrange();
    SECTIONS.forEach((s) => {
      if (s.card.hidden !== s.sec.hidden) s.card.hidden = s.sec.hidden;
      const parts = s.sum(), key = parts.map((p) => (typeof p === 'string' ? p : p.outerHTML)).join('|');
      if (key === s.was) return;
      s.was = key; s.right.textContent = ''; s.right.append(...parts.map((p) => (typeof p === 'string' ? el('span', '', p) : p)));
    });
  }
  // The sections are filled in by different files, so follow the card itself instead of each of them.
  let queued = 0;
  new MutationObserver(() => { if (!queued) queued = setTimeout(() => { queued = 0; refresh(); }, 40); })
    .observe(sheet, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });
  $('spotNotes').addEventListener('input', refresh);
  const reveal = (id) => { const s = SECTIONS.find((x) => x.id === id); if (s && !open.has(id)) s.head.click(); if (s) s.head.scrollIntoView({ block: 'start', behavior: 'smooth' }); };

  // A spot opened from a link is already loading before this file runs.
  if (T.current()) { cur = T.current(); if (T.lastW && T.lastW.spot === cur) onW(T.lastW); if (!a && T.lastA && T.lastA.spot === cur) onA(T.lastA); else draw(); }
  refresh();
  window.TuraCard = { verdict, sign, bestHours, reveal };
})();
