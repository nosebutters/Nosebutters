/* Tura: map, search and saved spots. Everything is stored on this device. */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const STORE = 'tura.spots.v1';
  const VIEW = 'tura.view.v1';

  // ---------- map ----------
  const OSM = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
  // Keep more of the map around the screen, and leave loading until a zoom has ended, so pieces don't come and go.
  L.GridLayer.mergeOptions({ updateWhenZooming: false, updateWhenIdle: false, keepBuffer: 4 });
  let bases = {
    topo: { name: 'Topo', layer: L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
      maxZoom: 18, maxNativeZoom: 17, subdomains: 'abc', attribution: `${OSM}, <a href="https://opentopomap.org">OpenTopoMap</a>` }) },
    terrain: { name: 'Terrain', layer: L.layerGroup([
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 18, attribution: 'Map © Esri' })]) },
    satellite: { name: 'Satellite', layer: L.layerGroup([
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 18, attribution: 'Imagery © Esri' }),
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 18 })]) }
  };
  // Mapy.com outdoor map (needs a key in config.js); sharper 2x tiles on phone screens.
  const MAPY = (window.TURA_CONFIG || {}).MAPY_KEY;
  if (MAPY) {
    const size = '256@2x'; // sharp on every screen, also between two zoom levels
    bases = { mapy: { name: 'Mapy', layer: L.tileLayer(`https://api.mapy.com/v1/maptiles/outdoor/${size}/{z}/{x}/{y}?apikey=${encodeURIComponent(MAPY)}`, {
      maxZoom: 19, minZoom: 0,
      attribution: '<a href="https://api.mapy.com/copyright" target="_blank" rel="noopener">© Seznam.cz a.s. and others</a>' }) }, ...bases };
  }
  const overlays = {
    trails: { name: 'Marked hiking trails', layer: L.tileLayer('https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png', {
      maxZoom: 18, opacity: 0.85, attribution: '<a href="https://hiking.waymarkedtrails.org">Waymarked Trails</a>' }) },
    ski: { name: 'Ski pistes and touring routes', layer: L.tileLayer('https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png', {
      maxZoom: 18, attribution: '<a href="https://www.opensnowmap.org">OpenSnowMap</a>' }) },
    shade: { name: 'Hill shading', layer: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 18, maxNativeZoom: 16, opacity: 0.35, className: 'shade', attribution: 'Hillshade © Esri' }) },
    slope: { name: 'Steep slopes (30°+)', layer: TuraTerrain.slope },
    today: { name: "Today's avalanche terrain", layer: TuraTerrain.today },
    aspect: { name: 'Slope direction', layer: TuraTerrain.aspect },
    snow: { name: 'Snow cover from satellite', layer: TuraTerrain.snow },
    reports: { name: 'Danger reports from people', layer: L.layerGroup() }
  };

  const saved = JSON.parse(localStorage.getItem(VIEW) || 'null');
  const map = L.map('map', { zoomControl: false, attributionControl: true, zoomSnap: 0, scrollWheelZoom: false }) // the wheel is in smoothmap.js
    // Default view: Romanian Carpathians.
    .setView(saved ? [saved.lat, saved.lng] : [45.6, 24.9], saved ? saved.z : 7);
  map.attributionControl.setPrefix(false); // the credits line stays short: only the sources of the map
  const COLOURS = ['slope', 'aspect', 'today']; // they colour the same slopes, so one at a time
  let baseId = (saved && bases[saved.base]) ? saved.base : (bases.mapy ? 'mapy' : 'topo');
  // Switch to the Mapy map once, the first time a key is available.
  if (bases.mapy && !localStorage.getItem('tura.mapyOn')) { baseId = 'mapy'; localStorage.setItem('tura.mapyOn', '1'); }
  let onIds = (saved && Array.isArray(saved.over)) ? saved.over.filter((k) => overlays[k]) : ['trails'];
  const addReports = !localStorage.getItem('tura.reportsOn'); if (addReports) onIds.push('reports'); // new layer: on the first time
  bases[baseId].layer.addTo(map);

  // Mapy tiles may not be stored, so without a signal the Topo map (kept on the phone) stands in for it.
  let standIn = false;
  function useStandIn(on) {
    if (on === standIn || baseId !== 'mapy') return;
    standIn = on;
    map.removeLayer(bases[on ? 'mapy' : 'topo'].layer); bases[on ? 'topo' : 'mapy'].layer.addTo(map);
    applyOverlays(); syncLogo();
    if (on) toast('No signal: showing the saved Topo map');
  }
  if (bases.mapy) {
    let fails = 0;
    bases.mapy.layer.on('tileload', () => { fails = 0; });
    bases.mapy.layer.on('tileerror', () => { if (++fails >= 6) { fails = 0; useStandIn(true); } }); // a signal in name only
    const retry = () => {
      if (!standIn) return;
      const c = map.project(map.getCenter(), 12).divideBy(256).floor(), i = new Image();
      i.onload = () => useStandIn(false);
      i.src = `${L.Util.template(bases.mapy.layer._url, { z: 12, x: c.x, y: c.y })}&t=${Date.now()}`;
    };
    window.addEventListener('offline', () => useStandIn(true));
    window.addEventListener('online', retry);
    setInterval(retry, 60e3);
    setTimeout(() => { if (!navigator.onLine) useStandIn(true); }, 0);
  }

  // Mapy.com asks for its logo on the map whenever its tiles are shown.
  const mapyLogo = L.control({ position: 'bottomleft' });
  mapyLogo.onAdd = () => {
    const a = L.DomUtil.create('a', 'mapyLogo');
    a.href = 'https://mapy.com/'; a.target = '_blank'; a.rel = 'noopener';
    const img = L.DomUtil.create('img', '', a); img.src = 'https://api.mapy.com/img/api/logo.svg'; img.alt = 'Mapy.com';
    return a;
  };
  const syncLogo = () => { if (baseId === 'mapy' && !standIn) mapyLogo.addTo(map); else mapyLogo.remove(); };
  syncLogo();

  const rememberView = () => {
    const c = map.getCenter();
    localStorage.setItem(VIEW, JSON.stringify({ lat: c.lat, lng: c.lng, z: map.getZoom(), base: baseId, over: onIds }));
  };
  map.on('moveend', rememberView);
  if (addReports) { rememberView(); localStorage.setItem('tura.reportsOn', '1'); }

  function applyOverlays() {
    Object.entries(overlays).forEach(([k, o]) => {
      const want = onIds.includes(k);
      if (want && !map.hasLayer(o.layer)) o.layer.addTo(map);
      if (!want && map.hasLayer(o.layer)) map.removeLayer(o.layer);
    });
    // keep overlays above the base map
    // order: shading and slope colours underneath, pistes and marked trails on top so they stay readable
    ['shade', 'snow', 'slope', 'aspect', 'today', 'ski', 'trails'].forEach((k) => { const o = overlays[k]; if (o && map.hasLayer(o.layer) && o.layer.bringToFront) o.layer.bringToFront(); });
    document.dispatchEvent(new CustomEvent('tura:overlays'));
  }
  applyOverlays();

  // Layers panel
  const panel = document.createElement('div');
  panel.id = 'layerPanel'; panel.hidden = true;
  // Little pictures of each map: the same piece of the Făgăraș (Bâlea), asked for once the panel is opened.
  const sample = (b) => { const l = b.layer instanceof L.TileLayer ? b.layer : b.layer.getLayers()[0]; return L.Util.template(l._url, { s: 'a', z: 12, x: 2328, y: 1463 }); };
  const GROUPS = [['Trails', ['trails', 'ski']], ['Avalanche', ['slope', 'today', 'aspect', 'reports'], 'Slope colours show one at a time.'], ['Snow and terrain', ['snow', 'shade']]];
  const slots = {}; ['offline', 'settings'].forEach((k) => { const d = document.createElement('div'), h = document.createElement('span'); d.className = 'ovGroup'; h.className = 'lbl'; h.textContent = k === 'offline' ? 'Offline' : 'Settings'; d.append(h); slots[k] = d; });
  let seen = false;
  function drawPanel() {
    panel.textContent = '';
    const px = document.createElement('button'); px.type = 'button'; px.className = 'panelX'; px.textContent = '×'; px.title = 'Close'; px.setAttribute('aria-label', 'Close layers');
    px.onclick = () => { panel.hidden = true; };
    const top = document.createElement('div'); top.className = 'lpHead'; panel.append(top);
    const h1 = document.createElement('span'); h1.className = 'lbl'; h1.textContent = 'Map';
    const row = document.createElement('div'); row.className = 'baseRow';
    Object.entries(bases).forEach(([k, b]) => {
      const btn = document.createElement('button'); btn.type = 'button';
      btn.className = 'baseBtn ' + k + (k === baseId ? ' on' : '');
      const sw = document.createElement('i'); const t = document.createElement('span'); t.textContent = b.name;
      if (seen) sw.style.backgroundImage = `url("${sample(b)}")`; if (k === 'mapy') { btn.title = '© Seznam.cz a.s. and others'; if (seen) { const im = document.createElement('img'); im.src = 'https://api.mapy.com/img/api/logo.svg'; im.alt = ''; sw.append(im); } }
      btn.append(sw, t);
      btn.onclick = () => {
        map.removeLayer(bases[standIn ? 'topo' : baseId].layer); standIn = false; baseId = k; bases[k].layer.addTo(map);
        applyOverlays(); syncLogo(); rememberView(); drawPanel();
      };
      row.append(btn);
    });
    top.append(h1, px); panel.append(row);
    GROUPS.forEach(([title, keys, hint]) => {
      const box = document.createElement('div'); box.className = 'ovGroup'; const h = document.createElement('span'); h.className = 'lbl'; h.textContent = title; box.append(h);
      keys.forEach((k) => {
        const o = overlays[k], lab = document.createElement('label'); lab.className = 'ovRow';
        const cb = document.createElement('input'); cb.type = 'checkbox'; cb.className = 'switch'; cb.checked = onIds.includes(k);
        cb.onchange = () => {
          onIds = onIds.filter((x) => x !== k && !(cb.checked && COLOURS.includes(k) && COLOURS.includes(x)));
          if (cb.checked) onIds.push(k);
          applyOverlays(); rememberView(); drawPanel();
          if (COLOURS.includes(k) && cb.checked && Tura.zoom() < 12) { if (Tura.is3d()) Tura.goTo(Tura.center(), 12.2); else map.setZoom(12); toast('Zoomed in to show slopes'); }
        };
        const sw = document.createElement('i'); sw.className = `ovDot d-${k}`; const t = document.createElement('span'); t.textContent = o.name;
        lab.append(sw, t, cb); box.append(lab);
      });
      if (hint) { const p = document.createElement('small'); p.textContent = hint; box.append(p); }
      panel.append(box);
    });
    panel.append(slots.offline, slots.settings);
  }
  drawPanel();
  document.body.append(panel);
  $('layerBtn').textContent = 'Layers';
  $('layerBtn').onclick = (e) => { e.stopPropagation(); if (!seen) { seen = true; drawPanel(); } panel.hidden = !panel.hidden; if (!panel.hidden) panel.scrollTop = 0; };
  map.on('click movestart', () => { panel.hidden = true; });
  // Click anywhere outside the panel, or press Esc, to close it.
  document.addEventListener('pointerdown', (e) => { if (!panel.hidden && !panel.contains(e.target) && !$('layerBtn').contains(e.target)) panel.hidden = true; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') panel.hidden = true; });

  // Hide the map buttons while a panel covers the bottom of the screen.
  const syncCtl = () => { $('mapCtl').hidden = !matchMedia('(min-width: 1024px)').matches && !($('sheet').hidden && $('list').hidden); if (!$('mapCtl').hidden) return; panel.hidden = true; };

  const pinIcon = (cls) => L.divIcon({ className: '', html: `<div class="pin ${cls}"></div>`, iconSize: [24, 24], iconAnchor: [12, 12] });

  // ---------- saved spots ----------
  let spots = JSON.parse(localStorage.getItem(STORE) || '[]');
  const markers = new Map();
  const persist = () => { localStorage.setItem(STORE, JSON.stringify(spots)); document.dispatchEvent(new CustomEvent('tura:spots')); };

  function drawSaved() {
    markers.forEach((m) => map.removeLayer(m));
    markers.clear();
    spots.forEach((s) => {
      const m = L.marker([s.lat, s.lng], { icon: pinIcon('saved'), title: s.name }).addTo(map);
      m.on('click', () => openSpot(s));
      markers.set(s.id, m);
    });
  }

  // ---------- spot sheet ----------
  let mode = localStorage.getItem('tura.mode') === 'hike' ? 'hike' : 'ski';
  let meMarker = null;  // your position, once "Me" has found it
  let current = null;   // spot being shown
  let tempMarker = null;

  function fmtPos(lat, lng) { return `${lat.toFixed(4)}, ${lng.toFixed(4)}`; }

  async function fetchAltitude(lat, lng) {
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lng}`, { signal: AbortSignal.timeout(15e3) });
      const j = await r.json();
      return Array.isArray(j.elevation) ? Math.round(j.elevation[0]) : null;
    } catch { return null; }
  }

  let openedAt = 0, backTo = 'map';
  function openSpot(spot) {
    openedAt = Date.now();
    // Remember where the card was opened from, for the back arrow.
    const rs = window.TuraRoute && window.TuraRoute.state();
    if (!$('list').hidden) backTo = 'list';
    else if ($('cmpScreen') && !$('cmpScreen').hidden) backTo = 'compare';
    else if (rs && rs.route && !current) backTo = 'route';
    else if ($('sheet').hidden) backTo = matchMedia('(min-width: 1024px)').matches ? 'list' : 'map';
    if (document.body.classList.contains('folded')) $('panelToggle').click();
    closeList();
    current = spot;
    const isSaved = spots.some((s) => s.id === spot.id);
    if (tempMarker) { map.removeLayer(tempMarker); tempMarker = null; }
    if (!isSaved) tempMarker = L.marker([spot.lat, spot.lng], { icon: pinIcon('temp') }).addTo(map);

    $('spotName').value = spot.name || '';
    $('spotNotes').value = spot.notes || '';
    $('spotTag').value = spot.tag || '';
    $('tagList').textContent = ''; [...new Set(spots.map((x) => x.tag).filter(Boolean))].sort().forEach((t) => { const o = el('option'); o.value = t; $('tagList').append(o); });
    $('spotPos').textContent = fmtPos(spot.lat, spot.lng);
    // Show the card first, so a failure in any loader can never keep it hidden.
    $('sheet').hidden = false;
    if ($('sheet').resetSize) $('sheet').resetSize();
    try { setSaveBtn(isSaved); } catch (e) { console.error(e); }
    try { syncCtl(); } catch (e) { console.error(e); }
    try { Promise.resolve(loadConditions(spot)).catch((e) => console.error(e)); } catch (e) { console.error(e); }

    if (spot.alt == null) {
      fetchAltitude(spot.lat, spot.lng).then((alt) => {
        if (current !== spot) return;
        spot.alt = alt;
        headerLine(spot);
        if (isSaved) persist();
      });
    }
  }

  // ---------- weather + avalanche ----------
  const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short' });
  const WHEN = new Intl.DateTimeFormat('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  const r0 = (n) => Math.round(n);

  const DANGER_TEXT = ['#0f2a44', '#1a2a00', '#1a1a00', '#1A1200', '#ffffff', '#ffffff'];
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const ico = (html, cls) => { const e = el('span', cls); e.innerHTML = html; return e; }; // html comes only from icons.js
  const sq = (lvl) => { const e = el('span', 'sq l' + lvl, lvl || '–'); e.style.background = Icons.DANGER[lvl] || ''; e.style.color = DANGER_TEXT[lvl]; return e; };
  const LEVEL_NAME = ['', 'Low', 'Moderate', 'Considerable', 'High', 'Very high'];
  const STAB = { good: 'Good', fair: 'Fair', poor: 'Weak', very_poor: 'Very weak' };
  const SLIDE = { slab: 'Slab', loose: 'Loose snow', glide: 'Gliding' };
  const FREQ = { none: 'Rare', few: 'Isolated', some: 'Some slopes', many: 'Many slopes' };
  const SIZE = { 1: 'Small', 2: 'Medium', 3: 'Large', 4: 'Very large', 5: 'Extreme', small: 'Small', medium: 'Medium', large: 'Large', very_large: 'Very large', extreme: 'Extreme' };

  // Per-spot facts that the header line and summary are built from.
  let facts = {};
  function headerLine(spot) {
    const isSaved = spots.some((s) => s.id === spot.id);
    const bits = [facts.massif, spot.alt != null ? `${spot.alt} m` : null, isSaved ? 'Saved' : null].filter(Boolean);
    $('spotSub').textContent = bits.join(' · ') || '…';
  }
  function resetConditions() {
    facts = {};
    ['wxHours', 'wxGrid', 'wxDays', 'avyChips', 'avyMeta', 'avyText', 'avyWhere', 'avyTrend', 'avyHead'].forEach((id) => ($(id).textContent = ''));
    $('avySq').textContent = '–'; $('avySq').style.background = ''; $('avySq').style.color = '';
    $('avySq').classList.remove('pyr'); $('avyMeta').hidden = true;
    $('avyName').textContent = 'Loading…';
    $('avyLink').hidden = true;
    $('wxGrid').innerHTML = '<p class="muted">Loading weather…</p>';
  }

  function stat(icon, value, unit, label) {
    const d = el('div', 'stat');
    const v = el('b'); v.append(value);
    if (unit) v.append(el('small', null, ' ' + unit));
    const t = el('div'); t.append(v, el('span', null, label));
    d.append(ico(icon, 'si'), t);
    return d;
  }

  // Forecast snow at a glance: new snow over the next 24 h, 3 days and 6 days.
  function snowGlance(n, cls) {
    const d = el('div', 'snowFc ' + (cls || ''));
    d.title = 'Snow forecast: next 24 hours, 3 days and 6 days';
    d.append(ico(Icons.line.snow(), 'sfi'));
    if (n.d6 < 0.5) d.classList.add('none'); // 0, 0, 0 with a pale snowflake
    [['24 h', n.h24], ['3 days', n.d3], ['6 days', n.d6]].forEach(([k, v]) => {
      const c = el('span', 'sfc' + (v >= 0.5 ? ' some' : ''));
      const val = el('b'); val.append(String(Math.round(v)), el('i', null, ' cm'));
      c.append(val, el('small', null, k));
      d.append(c);
    });
    return d;
  }

  let lastW = null;
  function renderWeather(w, spot) {
    lastW = w; const hike = mode === 'hike';

    const strip = $('wxHours');
    strip.textContent = '';
    const oldSf = $('wxSnowFc'); if (oldSf) oldSf.remove();
    if (w.snowNext) { const sf = snowGlance(w.snowNext, 'card'); sf.id = 'wxSnowFc'; strip.parentNode.insertBefore(sf, strip); }
    Conditions.ahead(w).forEach((h, k) => {
      const box = el('div', 'hr');
      box.append(el('span', 't', k === 0 ? 'Now' : h.time.slice(11, 13)), ico(Icons.weather(h.code, h.isDay), 'i'), el('b', null, `${r0(h.temp)}°`));
      const f = Conditions.fall(h.code, h.snow, h.rain); if (f) box.append(el('span', f.snow ? 'p sn' : 'p', f.text));
      strip.append(box);
    });

    const L = Icons.line;
    const vis = w.visibility == null ? ['–', ''] : w.visibility >= 10000 ? ['10+', 'km'] : w.visibility >= 1000 ? [(w.visibility / 1000).toFixed(w.visibility < 3000 ? 1 : 0), 'km'] : [String(Math.round(w.visibility / 50) * 50), 'm'];
    const dl = w.sun ? Math.round(w.sun.daylight / 60) : null;
    const grid = $('wxGrid');
    grid.textContent = '';
    grid.append(
      stat(L.temp(w.temp), `${r0(w.temp)}°`, '', 'Temperature'),
      stat(L.wind(), String(r0(w.wind)), `km/h ${w.windDir}`, w.gust >= 40 ? `Wind, gusts ${r0(w.gust)}` : 'Wind here'),
      hike ? stat(L.temp(w.feels), w.feels != null ? `${r0(w.feels)}°` : '–', '', 'Feels like') : w.ridge != null ? stat(L.windUp(), String(r0(w.ridge)), 'km/h', 'Wind on ridges') : stat(L.windUp(), w.wind3000 != null ? String(r0(w.wind3000)) : '–', 'km/h', 'Wind at ~3000 m'),
      stat(L.depth(), w.snowDepth != null ? String(r0(w.snowDepth * 100)) : '–', 'cm', 'Snow depth'),
      hike ? stat(L.drop(), w.rainChance != null ? String(r0(w.rainChance)) : '–', '%', 'Rain or snow chance today') : stat(L.snow(), String(r0(w.snow24)), 'cm', 'New snow 24 h'),
      stat(L.freezing(), w.frz != null ? String(Math.round(w.frz / 50) * 50) : '–', 'm', 'Freezing level'),
      hike ? stat(L.sun(), w.uv != null ? String(r0(w.uv)) : '–', '', w.uv >= 6 ? 'UV index, high' : 'UV index') : stat(L.snowLine(), w.snowLine != null ? String(w.snowLine) : '–', 'm', 'Snow line ≈'),
      stat(L.cloud(), w.cloudBase != null ? String(w.cloudBase) : '–', 'm', 'Clouds from ≈'),
      stat(L.vis(), vis[0], vis[1], 'Visibility'),
      stat(L.sun(), dl != null ? `${Math.floor(dl / 60)}h ${dl % 60}m` : '–', '', w.sun ? `Daylight ${w.sun.rise.slice(11, 16)}–${w.sun.set.slice(11, 16)}` : 'Daylight')
    );

    const ol = $('wxDays');
    ol.textContent = '';
    w.days.forEach((d, i) => {
      const li = el('li');
      li.append(
        el('span', 'd', i === 0 ? 'Today' : DAY.format(new Date(d.date + 'T12:00'))),
        ico(Icons.weather(d.code, 1), 'i'),
        el('span', 'w', d.word + (d.gust >= 50 ? `, gusts ${r0(d.gust)}` : '')),
        el('span', 't', `${r0(d.max)}° / ${r0(d.min)}°`),
        el('span', 's', d.snow >= 0.5 ? `${r0(d.snow)} cm` : '')
      );
      ol.append(li);
    });
  }

  function renderAvalanche(a, spot) {
    if (a.kind !== 'rating') {
      $('avyName').textContent = a.region || 'No bulletin here';
      $('avyText').textContent = a.note;
      $('avyLinkText').textContent = 'Avalanche map';
      if (a.url) { $('avyLink').href = a.url; $('avyLink').hidden = false; }
      return;
    }
    facts.level = a.level; facts.massif = a.region;
    headerLine(spot);

    const col = Icons.DANGER[a.level] || '#d5dee7';
    const s = $('avySq');
    s.textContent = a.level || '–';
    s.style.background = a.level === 5 ? 'repeating-linear-gradient(45deg,#000 0 6px,#ff0000 6px 12px)' : col;
    s.style.color = DANGER_TEXT[a.level];
    $('avyName').textContent = `${a.levelName}`;

    // Danger by height, like the bulletin: a mountain split at the height,
    // each half in its danger colour, with an aligned row for each half.
    const split = a.splitAt && a.above !== a.below;
    const sqEl = $('avySq');
    sqEl.classList.toggle('pyr', !!split);
    if (split) { sqEl.innerHTML = Icons.dangerMountain(a.above, a.below); sqEl.style.background = ''; }
    $('avyWhere').textContent = a.region;
    const meta = $('avyMeta');
    meta.hidden = !split;
    if (split) {
      [[a.above, `Above ${a.splitAt} m`], [a.below, `Below ${a.splitAt} m`]].forEach(([l, w]) => {
        const r = el('div', 'htier');
        r.append(sq(l), el('span', '', w), el('b', '', LEVEL_NAME[l] || 'No rating'));
        meta.append(r);
      });
    }

    // One row per avalanche problem: direction wheel, name, height and aspects, level, then type / snowpack / how often / size.
    // Wide panels show it all on one line, phones put the facts underneath (style.css).
    a.problems.forEach((p) => {
      const c = el('div', 'prob');
      const rose = el('span', 'pr'); rose.innerHTML = Icons.aspects(p.aspects, Icons.DANGER[p.level] || Icons.DANGER[0], Icons.problem(p.type));
      const where = el('div', 'pw');
      const asp = p.aspects.length && p.aspects.length < 8 ? p.aspects.join(' ') : 'All aspects';
      where.append(el('b', '', p.name), el('span', '', p.where), el('small', '', asp));
      const facts3 = el('div', 'pf');
      [['slide', 'Type', SLIDE, p.slide], ['pack', 'Snowpack', STAB, p.stability], ['often', 'How often', FREQ, p.frequency], ['size', 'Size', SIZE, p.size]]
        .forEach(([icn, lab, names, key]) => {
          const val = names[key];
          if (!val) return;
          const f = el('div');
          f.append(ico(Icons.avy[icn](key), 'fi'), el('span', '', lab), el('b', '', val));
          facts3.append(f);
        });
      c.append(rose, where);
      if (facts3.children.length) c.append(facts3);
      c.append(sq(p.level));
      $('avyChips').append(c);
    });

    if (a.tendency) $('avyTrend').textContent = `${a.tendency[0].toUpperCase() + a.tendency.slice(1)} tomorrow`;

    const bits = [a.region];
    $('avyHead').textContent = a.highlight || '';
    if (a.issued) bits.push(`published ${WHEN.format(new Date(a.issued))}`);
    if (a.until) bits.push(`valid until ${WHEN.format(a.until)}`);
    $('avyText').textContent = bits.join(' · ');
    $('avyLinkText').textContent = a.source || 'Full bulletin';
    $('avyLink').href = a.url; $('avyLink').hidden = false;
  }

  const fmtDrive = (m) => (m >= 60 ? `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')} min` : `${Math.round(m)} min`);
  const gmaps = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;

  // Run a request only once its section is close to the screen (saves data and battery).
  let seenIO = null;
  function whenSeen(node, spot, fn) {
    return new Promise((res, rej) => {
      if (seenIO) seenIO.disconnect();
      if (!('IntersectionObserver' in window)) return fn().then(res, rej);
      seenIO = new IntersectionObserver((es) => {
        if (!es.some((e) => e.isIntersecting)) return;
        seenIO.disconnect(); seenIO = null;
        if (current === spot) fn().then(res, rej);
      }, { root: null, rootMargin: '300px' });
      seenIO.observe(node);
    });
  }

  function loadAccess(spot) {
    const L = Icons.line;
    $('icCar').innerHTML = L.car();
    $('icPark').innerHTML = L.parking();
    $('icHut').innerHTML = L.hut();
    $('icRescue').innerHTML = L.phone();
    $('icSos').innerHTML = L.phone();
    $('icRoads').innerHTML = L.road(); $('icTraffic').innerHTML = L.car(); $('icInfo').innerHTML = L.road();
    $('roadsLink').href = `https://www.waze.com/live-map/directions?to=ll.${spot.lat.toFixed(5)}%2C${spot.lng.toFixed(5)}`;
    $('trafficLink').href = `https://www.google.com/maps/@${spot.lat.toFixed(5)},${spot.lng.toFixed(5)},12z/data=!5m1!1e1`;
    $('parkRow').hidden = true; $('hutRow').hidden = true;
    $('driveText').textContent = 'Drive there';
    $('driveLink').href = gmaps(spot.lat, spot.lng);
    const ro = Access.inRomania(spot.lat, spot.lng);
    $('infoLink').hidden = !ro;
    $('rescueRow').hidden = !ro;

    const box = $('closures');
    box.textContent = '';
    const shut = Access.closures(spot.lat, spot.lng);
    $('roadText').textContent = shut.length ? `${shut[0].road}: likely closed now` : 'No known seasonal closures · check before you go';
    $('roadText').className = shut.length ? 'bad' : '';
    shut.forEach((c) => {
      const d = el('div', 'closure');
      const t = el('div'); t.append(el('b', null, `${c.road}: likely closed`), c.note);
      d.append(ico(L.road(), 'ico'), t);
      box.append(d);
    });

    let target = [spot.lat, spot.lng], targetName = spot.name || 'this spot';
    const timeTo = async (ask) => {
      if (!ask && !(await Access.locationAllowed())) {
        $('driveText').textContent = 'Drive there · tap “Me” for the time';
        return;
      }
      try {
        const me = await Access.myPosition();
        const r = await Access.drive(me, target);
        if (current === spot) $('driveText').textContent = `${fmtDrive(r.minutes)} to ${targetName} · ${Math.round(r.km)} km`;
      } catch { /* keep the plain link */ }
    };
    spot._timeTo = timeTo;

    whenSeen($('access'), spot, () => Access.nearby(spot.lat, spot.lng)).then((n) => {
      if (current !== spot) return;
      if (n.parking && n.parking.d > 0.05) {
        target = [n.parking.lat, n.parking.lng];
        targetName = n.parking.name || 'parking';
        $('driveLink').href = gmaps(n.parking.lat, n.parking.lng);
        $('parkText').textContent = `${n.parking.name || 'Parking'} · ${n.parking.d.toFixed(1)} km`;
        $('parkRow').href = gmaps(n.parking.lat, n.parking.lng);
        $('parkRow').hidden = false;
      }
      const hut = n.hut || n.rescue;
      if (hut) {
        const label = n.hut ? (hut.name || 'Mountain hut') : (hut.name || 'Salvamont post');
        $('hutText').textContent = label;
        $('hutSub').textContent = [n.hut ? 'Nearest hut' : 'Salvamont post', hut.ele ? `${Math.round(hut.ele)} m` : null, `${hut.d.toFixed(1)} km`].filter(Boolean).join(' · ');
        $('hutRow').hidden = false;
        $('hutRow').onclick = (e) => {
          e.preventDefault();
          map.setView([hut.lat, hut.lng], Math.max(map.getZoom(), 14));
          openSpot({ id: crypto.randomUUID(), lat: hut.lat, lng: hut.lng, name: label, notes: '', alt: hut.ele ? Math.round(hut.ele) : null });
        };
      }
      timeTo(false);
    }).catch(() => { if (current === spot) timeTo(false); });
  }

  // Last conditions seen for each place, so a card opens at once and then refreshes.
  const LAST = 'tura.last.v1';
  const lastKey = (s) => `${s.lat.toFixed(3)},${s.lng.toFixed(3)}`;
  const lastAll = () => { try { return JSON.parse(localStorage.getItem(LAST) || '{}'); } catch { return {}; } };
  // The last answers for a place, as long as they are of any use: { w, a, at }.
  const lastFor = (s, all = lastAll()) => { const k = all[lastKey(s)]; return k && Date.now() - k.at < 3 * 864e5 ? k : {}; };
  function remember(spot, part, data) {
    const all = lastAll(), k = lastKey(spot);
    all[k] = { at: Date.now(), ...(all[k] || {}), [part]: data, ...(part === 'w' ? { at: data.at } : {}) };
    const keys = Object.keys(all).sort((a, b) => all[b].at - all[a].at);
    keys.slice(60).forEach((x) => delete all[x]);
    try { localStorage.setItem(LAST, JSON.stringify(all)); } catch { /* full */ }
  }
  const ago = (t) => { const m = Math.round((Date.now() - t) / 60e3); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
  let updatedAt = 0, updatedTimer;
  function setUpdated(t, stale) {
    updatedAt = t;
    let n = $('wxUpdated');
    if (!n) { n = el('span', 'updated'); n.id = 'wxUpdated'; $('wxBlock').querySelector('.secHead').insertBefore(n, $('wxBlock').querySelector('.more')); }
    n.textContent = t ? `${stale ? 'Saved copy · ' : 'Updated '}${ago(t)}` : '';
    n.classList.toggle('stale', !!stale);
    clearInterval(updatedTimer);
    if (t && !stale) updatedTimer = setInterval(() => { n.textContent = `Updated ${ago(updatedAt)}`; }, 60e3);
  }
  const clearAvy = () => {
    ['avyChips', 'avyMeta', 'avyText', 'avyWhere', 'avyTrend', 'avyHead'].forEach((id) => ($(id).textContent = ''));
    $('avyLink').hidden = true; $('avyMeta').hidden = true; $('avySq').classList.remove('pyr');
  };

  let cardFailed = false; // the open card is still missing something: asked again when the signal is back
  function loadConditions(spot) {
    resetConditions();
    headerLine(spot);
    loadAccess(spot);
    setUpdated(0);
    document.dispatchEvent(new CustomEvent('tura:spot', { detail: spot }));
    const old = lastAll()[lastKey(spot)];
    let gotW = false, gotA = false;
    cardFailed = false;
    if (old && Date.now() - old.at < 3 * 86400e3) {
      try {
        if (old.w) { renderWeather(old.w, spot); setUpdated(old.at, true); window.Tura.lastW = { spot, w: old.w }; document.dispatchEvent(new CustomEvent('tura:weather', { detail: { spot, w: old.w } })); }
        if (old.a) { if (old.a.until) old.a.until = new Date(old.a.until); renderAvalanche(old.a, spot); window.Tura.lastA = { spot, a: old.a }; document.dispatchEvent(new CustomEvent('tura:avalanche', { detail: { spot, a: old.a } })); }
      } catch (e) { console.error(e); }
    }
    Conditions.weather(spot.lat, spot.lng).then((w) => {
      remember(spot, 'w', w);
      if (current !== spot) return;
      gotW = true; renderWeather(w, spot); setUpdated(w.at, Date.now() - w.at > 90 * 60e3);
      window.Tura.lastW = { spot, w }; document.dispatchEvent(new CustomEvent('tura:weather', { detail: { spot, w } }));
    }).catch(() => {
      if (current !== spot || gotW) return;
      cardFailed = true;
      if (!(old && old.w)) $('wxGrid').innerHTML = '<p class="muted">Weather needs an internet connection</p>';
    });
    Conditions.avalanche(spot.lat, spot.lng).then((a) => {
      remember(spot, 'a', a);
      if (current !== spot) return;
      gotA = true; clearAvy(); renderAvalanche(a, spot);
      window.Tura.lastA = { spot, a }; document.dispatchEvent(new CustomEvent('tura:avalanche', { detail: { spot, a } }));
    }).catch(() => {
      if (current !== spot || gotA) return;
      cardFailed = true;
      if (old && old.a) return;
      $('avyName').textContent = '';
      $('avyText').textContent = 'Avalanche report needs an internet connection.';
    });
  }

  const openDetail = () => { if (current) WxDetail.open(current); };
  $('wxBlock').addEventListener('click', openDetail);
  $('wxBlock').addEventListener('keydown', (e) => { if (e.key === 'Enter') openDetail(); });

  function setSaveBtn(on) {
    if (current) headerLine(current);
    $('saveSpot').classList.toggle('on', on);
    $('saveSpot').setAttribute('aria-label', on ? 'Remove from saved' : 'Save');
    $('saveSpot').title = on ? 'Saved (tap to remove)' : 'Save';
  }

  function closeSheet() {
    $('sheet').hidden = true;
    if ($('sheet').resetSize) $('sheet').resetSize();
    syncCtl();
    if (tempMarker) { map.removeLayer(tempMarker); tempMarker = null; }
    current = null;
  }

  // Edits to name/notes on a saved spot are kept as you type.
  const liveEdit = () => {
    if (!current) return;
    current.name = $('spotName').value.trim();
    current.notes = $('spotNotes').value;
    if (spots.some((s) => s.id === current.id)) { persist(); drawSaved(); }
  };
  $('spotName').oninput = liveEdit;
  $('spotNotes').oninput = liveEdit;
  $('spotTag').oninput = () => { if (!current) return; current.tag = $('spotTag').value.trim(); if (spots.some((x) => x.id === current.id)) persist(); };

  $('saveSpot').onclick = () => {
    if (!current) return;
    if (spots.some((s) => s.id === current.id)) {
      spots = spots.filter((s) => s.id !== current.id);
      persist(); drawSaved();
      const s = current;
      current = null; openSpot(s);
      return toast('Removed from saved', { label: 'Undo', run: () => {
        if (!spots.some((x) => x.id === s.id)) spots.push(s);
        persist(); drawSaved();
        if (current === s || !current) { current = null; openSpot(s); }
      } });
    }
    current.name = $('spotName').value.trim() || 'Unnamed spot';
    current.notes = $('spotNotes').value;
    spots.push(current);
    persist(); drawSaved();
    const s = current;
    current = null; openSpot(s);
    toast('Saved');
  };


  // Press and hold (or right-click) on the map to drop a pin.
  map.on('contextmenu', (e) => {
    if (window.Tura && (Tura.busy || Tura.noPin)) return;
    openSpot({ id: crypto.randomUUID(), lat: e.latlng.lat, lng: e.latlng.lng, name: '', notes: '', alt: null });
  });
  // Tapping the map closes whatever panel is open.
  // A tap that ends right after a card opened (long press, or picking a search result
  // as the keyboard closes) must not close it again.
  map.on('click', () => {
    hideResults();
    if (window.Tura && Tura.busy) return;
    if (Date.now() - openedAt < 800) return;
    closeSheet(); showMapTab();
    if (desk.matches) deskFill();
  });

  // ---------- saved list ----------
  // Weather (in one call), avalanche level and coming snow for a list of places. The last known answers come first, so
  // the rows fill at once, also without a signal; new ones replace them as they arrive, none waits for another.
  // `each(place, { w, avy, wait })` is called every time there is something new; wait = the avalanche report is still coming.
  async function listConditions(list, each = () => {}) {
    const out = {}; if (!list.length) return out;
    const all = lastAll(), run = listRun; let failed = false;
    const note = (waiting) => { if (run === listRun) listNote(list, out, waiting, failed); }; // not from a list that was drawn again meanwhile
    list.forEach((s) => {
      const k = lastFor(s, all); out[s.id] = { w: k.w, avy: k.a, wait: !k.a };
      if (k.w || k.a) each(s, out[s.id]);
    });
    note(true); listBusy++;
    const slow = setTimeout(() => note(true), 4000);
    await Promise.all([
      Conditions.weatherFor(list).then((ws) => ws.forEach((w, i) => { const s = list[i]; remember(s, 'w', w); out[s.id].w = w; each(s, out[s.id]); }))
        .catch(() => { failed = true; }),
      ...list.map((s) => Conditions.avalanche(s.lat, s.lng).then((a) => { remember(s, 'a', a); out[s.id].avy = a; }).catch(() => { failed = true; })
        .then(() => { out[s.id].wait = false; each(s, out[s.id]); }))
    ]);
    clearTimeout(slow); listBusy--; note(false);
    return out;
  }

  // One line above the Saved list while the rows are older than they look, or empty. The places and the routes share it.
  let listAt = 0, listRun = 0, listBusy = 0, listFailed = false;
  function listNote(list, out, waiting, failed) {
    const at = Math.min(...list.map((s) => (out[s.id].w ? +new Date(out[s.id].w.at) : 0))), old = at && Date.now() - at > 90 * 60e3;
    const slow = waiting && Date.now() - listAt > 3500;
    if (waiting) { if ($('listNote') && $('listNote').dataset.bad) return; } else if (failed || old) listFailed = true;
    if ($('listNote')) { if ($('listNote').dataset.bad && !failed && !old) return; $('listNote').remove(); }
    if (!(failed || old || slow)) return;
    const n = el('div', 'listNote'); n.id = 'listNote';
    const t = el('p'); t.append(el('span', null, waiting ? 'Getting the new forecast…' : at ? "Couldn't get everything new" : "The forecast didn't load"));
    if (old) t.append(el('span', null, ' · '), el('span', null, 'last one'), ' ', el('span', null, ago(at)));
    n.append(t);
    if (!waiting) { n.dataset.bad = '1'; const b = el('button', 'chip', 'Try again'); b.type = 'button'; b.onclick = reloadList; n.append(b); }
    $('savedList').before(n);
  }
  const reloadList = () => { const top = $('list').scrollTop; openList(); $('list').scrollTop = top; };
  // Signal back, or the app opened again: ask once more for what was missing or has become old.
  const wakeUp = () => {
    if (document.hidden) return;
    if (current && !$('sheet').hidden) { if (cardFailed) loadConditions(current); }
    else if (!$('list').hidden && !document.body.classList.contains('folded') && (listFailed || (listBusy && Date.now() - listAt > 5e3) || Date.now() - listAt > 30 * 60e3)) reloadList();
  };
  window.addEventListener('online', wakeUp);
  document.addEventListener('visibilitychange', wakeUp);

  // Verdict sign, weather, temperature, avalanche danger and coming snow for one row of the Saved lists.
  function fillNow(row, { w, avy, wait }) {
    row.right.textContent = '';
    if (w) {
      row.right.append(ico(Icons.weather(w.code, w.isDay), 'wi'), el('span', 'tmp', `${Math.round(w.temp)}°`));
      if (!wait) TuraCard.sign(row.sign, TuraCard.verdict(w, avy || { kind: 'error' }, mode)); // no sign before the avalanche report had its say
    }
    if (avy && avy.level) row.right.append(sq(avy.level));
    const snow = row.left.querySelector('.snowFc'); if (snow) snow.remove();
    if (w && w.snowNext) row.left.append(snowGlance(w.snowNext, 'inList')); // also when it is 0, so every row reads the same
  }

  // ---------- order of the Saved lists ----------
  const sortMode = () => localStorage.getItem('tura.sort') || 'name';
  // How bad today looks: the verdict first, then the avalanche level and the wind. Unknown goes last.
  function badness(c) {
    if (!c || !c.w) return 1e4;
    const v = TuraCard.verdict(c.w, c.avy || { kind: 'error' }, mode); if (!v) return 1e4;
    const gust = Math.max(0, ...Conditions.ahead(c.w).slice(0, 12).map((h) => h.gust || 0));
    return { good: 0, careful: 1000, avoid: 2000 }[v.kind] + (v.kind === 'good' ? 0 : v.reasons.length * 100) + ((c.avy && c.avy.level) || 0) * 60 + gust;
  }
  function savedOrder({ name, far, bad, tag }) {
    const by = sortMode(), t = (x) => (tag && tag(x)) || '\uffff';
    return (a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0)
      || (by === 'best' ? bad(a) - bad(b) : (a.fav ? 0 : t(a).localeCompare(t(b))) || (by === 'near' ? far(a) - far(b) : 0))
      || name(a).localeCompare(name(b));
  }
  // Once today's answers are in: put the rows in their new order, each inside its own group.
  function reorder(ul, list, rows, c) {
    [true, false].forEach((fav) => {
      const mine = list.filter((x) => !!x.fav === fav && rows[x.id]); if (!mine.length) return;
      const spot = document.createComment(''); rows[mine[0].id].li.before(spot);
      mine.map((x) => [badness(c[x.id]), x]).sort((a, b) => a[0] - b[0]).forEach(([, x]) => spot.before(rows[x.id].li));
      spot.remove();
    });
  }
  function starBtn(item, done) {
    const b = el('button', 'favBtn' + (item.fav ? ' on' : '')); b.type = 'button';
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.4l2.7 5.5 6 .9-4.35 4.2 1 6L12 17.2 6.65 20l1-6L3.3 9.8l6-.9z"/></svg>';
    b.title = item.fav ? 'Remove from favourites' : 'Add to favourites'; b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', !!item.fav);
    b.onclick = (e) => {
      e.stopPropagation();
      const top = $('list').scrollTop;
      if (item.fav) delete item.fav; else item.fav = true;
      done(); $('list').scrollTop = top;
    };
    return b;
  }

  function openList() {
    closeSheet();
    const ul = $('savedList');
    ul.textContent = '';
    // Sort by name, by distance from the middle of the map (or from you, once "Me" has found you), or by
    // today's conditions. Favourites always come first; the rest is grouped by folder.
    const sortBy = sortMode();
    const from = meMarker ? meMarker.getLatLng() : map.getCenter();
    const far = (s) => map.distance(from, [s.lat, s.lng]);
    const old = lastAll(), known = (s) => { const o = old[lastKey(s)] || {}; return badness({ w: o.w, avy: o.a }); };
    const sorted = [...spots].sort(savedOrder({ name: (s) => s.name, far, bad: known, tag: (s) => s.tag }));
    let bar = $('sortBar');
    if (!bar) { bar = el('div', 'sortBar'); bar.id = 'sortBar'; ul.parentNode.insertBefore(bar, ul); }
    bar.textContent = ''; bar.hidden = spots.length + window.TuraRoute.routes().length < 2;
    [['name', 'A–Z'], ['best', 'Best conditions'], ['near', meMarker ? 'Nearest to me' : 'Nearest']].forEach(([k, label]) => {
      const b = el('button', 'seg' + (k === sortBy ? ' on' : ''), label); b.type = 'button';
      b.onclick = () => { localStorage.setItem('tura.sort', k); openList(); };
      bar.append(b);
    });
    const heads = sortBy !== 'best' && spots.some((x) => x.tag);
    let lastTag = null;
    const rows = {};
    sorted.forEach((s) => {
      const group = s.fav ? 'Favourites' : heads ? s.tag || 'No folder' : spots.some((x) => x.fav) ? 'Others' : null;
      if (group && group !== lastTag) { lastTag = group; ul.append(el('li', 'tagHead', group)); }
      const li = el('li', 'savedRow');
      const left = el('div');
      const where = el('small', null, [s.alt != null ? `${s.alt} m` : '', sortBy === 'near' ? `${(far(s) / 1000).toFixed(far(s) < 10000 ? 1 : 0)} km away` : ''].filter(Boolean).join(' · '));
      left.append(el('b', null, s.name), where);
      const right = el('div', 'savedNow');
      const sign = el('span', 'vSign');
      li.append(sign, left, right, starBtn(s, () => { persist(); openList(); }));
      li.onclick = () => { map.setView([s.lat, s.lng], Math.max(map.getZoom(), 13)); openSpot(s); };
      ul.append(li);
      rows[s.id] = { li, sign, left, right };
    });
    ['listNote', 'signNote'].forEach((id) => { if ($(id)) $(id).remove(); });
    listAt = Date.now(); listRun++; listFailed = false;
    ul.classList.add('loading');
    listConditions(sorted, (s, info) => {
      const row = rows[s.id], where = row.left.querySelector('small');
      // The region goes in front of the height, unless the distance already takes its room.
      if (info.avy && info.avy.region && sortBy !== 'near' && !where.querySelector('span')) { if (where.textContent) where.prepend(' · '); where.prepend(el('span', null, info.avy.region)); }
      fillNow(row, info);
    }).then((c) => {
      if (rows[sorted[0]?.id]?.li.isConnected) ul.classList.remove('loading');
      if (sortBy === 'best') reorder(ul, sorted, rows, c);
    });
    $('emptyList').hidden = spots.length > 0;
    $('list').hidden = false;
    if (document.body.classList.contains('folded')) setFold(false);
    document.dispatchEvent(new CustomEvent('tura:list'));
    setTab('Saved');
    syncCtl();
  }
  function closeList() { $('list').hidden = true; setTab('Map'); syncCtl(); }
  // On a wide screen the side panel is never empty: with no card open it shows the saved list.
  const desk = matchMedia('(min-width: 1024px)');
  if (desk.matches) $('emptyList').textContent = 'Nothing saved yet. Search a place, or right-click the map to drop a pin.';
  // The map changes width when the side panel does (slim list, wide card, folded).
  if (window.ResizeObserver) { let rt; new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => map.invalidateSize({ pan: false }), 60); }).observe($('map')); }

  // Fold the side panel away to see the whole map (remembered between visits).
  const setFold = (on) => {
    document.body.classList.toggle('folded', on);
    localStorage.setItem('tura.fold', on ? '1' : '');
    $('panelToggle').textContent = on ? '›' : '‹';
    $('panelToggle').title = on ? 'Show panel' : 'Hide panel';
    setTimeout(() => map.invalidateSize({ pan: false }), 220);
  };
  $('panelToggle').onclick = () => {
    const open = document.body.classList.contains('folded');
    if (open && $('sheet').hidden && $('list').hidden) openList(); // shows the saved list and unfolds
    else setFold(!open);
  };
  // Nothing open: fold the panel away so the map fills the screen.
  const deskFill = () => { if (desk.matches && $('sheet').hidden && $('list').hidden) setFold(true); };
  desk.addEventListener('change', () => { map.invalidateSize(); deskFill(); });
  $('deskSaved').onclick = () => { if (document.body.classList.contains('folded')) setFold(false); closeSheet(); openList(); };
  $('closeSheet').onclick = () => { closeSheet(); deskFill(); };
  $('backSheet').onclick = () => {
    const to = backTo;
    if (to === 'list') return openList();
    closeSheet(); deskFill();
    if (to === 'route' && window.TuraRoute.show) window.TuraRoute.show();
    if (to === 'compare' && window.TuraCompare) window.TuraCompare();
  };
  function setTab(name) {
    $('tabMap').classList.toggle('on', name === 'Map');
    $('tabSaved').classList.toggle('on', name === 'Saved');
    $('deskSaved').classList.toggle('on', name === 'Saved');
  }
  function showMapTab() { closeList(); }
  $('tabSaved').onclick = openList;
  $('tabMap').onclick = () => { closeList(); closeSheet(); };

  // ---------- search (OpenStreetMap Nominatim) ----------
  const results = $('results');
  function hideResults() { results.hidden = true; }

  // Suggestions as you type (Photon, OpenStreetMap data, forgiving with spelling),
  // with your saved spots first. Enter falls back to a wider Nominatim search.
  const pick = (lat, lng, name) => {
    hideResults(); $('q').blur();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    map.setView([lat, lng], 14);
    const hit = spots.find((s) => Math.abs(s.lat - lat) < 1e-4 && Math.abs(s.lng - lng) < 1e-4);
    openSpot(hit || { id: crypto.randomUUID(), lat, lng, name, notes: '', alt: null });
  };
  // Keep the keyboard open while a result is pressed, so the list doesn't jump
  // under the finger when the keyboard closes and the tap lands on the map instead.
  function showResults(items, emptyMsg) {
    results.textContent = '';
    results.hidden = false;
    if (!items.length) { const li = el('li', 'muted', emptyMsg); results.append(li); return; }
    items.forEach((it) => {
      const li = el('li', it.saved ? 'savedHit' : '', it.name);
      li.append(el('small', null, it.sub));
      li.onclick = () => (it.saved ? (hideResults(), $('q').blur(), map.setView([it.saved.lat, it.saved.lng], 14), openSpot(it.saved)) : pick(it.lat, it.lng, it.name));
      results.append(li);
    });
  }
  const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  let typeTimer, typeSeq = 0;
  async function suggest(q) {
    const seq = ++typeSeq;
    const mine = spots.filter((s) => norm(s.name).includes(norm(q))).slice(0, 3)
      .map((s) => ({ saved: s, name: s.name, sub: `Saved${s.alt != null ? ' · ' + s.alt + ' m' : ''}` }));
    try {
      // Bias to the map when zoomed in, otherwise to Romania.
      const c = map.getZoom() >= 9 ? map.getCenter() : { lat: 45.8, lng: 24.9 };
      const base = `https://photon.komoot.io/api/?limit=8&lat=${c.lat.toFixed(3)}&lon=${c.lng.toFixed(3)}`;
      const words = q.split(/\s+/).filter((w) => w.length >= 3);
      // "omu bucegi": also look up the first word alone inside Romania and the Alps, then rank.
      const asks = [fetch(`${base}&q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(15e3) })];
      if (words.length > 1) asks.push(fetch(`${base}&bbox=5,43,30.5,49&q=${encodeURIComponent(words[0])}`, { signal: AbortSignal.timeout(15e3) }));
      const lists = await Promise.all(asks.map((p) => p.then((r) => r.json()).then((j) => j.features).catch(() => [])));
      if (seq !== typeSeq) return;
      const HOME = ['RO', 'AT', 'CH', 'IT', 'FR', 'DE', 'SI'];
      const GOOD = ['peak', 'alpine_hut', 'wilderness_hut', 'saddle', 'ridge', 'volcano', 'village', 'town', 'city', 'hamlet', 'lake', 'ski', 'mountain_range'];
      const seen = new Set();
      const found = lists.flat().filter((f) => {
        const k = f.properties.osm_type + f.properties.osm_id;
        if (seen.has(k)) return false; seen.add(k); return true;
      }).map((f, idx) => {
        const p = f.properties, [lng, lat] = f.geometry.coordinates;
        const hay = norm([p.name, p.city, p.county, p.state, p.district].filter(Boolean).join(' '));
        let score = -idx;
        if (HOME.includes(p.countrycode)) score += 20;
        if (GOOD.includes(p.osm_value)) score += 10;
        score += words.filter((w) => hay.includes(norm(w))).length * 8;
        const kind = p.osm_value && p.osm_value !== 'yes' ? p.osm_value.replace(/_/g, ' ') : '';
        return { score, lat, lng, name: p.name || q, sub: [kind, p.ele ? p.ele + ' m' : '', p.city || p.county || p.state, p.country].filter(Boolean).join(' · ') };
      }).sort((x, y) => y.score - x.score).slice(0, 7);
      showResults([...mine, ...found], 'No places found, press Enter to search wider');
    } catch {
      if (seq === typeSeq) showResults(mine, 'Search needs an internet connection');
    }
  }
  $('q').addEventListener('input', () => {
    const q = $('q').value.trim();
    clearTimeout(typeTimer);
    if (q.length < 2) { hideResults(); return; }
    typeTimer = setTimeout(() => suggest(q), 300);
  });

  $('search').onsubmit = async (e) => {
    e.preventDefault();
    const q = $('q').value.trim();
    if (!q) return;
    // The keyboard's search key opens the best suggestion straight away.
    const first = results.hidden ? null : results.querySelector('li:not(.muted)');
    if (first) { first.click(); return; }
    clearTimeout(typeTimer); typeSeq++;
    $('q').blur();
    showResults([], 'Searching…');
    try {
      // Bias towards Romania and the Alps, but allow anywhere.
      const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&addressdetails=0'
        + '&viewbox=5.0,49.0,30.5,43.0&q=' + encodeURIComponent(q);
      const list = await (await fetch(url, { headers: { 'Accept-Language': 'ro,en' }, signal: AbortSignal.timeout(15e3) })).json();
      showResults(list.map((p) => {
        const parts = p.display_name.split(', ');
        return { lat: +p.lat, lng: +p.lon, name: parts[0], sub: parts.slice(1).join(', ') };
      }), 'No places found');
    } catch {
      showResults([], 'Search needs an internet connection');
    }
  };

  // ---------- my location ----------
  function placeMe(ll) {
    if (meMarker) meMarker.setLatLng(ll);
    else meMarker = L.marker(ll, { icon: L.divIcon({ className: '', html: '<div class="me"></div>', iconSize: [16, 16], iconAnchor: [8, 8] }), interactive: false }).addTo(map);
  }
  $('locBtn').onclick = () => {
    if (!navigator.geolocation) return toast('Location not available');
    toast('Finding you…');
    navigator.geolocation.getCurrentPosition((p) => {
      const ll = [p.coords.latitude, p.coords.longitude];
      placeMe(ll);
      map.setView(ll, Math.max(map.getZoom(), 13));
      if (current && current._timeTo) current._timeTo(true);
    }, () => toast('Could not get your location'), { enableHighAccuracy: true, timeout: 15000 });
  };

  // ---------- toast ----------
  let toastTimer;
  function toast(msg, action, onExpire) {
    const t = $('toast');
    if (t._expire) { const f = t._expire; t._expire = null; f(); }
    t.textContent = msg; t.hidden = false;
    t.classList.toggle('act', !!action);
    if (action) {
      const b = el('button', '', action.label); b.type = 'button';
      b.onclick = () => { t._expire = null; t.hidden = true; clearTimeout(toastTimer); action.run(); };
      t.append(b);
      t._expire = onExpire || null;
    }
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; if (t._expire) { const f = t._expire; t._expire = null; f(); } }, action ? 7000 : 1800);
  }

  drawSaved();

  // Ski / Hike switch on the map.
  const modeBtn = el('button', '', ''); modeBtn.type = 'button'; modeBtn.id = 'modeBtn';
  const drawMode = () => { modeBtn.textContent = mode === 'hike' ? 'Hike' : 'Ski'; modeBtn.title = `Showing ${mode === 'hike' ? 'hiking' : 'ski touring'} info. Click to switch.`; };
  modeBtn.onclick = () => { window.Tura.setMode(mode === 'hike' ? 'ski' : 'hike'); drawMode(); toast(mode === 'hike' ? 'Hiking mode: click a marked trail to load it as a route' : 'Ski mode: pistes, snow, ski tour times'); };
  drawMode(); document.body.classList.toggle('hike', mode === 'hike');
  $('mapCtl').append(modeBtn);

  // ---------- pull-up panels: drag to any height ----------
  // The bar on top always resizes. Swiping the content up first grows the panel, then scrolls it;
  // swiping down from the top of the content shrinks it. The resting height lives in the --ph CSS variable.
  // While it moves, the panel is laid out once at its tallest and only slid with a transform, which the
  // phone can do without redrawing the content on every frame.
  function resizable(panel, { onClose, enabled = () => !desk.matches }) {
    const grab = panel.querySelector('.grab');
    const MIN = 120, EASE = 260;
    const limit = () => innerHeight - parseFloat(getComputedStyle(panel).bottom || 0) - 12;
    const setH = (h) => panel.style.setProperty('--ph', `${Math.round(h)}px`);
    const slide = (y) => { panel.style.transform = y ? `translate3d(0, ${Math.round(y)}px, 0)` : ''; };
    const visible = () => innerHeight - parseFloat(getComputedStyle(panel).bottom || 0) - panel.getBoundingClientRect().top;
    let g = null, timer = 0; // g: the drag in progress
    const stop = () => { clearTimeout(timer); panel.classList.remove('settling'); };
    const reset = () => { stop(); panel.classList.remove('dragging'); slide(0); panel.style.removeProperty('--ph'); };
    panel.resetSize = reset;

    // Glide from the current height to h (null = the normal height), then lay it out at that height.
    function settle(h, then) {
      const from = visible();
      stop(); slide(0); panel.classList.remove('dragging');
      if (h == null) panel.style.removeProperty('--ph'); else setH(h);
      const to = h === 0 ? 0 : panel.offsetHeight;
      const end = () => { stop(); slide(0); if (h == null || h === 0) reset(); if (then) then(); };
      if (matchMedia('(prefers-reduced-motion: reduce)').matches || Math.abs(from - to) < 2) return end();
      const tall = Math.max(from, to);
      setH(tall); slide(tall - from);
      panel.getBoundingClientRect(); // start from here
      panel.classList.add('settling'); slide(tall - to);
      timer = setTimeout(() => { if (h) setH(h); end(); }, EASE);
    }

    const begin = (y, onBar) => {
      const h = visible();
      g = { y0: y, last: y, t: performance.now(), v: 0, h0: h, h, s0: panel.scrollTop, onBar, on: onBar, max: 0 };
    };
    const drag = (y) => {
      const now = performance.now();
      if (now > g.t) g.v = 0.6 * g.v + 0.4 * (y - g.last) / (now - g.t);
      g.last = y; g.t = now;
      if (!g.max) {
        stop(); panel.classList.add('dragging');
        g.max = Math.min(limit(), Math.max(g.h0, panel.scrollHeight));
        setH(g.max);
      }
      const want = g.h0 - (y - g.y0);
      g.h = Math.max(60, Math.min(g.max, want));
      slide(g.max - g.h);
      if (!g.onBar) panel.scrollTop = g.s0 + Math.max(0, want - g.max); // fully open: the same swipe goes on scrolling
    };
    const finish = () => {
      if (!g) return;
      const { max, h, h0, v, t } = g; g = null;
      if (!max) return;
      const flick = performance.now() - t < 80 ? v : 0; // px per ms, up is negative
      if (h > h0 && flick < -0.3 || h >= limit() - 24) settle(limit());
      else if (h < h0 && (h < MIN || flick > 0.7)) {
        const wasTall = h0 > innerHeight * 0.8 && h >= MIN;
        panel.scrollTop = 0;
        if (wasTall) settle(null); else settle(0, onClose);
      } else settle(h);
    };
    panel.addEventListener('touchstart', (e) => {
      g = null;
      if (!enabled() || e.touches.length > 1) return;
      const onBar = !!e.target.closest('.grab');
      if (!onBar && e.target.closest('textarea, select, :focus')) return; // typing: leave the field alone
      begin(e.touches[0].clientY, onBar); g.x0 = e.touches[0].clientX;
    }, { passive: true });
    panel.addEventListener('touchmove', (e) => {
      if (!g) return;
      const { clientX: x, clientY: y } = e.touches[0];
      if (!g.on) {
        const dx = x - g.x0, dy = y - g.y0;
        if (!dx && !dy) return;
        const grow = dy < 0 && visible() < Math.min(limit(), panel.scrollHeight) - 1;
        const shrink = dy > 0 && panel.scrollTop <= 0;
        if (Math.abs(dx) > Math.abs(dy) || !(grow || shrink)) { g = null; return; } // sideways or normal scrolling
        g.on = true;
      }
      if (e.cancelable) e.preventDefault();
      drag(y);
    }, { passive: false });
    panel.addEventListener('touchend', finish);
    panel.addEventListener('touchcancel', finish);
    // Mouse and keyboard on the bar.
    let moved = false;
    grab.addEventListener('pointerdown', (e) => {
      moved = false;
      if (e.pointerType !== 'mouse' || e.button || !enabled()) return;
      grab.setPointerCapture(e.pointerId); begin(e.clientY, true); e.preventDefault();
    });
    grab.addEventListener('pointermove', (e) => { if (g && e.pointerType === 'mouse') { if (Math.abs(e.clientY - g.y0) > 3) moved = true; if (moved) drag(e.clientY); } });
    grab.addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') finish(); });
    const toggle = () => settle(panel.style.getPropertyValue('--ph') ? null : limit());
    grab.addEventListener('click', () => { if (!moved && enabled()) toggle(); moved = false; });
    grab.tabIndex = 0; grab.setAttribute('role', 'button'); grab.setAttribute('aria-label', 'Resize this panel'); grab.title = 'Drag to resize';
    grab.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); settle(Math.max(MIN, Math.min(limit(), panel.offsetHeight + (e.key === 'ArrowUp' ? 60 : -60)))); }
    });
    return { reset };
  }

  // Shared with the feature modules (route.js, more.js).
  window.Tura = {
    map, busy: false, fold: (on) => { if (desk.matches) setFold(on); }, toast, el, ico, sq, persist, savedOrder, reorder, starBtn, sortMode, openSpot, closeSheet, openList, setBack: (v) => { backTo = v; },
    mode: () => mode, overlayIds: () => onIds, overlayLayer: (k) => overlays[k].layer, showMap: showMapTab,
    showLayer: (k) => { if (!onIds.includes(k)) { onIds.push(k); applyOverlays(); rememberView(); drawPanel(); } },
    setMode: (m) => {
      mode = m; localStorage.setItem('tura.mode', m);
      document.body.classList.toggle('hike', m === 'hike');
      // Ski: pistes on top. Hike: marked trails on top.
      const want = m === 'hike' ? ['trails'] : ['ski'], drop = m === 'hike' ? ['ski'] : [];
      onIds = [...new Set([...onIds.filter((x) => !drop.includes(x)), ...want])];
      applyOverlays(); rememberView(); drawPanel();
      if (current && lastW) renderWeather(lastW, current);
      document.dispatchEvent(new CustomEvent('tura:mode', { detail: m }));
    },
    spots: () => spots, current: () => current, drawSaved, setSpots: (v) => { spots = v; persist(); drawSaved(); },
    base: () => { const id = standIn ? 'topo' : baseId; return { id, layer: bases[id].layer }; }, bases: () => bases,
    layerPanel: panel, layerSlots: slots, listConditions, fillNow, resizable, me: placeMe,
    // Last answers kept on the device for a place: { w, a, at } or nothing.
    kept: (s) => lastFor(s),
    // A link to send to someone: it opens in the language the app is in now.
    link: (hash) => `${location.origin}${location.pathname}?lang=${window.TuraLang && TuraLang.on() ? 'ro' : 'en'}#${hash}`
  };

  // ---------- share a spot ----------
  $('shareSpot').innerHTML = Icons.line.share();
  $('shareSpot').onclick = async () => {
    if (!current) return;
    const name = $('spotName').value.trim() || 'Spot';
    const url = window.Tura.link(`spot=${current.lat.toFixed(5)},${current.lng.toFixed(5)},${encodeURIComponent(name)}`);
    try {
      if (navigator.share) await navigator.share({ title: name, text: TuraLang.on() ? `${name} pe Tura` : `${name} on Tura`, url });
      else { await navigator.clipboard.writeText(url); toast('Link copied'); }
    } catch { /* share cancelled */ }
  };
  // A shared link says which language it was sent in. It is only used by people who haven't picked one themselves (i18n.js).
  const said = new URLSearchParams(location.search).get('lang');
  if (said === 'ro' || said === 'en') { localStorage.setItem('tura.lang.link', said); history.replaceState(null, '', location.pathname + location.hash); }
  // Open a shared link: #spot=lat,lng,name
  function openFromHash() {
    const m = location.hash.match(/^#spot=(-?[\d.]+),(-?[\d.]+)(?:,(.*))?$/);
    if (!m) return;
    const lat = +m[1], lng = +m[2], name = m[3] ? decodeURIComponent(m[3]) : '';
    if (!isFinite(lat) || !isFinite(lng)) return;
    history.replaceState(null, '', location.pathname);
    map.setView([lat, lng], 14);
    const hit = spots.find((s) => Math.abs(s.lat - lat) < 1e-4 && Math.abs(s.lng - lng) < 1e-4);
    openSpot(hit || { id: crypto.randomUUID(), lat, lng, name, notes: '', alt: null });
  }
  window.addEventListener('hashchange', openFromHash);
  openFromHash();
  deskFill();

  resizable($('sheet'), { onClose: closeSheet });
  resizable($('list'), { onClose: closeList });

  // Mouse wheel over the hourly strip moves it sideways (no swiping on a PC).
  $('wxHours').addEventListener('wheel', (e) => {
    const h = $('wxHours');
    if (h.scrollWidth <= h.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    h.scrollLeft += e.deltaY; e.preventDefault();
  }, { passive: false });

  // Every link that leaves the app opens in a new tab (phone calls and in-app links stay put).
  document.addEventListener('click', (e) => {
    const link = e.target.closest && e.target.closest('a[href]');
    if (!link) return;
    let u; try { u = new URL(link.href, location.href); } catch { return; }
    if (!/^https?:$/.test(u.protocol) || u.origin === location.origin) return;
    link.target = '_blank'; link.rel = 'noopener';
  }, true);

  // ---------- offline / install ----------
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then((reg) => {
      const hadOne = !!navigator.serviceWorker.controller;
      const offer = () => {
        if (!hadOne || $('updateBar')) return;
        const b = el('button', '', 'New version of Tura · tap to refresh'); b.id = 'updateBar'; b.type = 'button';
        b.onclick = () => location.reload();
        document.body.append(b);
      };
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        if (w) w.addEventListener('statechange', () => { if (w.state === 'activated' || w.state === 'installed') offer(); });
      });
      // Look for a new version when you come back to the app, and every half hour.
      const check = () => reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
      setInterval(check, 30 * 60e3);
    }).catch(() => {});
  }
})();
