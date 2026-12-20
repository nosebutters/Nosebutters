/* Tura: map, search and saved spots. Everything is stored on this device. */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const STORE = 'tura.spots.v1';
  const VIEW = 'tura.view.v1';

  // ---------- map ----------
  const layers = {
    Topo: L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
      maxZoom: 17, subdomains: 'abc',
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, <a href="https://opentopomap.org">OpenTopoMap</a>'
    }),
    Ski: L.layerGroup([
      L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', { maxZoom: 17, subdomains: 'abc' }),
      L.tileLayer('https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png', {
        maxZoom: 18, attribution: '© OpenStreetMap, OpenTopoMap, <a href="https://www.opensnowmap.org">OpenSnowMap</a>'
      })
    ]),
    Photo: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 18, attribution: 'Imagery © Esri'
    })
  };
  const order = Object.keys(layers);

  const saved = JSON.parse(localStorage.getItem(VIEW) || 'null');
  const map = L.map('map', { zoomControl: false, attributionControl: true })
    // Default view: Romanian Carpathians.
    .setView(saved ? [saved.lat, saved.lng] : [45.6, 24.9], saved ? saved.z : 7);
  let layerName = (saved && layers[saved.layer]) ? saved.layer : 'Topo';
  layers[layerName].addTo(map);
  $('layerBtn').textContent = layerName;

  const rememberView = () => {
    const c = map.getCenter();
    localStorage.setItem(VIEW, JSON.stringify({ lat: c.lat, lng: c.lng, z: map.getZoom(), layer: layerName }));
  };
  map.on('moveend', rememberView);

  $('layerBtn').onclick = () => {
    map.removeLayer(layers[layerName]);
    layerName = order[(order.indexOf(layerName) + 1) % order.length];
    layers[layerName].addTo(map);
    $('layerBtn').textContent = layerName;
    rememberView();
  };

  // Hide the map buttons while a panel covers the bottom of the screen.
  const syncCtl = () => { $('mapCtl').hidden = !($('sheet').hidden && $('list').hidden); };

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
    $('driveLink').href = `https://www.google.com/maps/dir/?api=1&destination=${spot.lat},${spot.lng}&travelmode=driving`;
    $('sheet').hidden = false;
    syncCtl();

    if (spot.alt == null) {
      fetchAltitude(spot.lat, spot.lng).then((alt) => {
        if (current !== spot) return;
        spot.alt = alt;
        $('spotAlt').textContent = alt != null ? `${alt} m` : '–';
        if (isSaved) persist();
      });
    }
  }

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
