/* 3D view: the same map draped over the real terrain. Tilt and turn it with
   the right mouse button (or two fingers); the compass always points north. */
(() => {
  'use strict';
  const T = window.Tura; if (!T) return;
  const { map, el, toast } = T;
  const $ = (id) => document.getElementById(id);
  const KEY = (window.TURA_CONFIG || {}).MAPY_KEY;
  let gl = null, box = null, markers = [], repMarkers = [], ready = false;

  const load = () => new Promise((res, rej) => {
    if (window.maplibregl) return res();
    const css = el('link'); css.rel = 'stylesheet'; css.href = 'vendor/maplibre-gl.css'; document.head.append(css);
    const s = el('script'); s.src = 'vendor/maplibre-gl.js'; s.onload = res; s.onerror = rej; document.head.append(s);
  });

  function style() {
    const sat = T.base().id === 'satellite';
    const tiles = sat ? ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}']
      : KEY ? [`https://api.mapy.com/v1/maptiles/outdoor/256/{z}/{x}/{y}?apikey=${encodeURIComponent(KEY)}`]
        : ['https://a.tile.opentopomap.org/{z}/{x}/{y}.png'];
    const attribution = sat ? 'Imagery © Esri' : KEY ? '<a href="https://api.mapy.com/copyright" target="_blank" rel="noopener">© Seznam.cz a.s. and others</a>'
      : '© OpenStreetMap, OpenTopoMap';
    const lite = matchMedia('(pointer: coarse), (max-width: 800px)').matches; // phones: less detail, smoother
    const dem = { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: lite ? 12 : 14, encoding: 'terrarium', attribution: 'Terrain: Mapzen, AWS' };
    return {
      version: 8,
      sources: { base: { type: 'raster', tiles, tileSize: 256, maxzoom: 17, attribution }, dem,
        trails: { type: 'raster', tiles: ['https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png'], tileSize: 256, minzoom: 12, maxzoom: 17, attribution: '<a href="https://hiking.waymarkedtrails.org" target="_blank" rel="noopener">Waymarked Trails</a>' },
        ski: { type: 'raster', tiles: ['https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png'], tileSize: 256, minzoom: 12, maxzoom: 17, attribution: '<a href="https://www.opensnowmap.org" target="_blank" rel="noopener">OpenSnowMap</a>' }, ...(lite ? {} : { dem2: dem }) },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#dfe8f0' } },
        { id: 'base', type: 'raster', source: 'base' },
        ...(lite ? [] : [{ id: 'shade', type: 'hillshade', source: 'dem2', paint: { 'hillshade-exaggeration': 0.25, 'hillshade-shadow-color': '#0f2a44' } }]),
        // The same overlays as on the flat map, draped over the terrain.
        { id: 'ski', type: 'raster', source: 'ski', minzoom: 11.5, layout: { visibility: T.overlayIds().includes('ski') ? 'visible' : 'none' } },
        { id: 'trails', type: 'raster', source: 'trails', minzoom: 11.5, paint: { 'raster-opacity': 0.9 }, layout: { visibility: T.overlayIds().includes('trails') ? 'visible' : 'none' } }
      ],
      terrain: { source: 'dem', exaggeration: 1.3 },
      sky: { 'sky-color': '#9cc7ee', 'horizon-color': '#e8f1f8', 'fog-color': '#e8f1f8', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.2 }
    };
  }

  document.addEventListener('tura:overlays', () => {
    if (!gl) return;
    try { ['ski', 'trails'].forEach((k) => { if (gl.getLayer(k)) gl.setLayoutProperty(k, 'visibility', T.overlayIds().includes(k) ? 'visible' : 'none'); }); } catch (e) { /* style still loading */ }
  });

  function drawMarkers() {
    markers.forEach((m) => m.remove()); markers = [];
    T.spots().forEach((s) => {
      const d = el('div', 'pin saved'); d.title = s.name; d.style.cursor = 'pointer';
      d.onclick = (e) => { e.stopPropagation(); T.openSpot(s); };
      markers.push(new maplibregl.Marker({ element: d }).setLngLat([s.lng, s.lat]).addTo(gl));
    });
    const c = T.current();
    if (c && !T.spots().some((s) => s.id === c.id)) markers.push(new maplibregl.Marker({ element: el('div', 'pin temp') }).setLngLat([c.lng, c.lat]).addTo(gl));
  }

  // Routes in 3D: the open route (with its steep parts) and the saved ones, laid on the terrain.
  const line = (pts, props) => ({ type: 'Feature', properties: props || {}, geometry: { type: 'LineString', coordinates: pts.map((p) => [p[1], p[0]]) } });
  function drawRoutes() {
    if (!gl || !ready || !window.TuraRoute) return;
    const st = TuraRoute.state();
    const cur = st.route && st.route.pts.length ? st.route.pts : [];
    const data = {
      r3saved: { type: 'FeatureCollection', features: TuraRoute.routes().filter((r) => !st.route || r.id !== st.route.id).map((r) => line(r.pts)) },
      r3cur: { type: 'FeatureCollection', features: cur.length > 1 ? [line(cur)] : [] },
      r3steep: { type: 'FeatureCollection', features: st.steep.map((s) => line(s.pts, { col: s.col })) },
      r3pts: { type: 'FeatureCollection', features: st.editing ? cur.map((p) => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [p[1], p[0]] } })) : [] }
    };
    Object.entries(data).forEach(([id, d]) => {
      if (gl.getSource(id)) return gl.getSource(id).setData(d);
      gl.addSource(id, { type: 'geojson', data: d });
      const round = { 'line-cap': 'round', 'line-join': 'round' };
      if (id === 'r3saved') gl.addLayer({ id, type: 'line', source: id, layout: round, paint: { 'line-color': '#1E7FD6', 'line-width': 3, 'line-dasharray': [2, 2] } });
      if (id === 'r3cur') gl.addLayer({ id, type: 'line', source: id, layout: round, paint: { 'line-color': '#0f2a44', 'line-width': 4 } });
      if (id === 'r3steep') gl.addLayer({ id, type: 'line', source: id, layout: round, paint: { 'line-color': ['get', 'col'], 'line-width': 7 } });
      if (id === 'r3pts') gl.addLayer({ id, type: 'circle', source: id, paint: { 'circle-radius': 5, 'circle-color': '#fff', 'circle-stroke-color': '#0f2a44', 'circle-stroke-width': 2 } });
    });
    gl.getCanvas().style.cursor = st.editing ? 'crosshair' : '';
  }
  document.addEventListener('tura:route', drawRoutes);
  document.addEventListener('tura:routeopen', () => {
    if (!gl) return;
    const pts = TuraRoute.state().route.pts;
    const b = pts.reduce((bb, p) => bb.extend([p[1], p[0]]), new maplibregl.LngLatBounds([pts[0][1], pts[0][0]], [pts[0][1], pts[0][0]]));
    gl.fitBounds(b, { padding: 80, pitch: 55, duration: 800 });
  });

  async function open(opts) {
    try { await load(); } catch { return toast('3D needs an internet connection'); }
    if (!box) {
      box = el('div'); box.id = 'view3d';
      const hint = el('div', 'hint3d', 'Drag to move · right-drag or two fingers to tilt and turn');
      box.append(el('div', 'gl'), hint);
      if (KEY) { const a = el('a', 'mapyLogo3d'); a.href = 'https://mapy.com/'; a.target = '_blank'; a.rel = 'noopener'; const i = el('img'); i.src = 'https://api.mapy.com/img/api/logo.svg'; i.alt = 'Mapy.com'; a.append(i); box.append(a); }
      document.body.append(box);
      setTimeout(() => hint.remove(), 6000);
    }
    box.hidden = false; document.body.classList.add('is3d');
    btn.textContent = '2D'; btn.title = 'Back to the flat map';
    const c = map.getCenter();
    if (gl) { gl.remove(); gl = null; }
    try {
      gl = new maplibregl.Map({ container: box.querySelector('.gl'), style: style(), center: [c.lng, c.lat], zoom: Math.max(9, map.getZoom() - 1), pitch: opts && opts.pitch != null ? opts.pitch : 62, bearing: 0, maxPitch: 80, attributionControl: { compact: true },
        pixelRatio: Math.min(window.devicePixelRatio || 1, matchMedia('(pointer: coarse), (max-width: 800px)').matches ? 1.25 : 2), maxTileCacheSize: 120 });
    } catch { box.hidden = true; document.body.classList.remove('is3d'); btn.textContent = '3D'; gl = null; return toast('3D is not supported on this device'); }
    gl.addControl(new maplibregl.NavigationControl({ visualizePitch: true, showZoom: true, showCompass: true }), 'top-right');
    ready = false;
    gl.on('load', () => { ready = true; drawMarkers(); drawRoutes(); drawReports(); });
    gl.on('click', (e) => {
      if (window.TuraReports && TuraReports.tap(L.latLng(e.lngLat.lat, e.lngLat.lng))) return;
      if (window.TuraRoute && TuraRoute.state().editing) return TuraRoute.addPoint(e.lngLat.lat, e.lngLat.lng);
      if (T.busy || T.noPin || gl.getZoom() < 10 || gl.isMoving()) return;
      T.facts(L.latLng(e.lngLat.lat, e.lngLat.lng));
    });
    box.oncontextmenu = (e) => e.preventDefault(); // right-drag turns the view
  }
  function close() {
    if (!gl) return;
    const c = gl.getCenter();
    map.setView([c.lat, c.lng], Math.round(gl.getZoom() + 1), { animate: false });
    gl.remove(); gl = null; ready = false;
    box.hidden = true; document.body.classList.remove('is3d');
    btn.textContent = '3D'; btn.title = '3D view';
  }
  // For the parts of the app that put things on the map: they work the same on the flat map and in 3D.
  T.is3d = () => !!gl;
  T.center = () => { const c = gl ? gl.getCenter() : map.getCenter(); return L.latLng(c.lat, c.lng); };
  T.zoom = () => (gl ? gl.getZoom() + 1 : map.getZoom());
  T.goTo = (at, z) => { if (gl) gl.easeTo({ center: [at.lng, at.lat], ...(z ? { zoom: z - 1 } : {}), duration: 700 }); else if (z) map.setView(at, z, { animate: false }); else map.panTo(at); };
  // A small card at a place. place(at, content) opens it, close() shuts it.
  T.bubble = (opts = {}) => {
    const flat = L.popup({ className: 'factPop', maxWidth: 270, minWidth: 210, autoPanPaddingTopLeft: [16, 140], autoPanPaddingBottomRight: [16, 40], offset: [0, opts.lift ? -12 : 7] });
    let deep = null;
    return {
      place(at, content) {
        this.close();
        if (gl) {
          deep = new maplibregl.Popup({ className: 'factPop', maxWidth: '290px', offset: opts.lift ? 18 : 6, focusAfterOpen: false }).setLngLat([at.lng, at.lat]).setDOMContent(content).addTo(gl);
          if (gl.project([at.lng, at.lat]).y < 330) gl.easeTo({ center: [at.lng, at.lat], offset: [0, 60], duration: 500 }); // room for the card
        }
        else flat.setLatLng(at).setContent(content).openOn(map);
      },
      update() { if (!deep) flat.update(); },
      close() { if (deep) { deep.remove(); deep = null; } map.closePopup(flat); }
    };
  };
  // A pin that can be dragged. Returns { at(), move(at), remove(), point() }.
  T.dragPin = (at, node, size, moved) => {
    if (gl) {
      const m = new maplibregl.Marker({ element: node, draggable: true }).setLngLat([at.lng, at.lat]).addTo(gl), g = gl;
      const get = () => { const c = m.getLngLat(); return L.latLng(c.lat, c.lng); };
      m.on('dragend', () => moved(get()));
      return { at: get, move: (a) => m.setLngLat([a.lng, a.lat]), remove: () => m.remove(), point: () => g.project(m.getLngLat()), center: (off) => { if (gl === g) g.easeTo({ center: m.getLngLat(), offset: off, duration: 500 }); } };
    }
    const m = L.marker(at, { draggable: true, icon: L.divIcon({ className: 'repPin', html: node.outerHTML, iconSize: [size, size], iconAnchor: [size / 2, size / 2] }), zIndexOffset: 2000 }).addTo(map);
    m.on('dragend', () => moved(m.getLatLng()));
    return { at: () => m.getLatLng(), move: (a) => m.setLatLng(a), remove: () => m.remove(), point: () => map.latLngToContainerPoint(m.getLatLng()), center: (off) => { const p = map.latLngToContainerPoint(m.getLatLng()), s = map.getSize(); map.panBy([p.x - s.x / 2 - off[0], p.y - s.y / 2 - off[1]]); } };
  };
  function drawReports() {
    repMarkers.forEach((m) => m.remove()); repMarkers = [];
    if (!gl || !window.TuraReports || !T.overlayIds().includes('reports')) return;
    TuraReports.now().forEach((r) => {
      const d = TuraReports.badge(r.k, r.waiting ? 'waiting' : ''); d.style.cursor = 'pointer';
      d.onclick = (e) => { e.stopPropagation(); if (!T.busy) TuraReports.show(r.id); };
      repMarkers.push(new maplibregl.Marker({ element: d }).setLngLat([r.lng, r.lat]).addTo(gl));
    });
  }
  document.addEventListener('tura:reports', drawReports);
  document.addEventListener('tura:overlays', drawReports);
  document.addEventListener('tura:spot', (e) => { if (gl) { drawMarkers(); gl.easeTo({ center: [e.detail.lng, e.detail.lat], duration: 600 }); } });
  document.addEventListener('tura:spots', () => { if (gl) drawMarkers(); });

  const btn = el('button', '', '3D'); btn.type = 'button'; btn.id = 'btn3d'; btn.title = '3D view';
  btn.onclick = (e) => { e.stopPropagation(); if (gl) close(); else open(); };

  // Hold the right mouse button and drag on the flat map: it tips over into 3D
  // and keeps turning with the same drag.
  const mc = map.getContainer();
  let rd = null;
  mc.addEventListener('mousedown', (e) => { if (e.button === 2 && !gl) rd = { x: e.clientX, y: e.clientY, on: false, lx: e.clientX, ly: e.clientY }; });
  window.addEventListener('mousemove', (e) => {
    if (!rd) return;
    if (!(e.buttons & 2)) { rd = null; return; }
    if (!rd.on && Math.hypot(e.clientX - rd.x, e.clientY - rd.y) > 10) {
      rd.on = true; T.noPin = true;
      open({ pitch: 35 });
    }
    if (rd.on && gl) {
      gl.setBearing(gl.getBearing() + (e.clientX - rd.lx) * 0.35);
      gl.setPitch(Math.max(0, Math.min(80, gl.getPitch() - (e.clientY - rd.ly) * 0.3)));
    }
    rd.lx = e.clientX; rd.ly = e.clientY;
  });
  window.addEventListener('mouseup', () => { if (rd && rd.on) setTimeout(() => { T.noPin = false; }, 400); rd = null; });
  window.addEventListener('contextmenu', (e) => { if (T.noPin) e.preventDefault(); }, true);
  $('mapCtl').insertBefore(btn, $('layerBtn'));

  // Flat map: north is always up; a small arrow says so.
  const n = el('div', 'northArrow'); n.title = 'North is up';
  n.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 3l5 16-5-3.5L7 19z" fill="#D64545" stroke="#0f2a44" stroke-width="1.2"/></svg><b>N</b>';
  document.body.append(n);
})();
