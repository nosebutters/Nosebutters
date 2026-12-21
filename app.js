/* Tura: map, search and saved spots. Everything is stored on this device. */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const STORE = 'tura.spots.v1';
  const VIEW = 'tura.view.v1';

  // ---------- map ----------
  const OSM = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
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
    const size = window.devicePixelRatio > 1 ? '256@2x' : '256';
    bases = { mapy: { name: 'Mapy', layer: L.tileLayer(`https://api.mapy.com/v1/maptiles/outdoor/${size}/{z}/{x}/{y}?apikey=${encodeURIComponent(MAPY)}`, {
      maxZoom: 19, minZoom: 0,
      attribution: '<a href="https://api.mapy.com/copyright" target="_blank" rel="noopener">© Seznam.cz a.s. and others</a>' }) }, ...bases };
  }
  const slope = new SlopeLayer();
  const overlays = {
    trails: { name: 'Marked hiking trails', layer: L.tileLayer('https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png', {
      maxZoom: 18, opacity: 0.85, attribution: '<a href="https://hiking.waymarkedtrails.org">Waymarked Trails</a>' }) },
    ski: { name: 'Ski pistes and touring routes', layer: L.tileLayer('https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png', {
      maxZoom: 18, attribution: '<a href="https://www.opensnowmap.org">OpenSnowMap</a>' }) },
    shade: { name: 'Hill shading', layer: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 18, maxNativeZoom: 16, opacity: 0.35, className: 'shade', attribution: 'Hillshade © Esri' }) },
    slope: { name: 'Steep slopes (30°+)', layer: slope }
  };

  const saved = JSON.parse(localStorage.getItem(VIEW) || 'null');
  const map = L.map('map', { zoomControl: false, attributionControl: true })
    // Default view: Romanian Carpathians.
    .setView(saved ? [saved.lat, saved.lng] : [45.6, 24.9], saved ? saved.z : 7);
  let baseId = (saved && bases[saved.base]) ? saved.base : (bases.mapy ? 'mapy' : 'topo');
  let onIds = (saved && Array.isArray(saved.over)) ? saved.over.filter((k) => overlays[k]) : ['trails'];
  bases[baseId].layer.addTo(map);

  // Mapy.com asks for its logo on the map whenever its tiles are shown.
  const mapyLogo = L.control({ position: 'bottomleft' });
  mapyLogo.onAdd = () => {
    const a = L.DomUtil.create('a', 'mapyLogo');
    a.href = 'https://mapy.com/'; a.target = '_blank'; a.rel = 'noopener';
    const img = L.DomUtil.create('img', '', a); img.src = 'https://api.mapy.com/img/api/logo.svg'; img.alt = 'Mapy.com';
    return a;
  };
  const syncLogo = () => { if (baseId === 'mapy') mapyLogo.addTo(map); else mapyLogo.remove(); };
  syncLogo();

  const rememberView = () => {
    const c = map.getCenter();
    localStorage.setItem(VIEW, JSON.stringify({ lat: c.lat, lng: c.lng, z: map.getZoom(), base: baseId, over: onIds }));
  };
  map.on('moveend', rememberView);

  // Steep-slope colour key
  const slopeKey = document.createElement('div');
  slopeKey.className = 'slopeKey'; slopeKey.hidden = true;
  [['#f5e400', '30°'], ['#ff9900', '35°'], ['#ff2d2d', '40°'], ['#a020f0', '45°+']].forEach(([c, t]) => {
    const s = document.createElement('span'); const i = document.createElement('i'); i.style.background = c; s.append(i, t); slopeKey.append(s);
  });
  document.body.append(slopeKey);

  function applyOverlays() {
    Object.entries(overlays).forEach(([k, o]) => {
      const want = onIds.includes(k);
      if (want && !map.hasLayer(o.layer)) o.layer.addTo(map);
      if (!want && map.hasLayer(o.layer)) map.removeLayer(o.layer);
    });
    // keep overlays above the base map
    Object.values(overlays).forEach((o) => map.hasLayer(o.layer) && o.layer.bringToFront && o.layer.bringToFront());
    slopeKey.hidden = !onIds.includes('slope');
  }
  applyOverlays();

  // Layers panel
  const panel = document.createElement('div');
  panel.id = 'layerPanel'; panel.hidden = true;
  function drawPanel() {
    panel.textContent = '';
    const h1 = document.createElement('span'); h1.className = 'lbl'; h1.textContent = 'Map';
    const row = document.createElement('div'); row.className = 'baseRow';
    Object.entries(bases).forEach(([k, b]) => {
      const btn = document.createElement('button'); btn.type = 'button';
      btn.className = 'baseBtn ' + k + (k === baseId ? ' on' : '');
      const sw = document.createElement('i'); const t = document.createElement('span'); t.textContent = b.name;
      btn.append(sw, t);
      btn.onclick = () => {
        map.removeLayer(bases[baseId].layer); baseId = k; bases[k].layer.addTo(map);
        applyOverlays(); syncLogo(); rememberView(); drawPanel();
      };
      row.append(btn);
    });
    const h2 = document.createElement('span'); h2.className = 'lbl'; h2.textContent = 'Show on top';
    panel.append(h1, row, h2);
    Object.entries(overlays).forEach(([k, o]) => {
      const lab = document.createElement('label'); lab.className = 'ovRow';
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = onIds.includes(k);
      cb.onchange = () => {
        onIds = cb.checked ? [...onIds, k] : onIds.filter((x) => x !== k);
        applyOverlays(); rememberView();
        if (k === 'slope' && cb.checked && map.getZoom() < 12) { map.setZoom(12); toast('Zoomed in to show slopes'); }
      };
      const t = document.createElement('span'); t.textContent = o.name;
      lab.append(t, cb);
      panel.append(lab);
    });
  }
  drawPanel();
  document.body.append(panel);
  $('layerBtn').textContent = 'Layers';
  $('layerBtn').onclick = (e) => { e.stopPropagation(); panel.hidden = !panel.hidden; };
  map.on('click movestart', () => { panel.hidden = true; });

  // Hide the map buttons while a panel covers the bottom of the screen.
  const syncCtl = () => { $('mapCtl').hidden = !($('sheet').hidden && $('list').hidden); if (!$('mapCtl').hidden) return; panel.hidden = true; };

  const pinIcon = (cls) => L.divIcon({ className: '', html: `<div class="pin ${cls}"></div>`, iconSize: [22, 22], iconAnchor: [11, 11] });

  // ---------- saved spots ----------
  let spots = JSON.parse(localStorage.getItem(STORE) || '[]');
  const markers = new Map();
  const persist = () => localStorage.setItem(STORE, JSON.stringify(spots));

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
  let current = null;   // spot being shown
  let tempMarker = null;

  function fmtPos(lat, lng) { return `${lat.toFixed(4)}, ${lng.toFixed(4)}`; }

  async function fetchAltitude(lat, lng) {
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lng}`);
      const j = await r.json();
      return Array.isArray(j.elevation) ? Math.round(j.elevation[0]) : null;
    } catch { return null; }
  }

  function openSpot(spot) {
    closeList();
    current = spot;
    const isSaved = spots.some((s) => s.id === spot.id);
    if (tempMarker) { map.removeLayer(tempMarker); tempMarker = null; }
    if (!isSaved) tempMarker = L.marker([spot.lat, spot.lng], { icon: pinIcon('temp') }).addTo(map);

    $('spotName').value = spot.name || '';
    $('spotNotes').value = spot.notes || '';
    $('spotPos').textContent = fmtPos(spot.lat, spot.lng);
    $('spotAlt').textContent = spot.alt != null ? `${spot.alt} m` : '…';
    setSaveBtn(isSaved);
    $('sheet').hidden = false;
    syncCtl();
    loadConditions(spot);

    if (spot.alt == null) {
      fetchAltitude(spot.lat, spot.lng).then((alt) => {
        if (current !== spot) return;
        spot.alt = alt;
        $('spotAlt').textContent = alt != null ? `${alt} m` : '–';
        if (isSaved) persist();
      });
    }
  }

  // ---------- weather + avalanche ----------
  const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short' });
  const WHEN = new Intl.DateTimeFormat('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  const r0 = (n) => Math.round(n);

  const DANGER_TEXT = ['', '#0f2a44', '#0f2a44', '#0f2a44', '#fff', '#fff'];
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const ico = (html, cls) => { const e = el('span', cls); e.innerHTML = html; return e; }; // html comes only from icons.js
  const sq = (lvl) => { const e = el('span', 'sq l' + lvl, lvl || '–'); e.style.background = Icons.DANGER[lvl] || ''; return e; };
  const FREQ = { none: '', few: 'isolated', some: 'some slopes', many: 'many slopes' };
  const SIZE = ['', 'small', 'medium', 'large', 'very large', 'extreme'];

  function resetConditions() {
    ['wxTemp', 'wxWind', 'wxSnow', 'wxFrz'].forEach((id) => ($(id).textContent = '…'));
    ['icTemp', 'icWind', 'icSnow', 'icFrz'].forEach((id) => ($(id).innerHTML = ''));
    $('wxHours').textContent = ''; $('wxDays').textContent = '';
    $('avyNum').textContent = '–'; $('avyIcon').innerHTML = '';
    $('avyName').textContent = 'Loading…';
    $('avyMeta').textContent = ''; $('avyProbs').textContent = ''; $('avyText').textContent = '';
    $('avyMore').hidden = true; $('avyLink').hidden = true; $('spotChip').hidden = true;
    [...$('avyBar').children].forEach((i) => (i.className = ''));
  }

  function withUnit(id, val, unit) {
    $(id).textContent = '';
    $(id).append(val, ' ', el('small', null, unit));
  }

  function renderWeather(w) {
    $('icTemp').innerHTML = Icons.thermo(w.temp);
    $('icWind').innerHTML = Icons.wind();
    $('icSnow').innerHTML = Icons.snowflake();
    $('icFrz').innerHTML = Icons.freezing();
    $('wxTemp').textContent = `${r0(w.temp)}°`;
    withUnit('wxWind', r0(w.wind), `km/h ${w.windDir}`);
    withUnit('wxSnow', r0(w.snow24), 'cm');
    if (w.frz != null) withUnit('wxFrz', Math.round(w.frz / 50) * 50, 'm'); else $('wxFrz').textContent = '–';

    $('icDepth').innerHTML = Icons.depth();
    $('icVis').innerHTML = Icons.eye();
    $('icCloud').innerHTML = Icons.cloudBase();
    $('icSnowLine').innerHTML = Icons.snowLine();
    $('icSun').innerHTML = Icons.sunrise();
    $('icWindUp').innerHTML = Icons.windUp();
    if (w.snowDepth != null) withUnit('wxDepth', r0(w.snowDepth * 100), 'cm'); else $('wxDepth').textContent = '–';
    if (w.visibility != null) {
      const v = w.visibility;
      if (v >= 10000) withUnit('wxVis', '10+', 'km');
      else if (v >= 1000) withUnit('wxVis', (v / 1000).toFixed(v < 3000 ? 1 : 0), 'km');
      else withUnit('wxVis', Math.round(v / 50) * 50, 'm');
    } else $('wxVis').textContent = '–';
    if (w.cloudBase != null) withUnit('wxCloud', w.cloudBase, 'm'); else $('wxCloud').textContent = '–';
    if (w.snowLine != null) withUnit('wxSnowLine', w.snowLine, 'm'); else $('wxSnowLine').textContent = '–';
    if (w.sun) {
      const hm = (t) => t.slice(11, 16);
      const dl = Math.round(w.sun.daylight / 60);
      $('wxSun').textContent = `Sunrise ${hm(w.sun.rise)} · Sunset ${hm(w.sun.set)} · ${Math.floor(dl / 60)} h ${dl % 60} min of daylight`;
    }
    $('wxWindUp').textContent = (w.wind1500 != null && w.wind3000 != null)
      ? `Wind aloft: ${r0(w.wind1500)} km/h at ~1500 m, ${r0(w.wind3000)} km/h at ~3000 m (here ${r0(w.wind)})`
      : '';

    const strip = $('wxHours');
    strip.textContent = '';
    w.hours.forEach((h, k) => {
      const box = el('div', 'hr');
      box.append(el('span', 't', k === 0 ? 'Now' : h.time.slice(11, 13)), ico(Icons.weather(h.code, h.isDay), 'i'), el('b', null, `${r0(h.temp)}°`));
      const p = h.snow >= 0.1 ? el('span', 'p sn', `${h.snow.toFixed(1)}cm`) : h.rain >= 0.1 ? el('span', 'p', `${h.rain.toFixed(1)}mm`) : el('span', 'p', '');
      const wEl = el('span', 'w' + (h.gust >= 50 ? ' gust' : ''), h.gust >= 50 ? `${r0(h.wind)}–${r0(h.gust)}` : `${r0(h.wind)}`);
      box.append(p, wEl);
      strip.append(box);
    });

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
      $('avyName').textContent = a.region || '';
      $('avyText').textContent = a.note;
      $('avyLinkText').textContent = 'Avalanche map';
      if (a.url) { $('avyLink').href = a.url; $('avyLink').hidden = false; }
      return;
    }
    $('avyIcon').innerHTML = Icons.dangerMountain(a.above, a.below, a.splitAt);
    $('avyNum').textContent = a.level || '–';
    [...$('avyBar').children].forEach((i, k) => (i.className = k < a.level ? 'l' + a.level : ''));
    $('avyName').textContent = `${a.levelName} · ${a.region}`;

    // Header chip, so the level shows right under the name.
    const chip = $('spotChip');
    chip.textContent = a.level || '–';
    chip.style.background = Icons.DANGER[a.level];
    chip.style.color = DANGER_TEXT[a.level];
    chip.title = `Avalanche danger ${a.levelName}`;
    chip.hidden = !a.level;

    const meta = $('avyMeta');
    if (a.splitAt && a.above !== a.below) {
      const s1 = el('span'); s1.append(`Above ${a.splitAt} m`, sq(a.above));
      const s2 = el('span'); s2.append(`Below`, sq(a.below));
      meta.append(s1, s2);
    }
    if (a.tendency) {
      const t = el('span'); t.append(ico(Icons.trend(a.tendency)), `${a.tendency[0].toUpperCase() + a.tendency.slice(1)} tomorrow`);
      meta.append(t);
    }

    const ul = $('avyProbs');
    a.problems.forEach((p) => {
      const li = el('li');
      const txt = el('div');
      txt.append(el('b', null, p.name), el('small', null, [p.where, SIZE[p.size] && `${SIZE[p.size]} avalanches`, FREQ[p.frequency]].filter(Boolean).join(' · ')));
      li.append(ico(Icons.problem[p.type] ? Icons.problem[p.type]() : Icons.problem.no_distinct(), 'pi'), txt,
        ico(Icons.aspects(p.aspects), 'asp'), ico(Icons.elevation(p.elevation), 'elv'));
      li.title = p.aspects.length ? `Slopes facing ${p.aspects.join(', ')}` : '';
      ul.append(li);
    });

    const bits = [];
    if (a.highlight) bits.push(a.highlight + '.');
    if (a.until) bits.push(`Valid until ${WHEN.format(a.until)}.`);
    $('avyText').textContent = bits.join(' ');
    if (a.text) { $('avyMoreText').textContent = a.text; $('avyMore').hidden = false; }
    $('avyLinkText').textContent = 'Meteo Romania bulletin (PDF)';
    $('avyLink').href = a.url; $('avyLink').hidden = false;

    // Colour this spot's pin on the map by danger level.
    const m = markers.get(spot.id);
    if (m && a.level) m.setIcon(pinIcon('saved l' + a.level));
  }

  const fmtDrive = (m) => (m >= 60 ? `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')} min` : `${Math.round(m)} min`);
  const gmaps = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;

  function loadAccess(spot) {
    $('icCar').innerHTML = Icons.car();
    $('icPark').innerHTML = Icons.parking();
    $('icHut').innerHTML = Icons.hut();
    $('icRescue').innerHTML = Icons.rescue();
    $('icSos').innerHTML = Icons.phone();
    $('icRoads').innerHTML = Icons.warn();
    $('parkRow').hidden = true; $('hutRow').hidden = true;
    $('driveText').textContent = 'Drive there';
    $('driveLink').href = gmaps(spot.lat, spot.lng);
    $('roadsLink').hidden = !Access.inRomania(spot.lat, spot.lng);
    $('rescueRow').hidden = !Access.inRomania(spot.lat, spot.lng);

    const box = $('closures');
    box.textContent = '';
    Access.closures(spot.lat, spot.lng).forEach((c) => {
      const d = el('div', 'closure');
      const t = el('div'); t.append(el('b', null, `${c.road}: likely closed`), c.note);
      d.append(ico(Icons.warn(), 'ico'), t);
      box.append(d);
    });

    let target = [spot.lat, spot.lng];
    const timeTo = async (ask) => {
      if (!ask && !(await Access.locationAllowed())) {
        $('driveText').textContent = 'Drive there · tap “Me” for driving time';
        return;
      }
      try {
        const me = await Access.myPosition();
        const r = await Access.drive(me, target);
        if (current === spot) $('driveText').textContent = `Drive ${fmtDrive(r.minutes)} · ${Math.round(r.km)} km from you`;
      } catch { /* keep the plain link */ }
    };
    spot._timeTo = timeTo;

    Access.nearby(spot.lat, spot.lng).then((n) => {
      if (current !== spot) return;
      if (n.parking && n.parking.d > 0.05) {
        target = [n.parking.lat, n.parking.lng];
        $('parkText').textContent = `Parking ${n.parking.name ? n.parking.name + ' · ' : ''}${n.parking.d.toFixed(1)} km away`;
        $('parkRow').href = gmaps(n.parking.lat, n.parking.lng);
        $('parkRow').hidden = false;
      }
      const hut = n.hut || n.rescue;
      if (hut) {
        const label = n.hut ? (hut.name || 'Mountain hut') : (hut.name || 'Salvamont post');
        $('hutText').textContent = `${label}${hut.ele ? ' · ' + Math.round(hut.ele) + ' m' : ''} · ${hut.d.toFixed(1)} km`;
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

  function loadConditions(spot) {
    resetConditions();
    loadAccess(spot);
    Conditions.weather(spot.lat, spot.lng).then((w) => { if (current === spot) renderWeather(w); }).catch(() => {
      if (current !== spot) return;
      ['wxTemp', 'wxWind', 'wxSnow', 'wxFrz'].forEach((id) => ($(id).textContent = '–'));
      $('wxDays').innerHTML = '<li class="muted">Weather needs an internet connection</li>';
    });
    Conditions.avalanche(spot.lat, spot.lng).then((a) => { if (current === spot) renderAvalanche(a, spot); }).catch(() => {
      if (current !== spot) return;
      $('avyName').textContent = '';
      $('avyText').textContent = 'Avalanche report needs an internet connection.';
    });
  }

  const openDetail = () => { if (current) WxDetail.open(current); };
  $('wxBlock').addEventListener('click', openDetail);
  $('wxBlock').addEventListener('keydown', (e) => { if (e.key === 'Enter') openDetail(); });

  function setSaveBtn(on) {
    $('saveSpot').classList.toggle('on', on);
    $('saveSpot').setAttribute('aria-label', on ? 'Remove from saved' : 'Save');
    $('saveSpot').title = on ? 'Saved (tap to remove)' : 'Save';
  }

  function closeSheet() {
    $('sheet').hidden = true;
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

  $('saveSpot').onclick = () => {
    if (!current) return;
    if (spots.some((s) => s.id === current.id)) {
      spots = spots.filter((s) => s.id !== current.id);
      persist(); drawSaved();
      const s = current;
      current = null; openSpot(s);
      return toast('Removed from saved');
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
    openSpot({ id: crypto.randomUUID(), lat: e.latlng.lat, lng: e.latlng.lng, name: '', notes: '', alt: null });
  });
  // Tapping the map closes whatever panel is open.
  map.on('click', () => { hideResults(); closeSheet(); showMapTab(); });

  // ---------- saved list ----------
  function openList() {
    closeSheet();
    const ul = $('savedList');
    ul.textContent = '';
    [...spots].sort((a, b) => a.name.localeCompare(b.name)).forEach((s) => {
      const li = document.createElement('li');
      const name = document.createElement('span'); name.textContent = s.name;
      const alt = document.createElement('span'); alt.className = 'alt'; alt.textContent = s.alt != null ? `${s.alt} m` : '';
      li.append(name, alt);
      li.onclick = () => { map.setView([s.lat, s.lng], Math.max(map.getZoom(), 13)); openSpot(s); };
      ul.append(li);
    });
    $('emptyList').hidden = spots.length > 0;
    $('list').hidden = false;
    setTab('Saved');
    syncCtl();
  }
  function closeList() { $('list').hidden = true; setTab('Map'); syncCtl(); }
  function setTab(name) {
    $('tabMap').classList.toggle('on', name === 'Map');
    $('tabSaved').classList.toggle('on', name === 'Saved');
  }
  function showMapTab() { closeList(); }
  $('tabSaved').onclick = openList;
  $('tabMap').onclick = () => { closeList(); closeSheet(); };

  // ---------- search (OpenStreetMap Nominatim) ----------
  const results = $('results');
  function hideResults() { results.hidden = true; }

  $('search').onsubmit = async (e) => {
    e.preventDefault();
    const q = $('q').value.trim();
    if (!q) return;
    $('q').blur();
    results.textContent = '';
    results.hidden = false;
    results.innerHTML = '<li class="muted">Searching…</li>';
    try {
      // Bias towards Romania and the Alps, but allow anywhere.
      const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&addressdetails=0'
        + '&viewbox=5.0,49.0,30.5,43.0&q=' + encodeURIComponent(q);
      const r = await fetch(url, { headers: { 'Accept-Language': 'ro,en' } });
      const list = await r.json();
      results.textContent = '';
      if (!list.length) { results.innerHTML = '<li class="muted">No places found</li>'; return; }
      list.forEach((p) => {
        const li = document.createElement('li');
        const parts = p.display_name.split(', ');
        li.textContent = parts[0];
        const small = document.createElement('small'); small.textContent = parts.slice(1).join(', ');
        li.append(small);
        li.onclick = () => {
          hideResults();
          const lat = +p.lat, lng = +p.lon;
          map.setView([lat, lng], 14);
          const hit = spots.find((s) => Math.abs(s.lat - lat) < 1e-5 && Math.abs(s.lng - lng) < 1e-5);
          openSpot(hit || { id: crypto.randomUUID(), lat, lng, name: parts[0], notes: '', alt: null });
        };
        results.append(li);
      });
    } catch {
      results.innerHTML = '<li class="muted">Search needs an internet connection</li>';
    }
  };
  $('q').addEventListener('input', () => { if (!$('q').value) hideResults(); });

  // ---------- my location ----------
  let meMarker = null;
  $('locBtn').onclick = () => {
    if (!navigator.geolocation) return toast('Location not available');
    toast('Finding you…');
    navigator.geolocation.getCurrentPosition((p) => {
      const ll = [p.coords.latitude, p.coords.longitude];
      if (meMarker) meMarker.setLatLng(ll);
      else meMarker = L.marker(ll, { icon: L.divIcon({ className: '', html: '<div class="me"></div>', iconSize: [16, 16], iconAnchor: [8, 8] }), interactive: false }).addTo(map);
      map.setView(ll, Math.max(map.getZoom(), 13));
      if (current && current._timeTo) current._timeTo(true);
    }, () => toast('Could not get your location'), { enableHighAccuracy: true, timeout: 15000 });
  };

  // ---------- toast ----------
  let toastTimer;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 1800);
  }

  drawSaved();

  // ---------- offline / install ----------
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
