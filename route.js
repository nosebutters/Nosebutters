/* Draw a route on the map, or load a GPX file: distance, height gain and loss,
   an estimated time, the steep parts (30°+) and a height profile. Routes are
   kept on this device and can be exported as GPX. */
(() => {
  'use strict';
  const T = window.Tura; if (!T) return;
  const { map, el, toast } = T;
  const $ = (id) => document.getElementById(id);
  const STORE = 'tura.routes.v1';
  let routes = JSON.parse(localStorage.getItem(STORE) || '[]');
  const saveRoutes = () => localStorage.setItem(STORE, JSON.stringify(routes));

  // Slope bands, the same colours as the slope layer.
  const BANDS = [[45, '#7b2cbf'], [40, '#d62828'], [35, '#f77f00'], [30, '#fcbf49']];
  const bandColor = (deg) => (BANDS.find(([d]) => deg >= d) || [0, null])[1];

  let snap = localStorage.getItem('tura.snap') === '1'; // join new points along marked trails
  let pending = 0;
  let route = null;     // { id, name, pts: [[lat,lng]], ele: [..] | null, saved }
  let editing = false;  // clicks on the map add points
  let steepSegs = [];   // [{col, pts}] for the 3D view
  let samples = [];     // [{lat,lng,d,ele,slope}]
  // Bright with a white edge, so it stands out on dark forest, snow and the paper-like maps alike.
  const edge = L.polyline([], { color: '#fff', weight: 9, opacity: .95, interactive: false }).addTo(map);
  const line = L.polyline([], { color: '#00A8F0', weight: 5, opacity: 1 }).addTo(map);
  const setLine = (pts) => { edge.setLatLngs(pts); line.setLatLngs(pts); };
  const steep = L.layerGroup().addTo(map);
  const dots = L.layerGroup().addTo(map);
  const savedLines = L.layerGroup().addTo(map);
  const hover = L.circleMarker([0, 0], { radius: 6, color: '#fff', weight: 2, fillColor: '#1E7FD6', fillOpacity: 1 });

  // ---------- geometry ----------
  const R = 6371e3, rad = (x) => (x * Math.PI) / 180;
  function dist(a, b) {
    const dLat = rad(b[0] - a[0]), dLng = rad(b[1] - a[1]);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  // Points every ~step metres along the line (keeps the original points too).
  function densify(pts, step) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) { out.push(pts[0]); continue; }
      const a = pts[i - 1], b = pts[i], d = dist(a, b), n = Math.max(1, Math.round(d / step));
      for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    }
    return out;
  }
  // Heights come from open terrain tiles (about 15 m detail), read in the browser, so there is no
  // limit on how often they can be asked for. The Open-Meteo heights service is only a fallback.
  const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/13/{x}/{y}.png';
  const tiles = new Map();
  function demTile(x, y) {
    const k = `${x}/${y}`;
    if (!tiles.has(k)) {
      tiles.set(k, new Promise((res, rej) => {
        const img = new Image(); img.crossOrigin = 'anonymous';
        img.onload = () => {
          try {
            const c = document.createElement('canvas'); c.width = c.height = 256;
            const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0);
            const d = ctx.getImageData(0, 0, 256, 256).data, h = new Float32Array(65536);
            for (let i = 0; i < 65536; i++) h[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
            res(h);
          } catch (e) { rej(e); }
        };
        img.onerror = () => rej(new Error('tile'));
        img.src = DEM.replace('{x}', x).replace('{y}', y);
      }));
      tiles.get(k).catch(() => tiles.delete(k));
    }
    return tiles.get(k);
  }
  async function demHeights(pts) {
    const Z = 2 ** 13 * 256;
    const pos = pts.map(([lat, lng]) => {
      const sl = Math.sin(lat * Math.PI / 180);
      return [(lng + 180) / 360 * Z - 0.5, (0.5 - Math.log((1 + sl) / (1 - sl)) / (4 * Math.PI)) * Z - 0.5];
    });
    const need = new Set();
    pos.forEach(([px, py]) => { for (const dx of [0, 1]) for (const dy of [0, 1]) need.add(`${Math.floor((Math.floor(px) + dx) / 256)}/${Math.floor((Math.floor(py) + dy) / 256)}`); });
    const got = {};
    await Promise.all([...need].map(async (k) => { const [x, y] = k.split('/').map(Number); got[k] = await demTile(x, y); }));
    const at = (gx, gy) => got[`${Math.floor(gx / 256)}/${Math.floor(gy / 256)}`][(gy % 256) * 256 + (gx % 256)];
    return pos.map(([px, py]) => {
      const x0 = Math.floor(px), y0 = Math.floor(py), fx = px - x0, fy = py - y0;
      return at(x0, y0) * (1 - fx) * (1 - fy) + at(x0 + 1, y0) * fx * (1 - fy) + at(x0, y0 + 1) * (1 - fx) * fy + at(x0 + 1, y0 + 1) * fx * fy;
    });
  }
  async function meteoHeights(pts) {
    const out = [];
    for (let i = 0; i < pts.length; i += 100) {
      const chunk = pts.slice(i, i + 100);
      const url = 'https://api.open-meteo.com/v1/elevation?latitude=' + chunk.map((p) => p[0].toFixed(5)).join(',')
        + '&longitude=' + chunk.map((p) => p[1].toFixed(5)).join(',');
      const j = await (await fetch(url, { signal: AbortSignal.timeout(15e3) })).json();
      if (!Array.isArray(j.elevation)) throw new Error('no elevation');
      out.push(...j.elevation);
    }
    return out;
  }
  async function elevations(pts) {
    try { return await demHeights(pts); } catch (e) { return meteoHeights(pts); }
  }

  // Where each click ended (for handles and Undo) when points were added in runs along a trail.
  function anchorIdx() {
    if (!route || !route.steps) return route && route.pts.length ? [0, route.pts.length - 1] : [];
    const out = []; let n = 0;
    route.steps.forEach((c) => { n += c; out.push(n - 1); });
    return out;
  }

  // ---------- stats ----------
  let calcSeq = 0;
  async function recalc() {
    const seq = ++calcSeq;
    const pts = route ? route.pts : [];
    setLine(pts);
    dots.clearLayers();
    // While editing, every point is a handle: drag it to move it, right-click it to remove it.
    // (Long trail-following routes only get a handle on the points you clicked.)
    if (editing) {
      const marks = pts.length <= 80 ? pts.map((_, i) => i) : anchorIdx();
      marks.forEach((i) => {
        const end = i === 0 || i === pts.length - 1;
        const m = L.marker(pts[i], { draggable: true, icon: L.divIcon({ className: '', html: `<div class="rdot${end ? ' end' : ''}"></div>`, iconSize: [18, 18], iconAnchor: [9, 9] }) }).addTo(dots);
        m.on('drag', () => { const ll = m.getLatLng(); pts[i] = [ll.lat, ll.lng]; setLine(pts); });
        m.on('dragend', () => { route.ele = null; recalc(); });
        m.on('contextmenu', (e) => { L.DomEvent.stop(e); pts.splice(i, 1); route.steps = null; route.ele = null; recalc(); });
        m.on('click', (e) => L.DomEvent.stop(e));
      });
    }
    steep.clearLayers(); steepSegs = [];
    if (pts.length < 2) { samples = []; drawBar(); return; }

    // Long imported tracks: sample every 50 m; drawn routes every 30 m.
    let total = 0; for (let i = 1; i < pts.length; i++) total += dist(pts[i - 1], pts[i]);
    const step = Math.max(30, total / 300);
    let s, ele;
    if (route.ele && route.ele.length === pts.length && pts.length > 30) { s = pts; ele = route.ele; }
    else {
      s = densify(pts, step);
      // Trail-following routes have very many short pieces: keep at most ~300 samples (the heights service counts every point).
      if (s.length > 300) { const k = s.length / 300, t = []; for (let i = 0; i < 300; i++) t.push(s[Math.floor(i * k)]); t.push(s[s.length - 1]); s = t; }
      loadingEle = true; drawBar(true);
      try { ele = await elevations(s); } catch { ele = null; }
      if (seq !== calcSeq) return;
      loadingEle = false;
    }
    let d = 0;
    samples = s.map((p, i) => { if (i) d += dist(s[i - 1], p); return { lat: p[0], lng: p[1], d, ele: ele ? ele[i] : null, slope: 0 }; });
    // Slope over ~80 m windows, so a single noisy point doesn't count as steep.
    samples.forEach((p, i) => {
      if (p.ele == null) return;
      let j = i; while (j < samples.length - 1 && samples[j].d - p.d < 80) j++;
      const run = samples[j].d - p.d, rise = samples[j].ele - p.ele;
      p.slope = run > 20 ? (Math.atan(Math.abs(rise) / run) * 180) / Math.PI : 0;
    });
    // Steep stretches on the map.
    let runPts = [], runCol = null;
    const flush = () => { if (runPts.length > 1) { L.polyline(runPts, { color: runCol, weight: 5.5, opacity: 1 }).addTo(steep); steepSegs.push({ col: runCol, pts: runPts }); } runPts = []; };
    samples.forEach((p) => {
      const c = bandColor(p.slope);
      if (c !== runCol) { if (runPts.length) runPts.push([p.lat, p.lng]); flush(); runCol = c; }
      if (c) runPts.push([p.lat, p.lng]);
    });
    flush();
    line.bringToFront && steep.eachLayer((l) => l.bringToFront());
    drawBar();
  }

  function stats() {
    if (samples.length < 2) return null;
    let up = 0, down = 0, max = -1e9, min = 1e9, maxSlope = 0, steepM = 0;
    samples.forEach((p, i) => {
      if (p.ele == null) return;
      max = Math.max(max, p.ele); min = Math.min(min, p.ele); maxSlope = Math.max(maxSlope, p.slope);
      if (i) {
        const dh = p.ele - samples[i - 1].ele;
        if (dh > 0) up += dh; else down -= dh;
        if (samples[i - 1].slope >= 30) steepM += p.d - samples[i - 1].d;
      }
    });
    const km = samples[samples.length - 1].d / 1000;
    const hasEle = samples[0].ele != null;
    // Hiking time (DAV/Swiss rule): 4 km/h on the flat, 300 m/h up, 500 m/h down.
    // On skis: 400 m/h up on skins, and the way down is quick (about 1500 m/h plus changeover).
    const ski = T.mode && T.mode() === 'ski';
    const th = km / 4, tv = ski ? up / 400 : up / 300 + down / 500;
    const hrs = ski ? Math.max(th * 0.6, tv) + Math.min(th * 0.6, tv) / 2 + down / 1500 + (down > 100 ? 0.25 : 0) : Math.max(th, tv) + Math.min(th, tv) / 2;
    return { km, up, down, max, min, maxSlope, steepM, hrs, hasEle };
  }
  const fmtH = (h) => { const m = Math.round(h * 60); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`; };

  // ---------- the route bar ----------
  let mini = false, loadingEle = false;
  document.addEventListener('tura:mode', () => { if (route) drawBar(); });
  const bar = el('section', 'routeBar'); bar.id = 'routeBar'; bar.hidden = true;
  const body = el('div', 'rbody'); // redrawn often; the resize bar above it stays put
  bar.append(el('div', 'grab'), body);
  document.body.append(bar);
  const size = T.resizable(bar, { enabled: () => !(mini && !editing), onClose: () => { if (editing) return; mini = true; drawBar(); } });
  // Swipe the minimised line up to open the panel again.
  let my = null;
  bar.addEventListener('touchstart', (e) => { my = mini && !editing ? e.touches[0].clientY : null; }, { passive: true });
  bar.addEventListener('touchend', (e) => { if (my != null && mini && my - e.changedTouches[0].clientY > 25) { e.preventDefault(); mini = false; drawBar(); } my = null; });
  const file = el('input'); file.type = 'file'; file.accept = '.gpx,application/gpx+xml'; file.hidden = true;
  document.body.append(file);

  function btn(label, fn, cls) { const b = el('button', cls || 'rb', label); b.type = 'button'; b.onclick = fn; return b; }

  // Distance, climb, time and steepness: six numbers with their icons.
  function numbers(st) {
    const grid = el('div', 'rstats');
    const cell = (icon, v, lab) => { const c = el('div'); c.append(T.ico(Icons.line[icon](), 'si'), el('b', '', v), el('small', '', lab)); grid.append(c); };
    cell('length', `${st.km.toFixed(1)} km`, 'Distance');
    cell('up', st.hasEle ? `${Math.round(st.up)} m` : '…', 'Up');
    cell('down', st.hasEle ? `${Math.round(st.down)} m` : '…', 'Down');
    cell('clock', st.hasEle ? fmtH(st.hrs) : '…', T.mode && T.mode() === 'ski' ? 'Ski tour time ≈' : 'Hiking time ≈');
    cell('steep', st.hasEle ? `${Math.round(st.maxSlope)}°` : '…', st.steepM > 0 ? `Steepest · ${Math.round(st.steepM)} m over 30°` : 'Steepest');
    cell('peak', st.hasEle ? `${Math.round(st.max)} m` : '…', 'Highest point');
    return grid;
  }

  // The route's own part of the "full conditions" card, so everything about the tour is in one place.
  const inCard = () => { const c = T.current(); return !!(route && !editing && c && c.ofRoute === route.id && !$('sheet').hidden); };
  function drawCard() {
    const box = $('routeCard'); box.textContent = '';
    const st = inCard() ? stats() : null;
    box.hidden = !st; if (!st) return;
    box.append(numbers(st));
    if (st.hasEle) { box.append(profile()); const av = condData && danger(condData.a); if (av) box.append(av); }
    box.append(buttons());
  }
  document.addEventListener('tura:spot', () => { if (route) drawBar(); });
  // Closing the card brings the panel back.
  let was = $('sheet').hidden;
  new MutationObserver(() => { const now = $('sheet').hidden; if (now !== was) { was = now; if (route && now) drawBar(); } }).observe($('sheet'), { attributes: true, attributeFilter: ['hidden'] });

  // What you can do with the route: under the panel, and in the full card as well.
  function buttons() {
    const tools = el('div', 'rtools');
    if (editing) {
      const follow = el('label', 'rb rfollow'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = snap;
      cb.onchange = () => { snap = cb.checked; localStorage.setItem('tura.snap', snap ? '1' : ''); };
      follow.append(cb, el('span', '', 'Follow trails')); follow.title = 'Each new point is joined to the last one along marked paths';
      tools.append(follow,
        btn('Undo', () => { const n = route.steps && route.steps.length ? route.steps.pop() : 1; route.pts.splice(-n, n); route.ele = null; recalc(); }),
        btn('Start over', () => { route.pts = []; route.steps = []; route.ele = null; recalc(); }),
        btn('Done', () => { editing = false; T.busy = false; map.getContainer().classList.remove('drawing'); recalc(); }, 'rb main'));
    } else {
      tools.append(btn('Edit', () => startEditing()));
    }
    // Out and back: add the same way back down to the start (press again to make it one way).
    if (route.pts.length >= 2 && !pending) {
      const ob = btn(route.backFrom ? 'One way' : 'Out and back ⇄', () => {
        if (route.backFrom) {
          route.pts = route.pts.slice(0, route.backFrom); if (route.ele) route.ele = route.ele.slice(0, route.backFrom);
          route.steps = null; delete route.backFrom;
        } else {
          const n = route.pts.length; route.backFrom = n;
          const back = route.pts.slice(0, -1).reverse().map((p) => [...p]);
          route.pts = route.pts.concat(back);
          route.ele = route.ele && route.ele.length === n ? route.ele.concat(route.ele.slice(0, -1).reverse()) : null;
          route.steps = null;
        }
        if (route.saved) { const r = routes.find((x) => x.id === route.id); if (r) { r.pts = route.pts; r.ele = route.ele; if (route.backFrom) r.backFrom = route.backFrom; else delete r.backFrom; saveRoutes(); drawSavedLines(); } }
        recalc();
      });
      ob.title = 'Come back down the same way you went up';
      tools.append(ob);
    }
    const card = inCard(), end = (run) => () => { if (card) T.closeSheet(); run(); };
    if (!editing && window.TuraRelief && route.pts.length > 1) { const f = btn('Fly in 3D', () => TuraRelief.fly()); f.title = 'Fly along the route in the 3D view'; tools.append(f); }
    if (!editing) tools.append(btn('Close route', end(closeRoute)));
    tools.append(btn('GPX ↓', exportGpx), btn(route.saved ? 'Delete' : 'Save', route.saved ? end(deleteRoute) : saveRoute, route.saved ? 'rb' : 'rb main'));
    return tools;
  }

  function drawBar(loading) {
    document.dispatchEvent(new CustomEvent('tura:route'));
    drawCard();
    // With the full conditions of this route open, the panel's content is in that card.
    if (!route || inCard()) { bar.hidden = true; return; }
    bar.hidden = false;
    const keep = bar.scrollTop, keepX = fc ? fc.wrap.scrollLeft : 0; // redrawing must not lose your place
    body.textContent = '';
    bar.classList.toggle('mini', mini && !editing);
    if (mini && !editing) {
      // Minimised: one small line that brings the full panel back.
      const st0 = stats();
      const show = btn('', () => { mini = false; drawBar(); }, 'rmini');
      show.title = 'Show route details';
      show.append(T.ico(Icons.line.snowLine(), 'si'), el('b', '', route.name || 'Route'), el('small', '', st0 ? `${st0.km.toFixed(1)} km${st0.hasEle ? ` · ${Math.round(st0.up)} m up` : ''}` : ''), el('span', 'rshow', 'Show ▴'));
      const x = btn('×', closeRoute, 'rx'); x.title = 'Close this route';
      body.append(show, x);
      return;
    }
    const head = el('div', 'rhead');
    const name = el('input', 'rname'); name.value = route.name || ''; name.placeholder = 'Name this route';
    name.oninput = () => { route.name = name.value; if (route.saved) { saveRoutes(); } };
    const mn = btn(editing ? '×' : '–', () => { if (editing) return closeRoute(); mini = true; drawBar(); }, 'rx');
    mn.title = editing ? 'Close' : 'Minimise (the route stays on the map)'; mn.setAttribute('aria-label', mn.title);
    head.append(name, mn);
    body.append(head);

    const st = stats();
    if (!st) {
      body.append(el('p', 'muted rhint', editing ? 'Click or tap the map to add points. Drag a point to move it, right-click it to remove it.' : 'Empty route'));
    } else {
      body.append(numbers(st));
      if (st.hasEle) { body.append(profile()); if (!editing) body.append(conditions()); }
      else if (loading || loadingEle) body.append(el('p', 'muted rhint', 'Getting heights…'));
      else body.append(el('p', 'muted rhint', "Couldn't get heights just now. Try again in a minute."));
    }
    const tools = buttons();
    let go = null;
    if (!editing && st && st.hasEle && window.TuraTour) { go = btn('Start a tour', TuraTour.plan, 'goBtn'); go.prepend(T.ico(TuraTour.FLAG, 'ti')); }
    body.append(tools);
    if (go) body.append(go);
    if (!editing && st && st.hasEle) { body.append(forecast()); fc.wrap.scrollLeft = keepX; }
    bar.scrollTop = keep;
  }

  // The full forecast for the highest point, further down the panel. Fetched when you get near it.
  let fc = null;
  function forecast() {
    const top = samples.reduce((a, b) => (b.ele > a.ele ? b : a));
    const key = `${top.lat.toFixed(3)},${top.lng.toFixed(3)}`;
    if (!fc || fc.key !== key) {
      if (fc) fc.seen.disconnect();
      const f = fc = { key, ...WxDetail.inline('Forecast at the top') };
      f.seen = new IntersectionObserver(async (es) => {
        if (!es.some((x) => x.isIntersecting) || f.busy) return;
        f.busy = true;
        while (bar.matches('.dragging, .settling')) await new Promise((r) => setTimeout(r, 80)); // don't draw while the panel moves
        if (await f.load(top)) f.seen.disconnect(); // offline: try again next time it scrolls into view
        f.busy = false;
      }, { root: bar, rootMargin: '0px 0px 300px 0px' });
      f.seen.observe(f.box);
    }
    return fc.box;
  }

  // Weather and avalanche danger for the route, taken at its highest point.
  let condKey = '', condData = null;
  // The danger levels the route actually passes through, and the problems on it.
  function danger(a) {
    if (!a || a.kind !== 'rating') return null;
    const eles = samples.map((p) => p.ele), lo = Math.min(...eles), hi = Math.max(...eles);
    const av = el('div', 'ravy');
    const split = a.splitAt && a.above !== a.below ? +a.splitAt : null;
    const parts = [];
    if (split && lo < split && hi > split) parts.push([a.below, `below ${split} m`], [a.above, `above ${split} m`]);
    else parts.push([split ? (hi > split ? a.above : a.below) : a.level, `${Math.round(lo)}–${Math.round(hi)} m`]);
    av.append(el('b', '', `Avalanche · ${a.region}`));
    parts.forEach(([l, where]) => { const s = el('span', 'rav'); s.append(T.sq(l), el('span', '', `${Conditions.LEVEL_NAMES[l] || 'No rating'} ${where}`)); av.append(s); });
    const probs = [...new Set(a.problems.filter((p) => !(p.elevation.lowerBound && hi < +p.elevation.lowerBound) && !(p.elevation.upperBound && lo > +p.elevation.upperBound)).map((p) => p.name))];
    if (probs.length) av.append(el('small', 'muted', `On this route: ${probs.join(', ').toLowerCase()}`));
    const st = stats();
    if (st && st.steepM > 0 && Math.max(...parts.map((p) => p[0])) >= 3) av.append(el('small', 'rwarn', `Careful: ${Math.round(st.steepM)} m of this route is steeper than 30° with danger ${Math.max(...parts.map((p) => p[0]))}.`));
    return av;
  }
  function conditions() {
    const box = el('div', 'rcond');
    const top = samples.reduce((a, b) => (b.ele > a.ele ? b : a));
    const key = `${top.lat.toFixed(3)},${top.lng.toFixed(3)}`;
    const C = window.Conditions;
    const draw = () => {
      box.textContent = '';
      const { w, a } = condData;
      const row = el('div', 'rcrow');
      const chip = (icon, big, small) => { const c = el('div', 'rc'); c.append(icon, el('b', '', big), el('small', '', small)); row.append(c); };
      if (w) {
        chip(T.ico(Icons.weather(w.code, w.isDay), 'si'), `${Math.round(w.temp)}°`, `${w.word} at the top`);
        chip(T.ico(Icons.line.wind(), 'si'), `${Math.round(w.wind)} km/h`, w.gust >= 40 ? `gusts ${Math.round(w.gust)}` : `wind ${w.windDir}`);
        chip(T.ico(Icons.line.snow(), 'si'), `${Math.round(w.snow24)} cm`, 'new snow 24 h');
        if (w.snowDepth != null) chip(T.ico(Icons.line.depth(), 'si'), `${Math.round(w.snowDepth * 100)} cm`, 'snow depth');
      }
      box.append(row);
      const av = danger(a);
      if (av) box.append(av);
      else if (a && a.note) box.append(el('small', 'muted', `Avalanche: ${a.note}`));
      const more = btn('Full conditions at the top ›', () => {
        T.openSpot({ id: crypto.randomUUID(), lat: top.lat, lng: top.lng, name: `${route.name || 'Route'} · top`, notes: '', alt: Math.round(top.ele), ofRoute: route.id });
      }, 'rb');
      box.append(more);
    };
    if (condKey === key && condData) { draw(); return box; }
    box.append(el('p', 'muted rhint', 'Getting conditions for this route…'));
    condKey = key; condData = null;
    Promise.all([C.weather(top.lat, top.lng).catch(() => null), C.avalanche(top.lat, top.lng).catch(() => null)]).then(([w, a]) => {
      if (condKey !== key) return;
      condData = { w, a };
      if (box.isConnected) draw(); else if (route && !editing) drawBar();
    });
    return box;
  }

  // Height profile with the steep parts coloured underneath.
  function profile() {
    const W = 600, H = 110, P = 4;
    const s = samples, D = s[s.length - 1].d || 1;
    let lo = Math.min(...s.map((p) => p.ele)), hi = Math.max(...s.map((p) => p.ele));
    if (hi - lo < 50) { hi += 25; lo -= 25; }
    const x = (d) => P + (d / D) * (W - 2 * P), y = (e) => P + (1 - (e - lo) / (hi - lo)) * (H - 22);
    let path = `M${x(0)},${H - 14}`; s.forEach((p) => { path += `L${x(p.d).toFixed(1)},${y(p.ele).toFixed(1)}`; }); path += `L${x(D)},${H - 14}Z`;
    let bands = '';
    for (let i = 1; i < s.length; i++) {
      const c = bandColor(s[i - 1].slope);
      if (c) bands += `<rect x="${x(s[i - 1].d).toFixed(1)}" y="${H - 10}" width="${Math.max(1, x(s[i].d) - x(s[i - 1].d)).toFixed(1)}" height="8" fill="${c}" stroke="none"/>`;
    }
    const wrap = el('div', 'rprof');
    wrap.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path d="${path}" fill="rgba(30,127,214,.15)" stroke="#1E7FD6" stroke-width="1.6" vector-effect="non-scaling-stroke"/>`
      + `<rect x="${P}" y="${H - 10}" width="${W - 2 * P}" height="8" fill="#eef2f6" stroke="none"/>${bands}<line class="cur" x1="0" x2="0" y1="0" y2="${H - 12}" stroke="#0f2a44" stroke-width="1" vector-effect="non-scaling-stroke" opacity="0"/></svg>`
      + `<div class="rlab"><span>${Math.round(hi)} m</span><span>${Math.round(lo)} m</span></div>`
      + '<div class="rkey"><i style="background:#fcbf49"></i>30°<i style="background:#f77f00"></i>35°<i style="background:#d62828"></i>40°<i style="background:#7b2cbf"></i>45°+</div>';
    const svg = wrap.querySelector('svg'), cur = wrap.querySelector('.cur');
    const showAt = (cx) => {
      const r = svg.getBoundingClientRect(); const d = ((cx - r.left) / r.width) * D;
      const p = s.reduce((a, b) => (Math.abs(b.d - d) < Math.abs(a.d - d) ? b : a));
      const vx = x(p.d); cur.setAttribute('x1', vx); cur.setAttribute('x2', vx); cur.setAttribute('opacity', 1);
      hover.setLatLng([p.lat, p.lng]).addTo(map);
      tip.textContent = `${(p.d / 1000).toFixed(1)} km · ${Math.round(p.ele)} m · ${Math.round(p.slope)}°`;
    };
    const tip = el('div', 'rtip', 'Move along the profile to see it on the map');
    svg.addEventListener('pointermove', (e) => showAt(e.clientX));
    svg.addEventListener('pointerdown', (e) => showAt(e.clientX));
    svg.addEventListener('pointerleave', () => { cur.setAttribute('opacity', 0); hover.remove(); });
    wrap.append(tip);
    return wrap;
  }

  // ---------- actions ----------
  function startEditing() {
    mini = false; size.reset(); bar.scrollTop = 0;
    editing = true; T.busy = true;
    map.getContainer().classList.add('drawing');
    T.closeSheet(); $('list').hidden = true; T.fold(true);
    recalc();
  }
  function newRoute() {
    route = { id: crypto.randomUUID(), name: '', pts: [], steps: [], ele: null, saved: false };
    startEditing();
  }
  function closeRoute() {
    mini = false;
    editing = false; T.busy = false; map.getContainer().classList.remove('drawing');
    route = null; samples = []; hover.remove(); recalc();
    drawSavedLines();
  }
  function saveRoute() {
    if (!route || route.pts.length < 2) return toast('Add at least two points');
    route.name = route.name.trim() || `Route ${new Date().toLocaleDateString()}`;
    route.saved = true;
    routes = routes.filter((r) => r.id !== route.id).concat([{ id: route.id, name: route.name, pts: route.pts, ele: route.ele, saved: true, ...(route.backFrom ? { backFrom: route.backFrom } : {}), ...((routes.find((r) => r.id === route.id) || {}).fav ? { fav: true } : {}) }]);
    saveRoutes(); toast('Route saved'); drawBar(); drawSavedLines(); giveName(routes.find((r) => r.id === route.id));
  }
  function deleteRoute() {
    const gone = routes.find((x) => x.id === route.id);
    routes = routes.filter((x) => x.id !== route.id); saveRoutes();
    closeRoute();
    toast('Route deleted', { label: 'Undo', run: () => { if (gone) { routes.push(gone); saveRoutes(); openRoute(gone); } } });
  }
  function openRoute(r) {
    mini = false; size.reset(); bar.scrollTop = 0;
    route = { ...r, pts: r.pts.map((p) => [...p]) };
    editing = false; T.busy = false;
    T.closeSheet(); $('list').hidden = true; T.fold(true);
    recalc(); drawSavedLines(); frame(true);
    document.dispatchEvent(new CustomEvent('tura:routeopen'));
    giveName(r);
  }
  // The part of the map that is not under a panel or buttons, as space to keep free on each side.
  function room() {
    const m = map.getContainer().getBoundingClientRect(), b = bar.hidden ? null : bar.getBoundingClientRect(), wide = innerWidth >= 1024;
    const side = { left: 36, top: 84, right: wide ? 140 : 64, bottom: 48 };
    if (!b || !b.height) return side;
    const above = { ...side, bottom: Math.max(48, m.bottom - b.top + 24) }, beside = { ...side, left: b.right - m.left + 36 };
    const fits = (s) => Math.min(m.width - s.left - s.right, 1.6 * (m.height - s.top - s.bottom));
    return wide && fits(beside) > fits(above) ? beside : above;
  }
  // Keep the open route in that part, also while its panel is still growing, until the map is moved by hand.
  let framing = 0;
  function frame(now) {
    if (!route || route.pts.length < 2 || (!now && Date.now() > framing)) return; if (now) framing = Date.now() + 5000;
    const s = room(), m = map.getSize(); if (m.x - s.left - s.right < 60 || m.y - s.top - s.bottom < 60) return;
    if (T.is3d && T.is3d()) { if (!now) document.dispatchEvent(new CustomEvent('tura:routeframe')); return; }
    map.fitBounds(L.latLngBounds(route.pts), { paddingTopLeft: [s.left, s.top], paddingBottomRight: [s.right, s.bottom], maxZoom: 16, animate: false });
  }
  ['pointerdown', 'wheel'].forEach((n) => window.addEventListener(n, () => { framing = 0; }, { capture: true, passive: true }));
  let again = 0; const reframe = () => { clearTimeout(again); again = setTimeout(() => frame(), 120); };
  new ResizeObserver(reframe).observe(bar); map.on('resize', reframe);

  // A route without a name of its own is called after the peak or hut at its highest point, or where it ends.
  const DATED = /^Route \d+[\/.\- ]+\d+[\/.\- ]+\d+\.?$/;
  async function giveName(r) {
    if (!window.TuraPlaces || !r.saved || !DATED.test(r.name) || r.pts.length < 2) return;
    let top = null; if (r.ele && r.ele.length === r.pts.length) { let i = 0; r.ele.forEach((e, k) => { if (e > r.ele[i]) i = k; }); top = r.pts[i]; }
    else { const t = await topOf(r).catch(() => null); if (t && t.lat != null) top = [t.lat, t.lng]; }
    const end = r.pts[r.pts.length - 1], mine = (p) => { const s = T.spots().map((x) => [dist(p, [x.lat, x.lng]), x.name]).filter((x) => x[0] < 400 && x[1]).sort((a, b) => a[0] - b[0])[0]; return s && s[1]; };
    let name = null;
    for (const p of [top, end, r.pts[0]].filter(Boolean)) { name = mine(p) || await TuraPlaces.near(p[0], p[1], 700); if (name) break; }
    const now = routes.find((x) => x.id === r.id); if (!name || !now || !DATED.test(now.name)) return; // renamed or deleted meanwhile
    let full = name, n = 2; while (routes.some((x) => x.id !== r.id && x.name === full)) full = `${name} ${n++}`;
    now.name = full; saveRoutes(); drawSavedLines(); if (!$('list').hidden) T.openList();
    if (route && route.id === r.id) { route.name = full; const box = body.querySelector('.rname'); if (box) { if (document.activeElement !== box) box.value = full; } else drawBar(); }
  }

  function addPoint(lat, lng) {
    if (!editing || !route) return false;
    if (!route.steps) route.steps = route.pts.map(() => 1);
    delete route.backFrom;
    // Trail-following clicks wait for the one before, so each piece starts where the last one ended.
    if (snap && (pending || route.pts.length)) {
      const mine = route; pending++; drawBar(true);
      queue = queue.then(() => snapTo(mine, lat, lng)).finally(() => { pending--; if (route === mine) recalc(); });
      return true;
    }
    route.pts.push([lat, lng]); route.steps.push(1); route.ele = null;
    recalc();
    return true;
  }
  let queue = Promise.resolve();
  async function snapTo(mine, lat, lng) {
    if (route !== mine || !editing) return;
    const prev = route.pts[route.pts.length - 1];
    if (!prev || dist(prev, [lat, lng]) >= 30000) { route.pts.push([lat, lng]); route.steps.push(1); route.ele = null; return; }
    {
      // Ask the BRouter hiking router for the path between the last point and this one.
      const url = `https://brouter.de/brouter?lonlats=${prev[1].toFixed(6)},${prev[0].toFixed(6)}|${lng.toFixed(6)},${lat.toFixed(6)}&profile=hiking-mountain&alternativeidx=0&format=geojson`;
      let co;
      try {
        const c = new AbortController(); const t = setTimeout(() => c.abort(), 12000);
        const x = await fetch(url, { signal: c.signal }); clearTimeout(t);
        if (!x.ok) throw new Error('router');
        const j = await x.json();
        const all = j.features[0].geometry.coordinates;
        co = all.slice(1).map((q) => [q[1], q[0]]);
        if (!co.length) throw new Error('empty');
        if (all.every((q) => Number.isFinite(q[2]))) { co.ele = all.slice(1).map((q) => q[2]); co.ele0 = all[0][2]; }
      } catch (e) { toast('No trail found there, joined with a straight line'); co = [[lat, lng]]; }
      if (route !== mine || !editing) return;
      const known = co.ele && (route.pts.length === 1 || (route.ele && route.ele.length === route.pts.length));
      const ele = known ? (route.pts.length === 1 ? [co.ele0] : route.ele).concat(co.ele) : null;
      route.pts.push(...co); route.steps.push(co.length); route.ele = ele;
    }
  }
  map.on('click', (e) => { addPoint(e.latlng.lat, e.latlng.lng); });

  // ---------- GPX ----------
  function exportGpx() {
    if (!route || route.pts.length < 2) return toast('Nothing to export yet');
    const name = (route.name || 'Tura route').replace(/[<&>"]/g, '');
    const useEle = samples.length === route.pts.length || !samples.length ? null : samples;
    const pts = useEle || route.pts.map((p, i) => ({ lat: p[0], lng: p[1], ele: route.ele ? route.ele[i] : null }));
    const trk = pts.map((p) => `<trkpt lat="${(p.lat ?? p[0]).toFixed(6)}" lon="${(p.lng ?? p[1]).toFixed(6)}">${p.ele != null ? `<ele>${Math.round(p.ele)}</ele>` : ''}</trkpt>`).join('\n      ');
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Tura" xmlns="http://www.topografix.com/GPX/1/1">\n  <trk><name>${name}</name>\n    <trkseg>\n      ${trk}\n    </trkseg>\n  </trk>\n</gpx>\n`;
    const a = el('a'); a.href = URL.createObjectURL(new Blob([xml], { type: 'application/gpx+xml' }));
    a.download = `${name.replace(/[^\w\- ]+/g, '').trim() || 'route'}.gpx`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  file.onchange = async () => {
    const f = file.files[0]; file.value = '';
    if (!f) return;
    try {
      const doc = new DOMParser().parseFromString(await f.text(), 'application/xml');
      let nodes = [...doc.getElementsByTagName('trkpt')];
      if (!nodes.length) nodes = [...doc.getElementsByTagName('rtept')];
      if (!nodes.length) nodes = [...doc.getElementsByTagName('wpt')];
      let pts = nodes.map((n) => { const e = n.getElementsByTagName('ele')[0]; return [+n.getAttribute('lat'), +n.getAttribute('lon'), e ? +e.textContent : null]; })
        .filter((p) => isFinite(p[0]) && isFinite(p[1]));
      if (pts.length < 2) return toast('No track found in that file');
      // Thin out very dense tracks (keep a point every ~15 m).
      const thin = [pts[0]];
      pts.forEach((p) => { if (dist(thin[thin.length - 1], p) >= 15) thin.push(p); });
      if (thin[thin.length - 1] !== pts[pts.length - 1]) thin.push(pts[pts.length - 1]);
      const nm = doc.getElementsByTagName('name')[0];
      const hasEle = thin.every((p) => p[2] != null && isFinite(p[2]));
      openRoute({ id: crypto.randomUUID(), name: nm ? nm.textContent.trim() : f.name.replace(/\.gpx$/i, ''),
        pts: thin.map((p) => [p[0], p[1]]), ele: hasEle ? thin.map((p) => p[2]) : null, saved: false });
      toast(`Loaded ${thin.length} points`);
    } catch { toast('Could not read that GPX file'); }
  };

  // ---------- saved routes on the map and in the Saved list ----------
  function drawSavedLines() {
    savedLines.clearLayers();
    routes.forEach((r) => {
      if (route && route.id === r.id) return;
      const pl = L.polyline(r.pts, { color: '#00A8F0', weight: 3.5, opacity: 1, dashArray: '7 7' });
      L.polyline(r.pts, { color: '#fff', weight: 6, opacity: .7, interactive: false }).addTo(savedLines); pl.addTo(savedLines);
      pl.on('click', (e) => { L.DomEvent.stop(e); openRoute(r); });
      pl.bindTooltip(r.name, { sticky: true });
    });
  }
  drawSavedLines();

  // Highest point of a saved route (remembered until the route changes).
  const tops = new Map();
  async function topOf(r) {
    if (!r.pts.length) return null;
    const key = `${r.id}|${JSON.stringify(r.pts)}`;
    if (tops.has(key)) return tops.get(key);
    let s = r.pts, ele = r.ele && r.ele.length === s.length ? r.ele : null;
    if (!ele) {
      let total = 0; for (let i = 1; i < s.length; i++) total += dist(s[i - 1], s[i]);
      s = densify(s, Math.max(30, total / 200));
      if (s.length > 200) { const k = s.length / 200; s = Array.from({ length: 200 }, (_, i) => s[Math.floor(i * k)]).concat([s[s.length - 1]]); }
      ele = await elevations(s);
    }
    let i = -1; ele.forEach((e, j) => { if (Number.isFinite(e) && (i < 0 || e > ele[i])) i = j; });
    if (i < 0) return null;
    const top = { id: r.id, lat: s[i][0], lng: s[i][1], ele: ele[i] };
    tops.set(key, top);
    return top;
  }

  const lastBad = new Map(); // the order by conditions from last time, so the rows don't jump on opening
  document.addEventListener('tura:list', () => {
    const list = $('list');
    let box = $('routeList');
    if (!box) { box = el('div'); box.id = 'routeList'; list.append(box); }
    box.textContent = '';
    const head = el('div', 'listHead'); head.append(el('h3', '', 'Routes'));
    const acts = el('div', 'listActs');
    acts.append(btn('+ Draw', () => newRoute(), 'chip'), btn('Load GPX', () => file.click(), 'chip'));
    head.append(acts); box.append(head);
    if (!routes.length) { box.append(el('p', 'muted', 'No routes yet. Draw one on the map or load a GPX file.')); return; }
    const ul = el('ul', 'routeRows loading');
    const rows = {};
    const mid = map.getCenter(), far = (r) => (r.pts.length ? map.distance(mid, r.pts[0]) : Infinity);
    const sorted = [...routes].sort(T.savedOrder({ name: (r) => r.name, far, bad: (r) => lastBad.get(r.id) || 0 }));
    let group = null;
    sorted.forEach((r) => {
      const g = !routes.some((x) => x.fav) ? null : r.fav ? 'Favourites' : 'Others';
      if (g !== group) { group = g; ul.append(el('li', 'tagHead', g)); }
      let km = 0; for (let i = 1; i < r.pts.length; i++) km += dist(r.pts[i - 1], r.pts[i]) / 1000;
      const li = el('li', 'savedRow');
      const left = el('div'); left.append(el('b', '', r.name), el('small', '', `${km.toFixed(1)} km`));
      const right = el('div', 'savedNow');
      const sign = el('span', 'vSign');
      li.append(sign, left, right, T.starBtn(r, () => { saveRoutes(); T.openList(); }));
      li.onclick = () => openRoute(r);
      ul.append(li);
      rows[r.id] = { li, sign, left, right, km };
    });
    box.append(ul);
    // Conditions at each route's highest point, same as for the saved spots.
    Promise.all(routes.map((r) => topOf(r).catch(() => null))).then(async (tops) => {
      const list = tops.filter(Boolean);
      list.forEach((t) => { const row = rows[t.id]; row.left.querySelector('small').textContent = `${row.km.toFixed(1)} km · top ${Math.round(t.ele)} m`; });
      const c = await T.listConditions(list, (t, now) => T.fillNow(rows[t.id], now)); ul.classList.remove('loading');
      if (T.sortMode() === 'best') { T.reorder(ul, sorted, rows, c); [...ul.children].forEach((li, i) => { const r = sorted.find((x) => rows[x.id].li === li); if (r) lastBad.set(r.id, i); }); }
    });
  });

  // Map button
  const rb = el('button', '', 'Route'); rb.type = 'button'; rb.id = 'routeBtn'; rb.title = 'Draw a route';
  rb.onclick = (e) => { e.stopPropagation(); if (route && editing) return; newRoute(); };
  $('mapCtl').prepend(rb);

  window.TuraRoute = { inCard, room, minimise: () => { if (route && !editing) { mini = true; drawBar(); } }, show: () => { if (route) { mini = false; drawBar(); } }, reload: () => { routes = JSON.parse(localStorage.getItem(STORE) || '[]'); drawSavedLines(); }, open: openRoute, newRoute, addPoint, importGpx: () => file.click(), routes: () => routes,
    stats: () => { const s = stats(); return s && s.hasEle ? { ...s, top: samples.reduce((a, b) => (b.ele > a.ele ? b : a)) } : s; },
    state: () => ({ route, editing, steep: steepSegs }) };
})();
