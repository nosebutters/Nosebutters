/* Smoother flat map: the mouse wheel zooms continuously instead of jumping a level at a time, and a coarse copy
   of the base map lies underneath, so there is always something to see while the sharp pieces arrive. */
(() => {
  'use strict';
  const T = window.Tura; if (!T) return;
  const map = T.map, node = map.getContainer();

  // ---------- coarse maps underneath: two levels further out for sharpness, four for fast zooming out. A handful of pieces each ----------
  const unders = new Map();
  const isBase = (l) => Object.values(T.bases()).some((b) => b.layer === l);
  const picture = (l) => (l instanceof L.TileLayer ? l : l.getLayers().find((x) => x instanceof L.TileLayer));
  function under(l, on) {
    if (!isBase(l)) return;
    if (!on) { const u = unders.get(l); if (u) u.remove(); return; }
    if (!unders.has(l)) {
      const src = picture(l); if (!src) return;
      const { attribution, className, ...o } = src.options;
      const top = o.maxNativeZoom || o.maxZoom;
      unders.set(l, L.layerGroup([4, 2].map((k, i) => L.tileLayer(src._url, { ...o, tileSize: 256 * 2 ** k, zoomOffset: -k, minZoom: k, maxNativeZoom: top, keepBuffer: 1, zIndex: i - 2 }))));
    }
    unders.get(l).addTo(map);
  }
  map.on('layeradd', (e) => under(e.layer, true));
  map.on('layerremove', (e) => under(e.layer, false));
  under(T.base().layer, true);

  // ---------- wheel and trackpad ----------
  let goal = 0, spot = null, off = null, raf = 0, tiles = 0, last = 0;
  const clampZ = (z) => Math.min(map.getMaxZoom(), Math.max(Math.max(2, map.getMinZoom()), z));
  const centre = (z) => map.unproject(map.project(spot, z).subtract(off), z);
  function finish() {
    if (!raf) return;
    cancelAnimationFrame(raf); raf = 0; node.classList.remove('gliding');
    map._move(map.getCenter(), map.getZoom()); map._moveEnd(true);
  }
  function step(now) {
    const dt = Math.min(50, now - last || 16); last = now;
    const z = map.getZoom(), left = goal - z;
    if (Math.abs(left) < 0.004) return finish();
    const nz = z + left * (1 - Math.exp(-dt / 70));
    // Usually only stretch what is on screen; fetch the next level after a whole level of zooming.
    const far = Math.abs(nz - tiles) >= 1; if (far) tiles = nz;
    map._move(centre(nz), nz, far ? undefined : { pinch: true });
    raf = requestAnimationFrame(step);
  }
  node.addEventListener('wheel', (e) => {
    if (e.target.closest('.leaflet-control')) return;
    e.preventDefault();
    if (map._animatingZoom) return;
    // A trackpad pinch arrives as a wheel turn with ctrl held, in much smaller steps.
    const d = L.DomEvent.getWheelDelta(e) * (e.ctrlKey ? 0.02 : 0.006);
    if (!raf) { map._stop(); goal = map.getZoom(); tiles = goal; last = 0; map._moveStart(true, false); node.classList.add('gliding'); }
    goal = clampZ(goal + Math.max(-1.5, Math.min(1.5, d)));
    const at = map.mouseEventToContainerPoint(e);
    spot = map.containerPointToLatLng(at); off = at.subtract(map.getSize().divideBy(2));
    if (!raf) raf = requestAnimationFrame(step);
  }, { passive: false });
  node.addEventListener('pointerdown', finish, true);
})();
