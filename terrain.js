/* Colour keys for the terrain layers, and "tap the map": height, steepness and which way the slope faces. */
(() => {
  'use strict';
  const T = window.Tura, G = window.TuraTerrain; if (!T || !G) return;
  const { map, el, ico } = T, line = Icons.line;
  const WHEN = new Intl.DateTimeFormat('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' });

  // ---------- colour keys, one row for each layer that is on ----------
  const key = el('div', 'mapKey'); key.hidden = true; document.body.append(key);
  const chips = (list) => { const r = el('div', 'kRow'); list.forEach(([c, t]) => { const s = el('span'), i = el('i'); i.style.background = c; s.append(i, el('span', '', t)); r.append(s); }); return r; };
  let turn = 0;
  async function drawKey() {
    const on = T.overlayIds(), my = ++turn, box = [];
    if (on.includes('snow')) {
      box.push(chips([['#4FB0FF', 'Snow seen in the last 3 days'], ['#A9DBFF', '4–7 days ago']]), el('small', '', 'No colour: no snow, or clouds in the way. Rough, about 400 m.'));
    }
    if (on.includes('slope')) box.push(chips([['#f5e400', '30°'], ['#ff9900', '35°'], ['#ff2d2d', '40°'], ['#a020f0', '45°+']]));
    if (on.includes('aspect')) box.push(chips([['#2563EB', 'North'], ['#16A34A', 'East'], ['#F57C00', 'South'], ['#9333EA', 'West']]));
    if (on.includes('today')) {
      const c = map.getCenter(); let r = null, bad = false;
      if (map.getZoom() >= 11) try { r = await G.reportAt(c.lat, c.lng); } catch { bad = true; }
      if (my !== turn) return;
      const named = r && r.rules && r.rules.length;
      box.push(chips([...(named ? [['#E11D48', "Steep and named in today's report"]] : []), ['#78829A', named ? 'Other steep slopes' : 'Steep slopes, 30° or more']]));
      const a = r && r.a;
      box.push(el('small', '', map.getZoom() < 11 ? 'Zoom in to see it.' : bad ? "Couldn't load the avalanche report" : !r || !r.rules ? 'No valid report here: only steepness is shown.'
        : !named ? 'The report here names no slopes: only steepness is shown.' : `${a.region} · level ${a.level}${a.until ? ` · valid until ${WHEN.format(new Date(a.until))}` : ''}`));
      box.push(el('small', '', 'Grey is not a sign of safe ground. Small cliffs and gullies can be missing.'));
    } else if (map.getZoom() < 11 && (on.includes('slope') || on.includes('aspect'))) box.push(el('small', '', 'Zoom in to see it.'));
    key.textContent = ''; key.append(...box); key.hidden = !box.length;
  }
  document.addEventListener('tura:overlays', drawKey);
  let wait = 0;
  map.on('moveend', () => { if (key.hidden) return; clearTimeout(wait); wait = setTimeout(drawKey, 250); });
  drawKey();
  // A new report may be out: look again now and then.
  setInterval(() => { if (T.overlayIds().includes('today') && !document.hidden) { G.today.redraw(); drawKey(); } }, 30 * 60e3);

  // ---------- tap for terrain facts ----------
  const SIDE = { N: 'Faces north', NE: 'Faces north-east', E: 'Faces east', SE: 'Faces south-east', S: 'Faces south', SW: 'Faces south-west', W: 'Faces west', NW: 'Faces north-west' };
  const pop = L.popup({ className: 'factPop', closeButton: true, maxWidth: 270, minWidth: 210, autoPanPaddingTopLeft: [16, 140], autoPanPaddingBottomRight: [16, 40] });
  let asked = 0;
  async function facts(at, note) {
    const my = ++asked, box = el('div', 'gFacts');
    box.append(el('small', 'muted', 'Getting heights…'));
    pop.setLatLng(at).setContent(box).openOn(map);
    let p, r = null;
    try { p = await G.pointAt(at.lat, at.lng); } catch { if (my === asked) { box.textContent = ''; box.append(el('small', 'muted', 'No terrain data without a signal here.')); } return; }
    if (my !== asked) return;
    const cell = (icon, big, small) => { const c = el('div', 'fCell'); c.append(ico(icon, 'fi'), el('b', '', big), el('small', '', small)); return c; };
    const grid = el('div', 'fGrid'), arrow = `<svg viewBox="0 0 24 24"><g transform="rotate(${Math.round(p.face)} 12 12)" fill="none" stroke="#0E9488" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V4M6.5 9.5 12 4l5.5 5.5"/></g></svg>`;
    grid.append(cell(line.peak(), `${p.height} m`, 'Height'), cell(line.steep(), `${p.deg}°`, p.deg >= 30 ? 'Avalanche steep' : 'Steepness'),
      cell(p.dir ? arrow : line.length(), p.dir || '–', p.dir ? SIDE[p.dir] : 'Nearly flat'));
    const av = el('p', 'fAvy'); av.hidden = true;
    const more = el('button', 'fMore', 'Full conditions here ›'); more.type = 'button';
    more.onclick = () => { map.closePopup(pop); T.openSpot({ id: crypto.randomUUID(), lat: at.lat, lng: at.lng, name: '', notes: '', alt: p.height }); };
    box.textContent = ''; box.append(grid, av); if (note) box.append(el('small', 'muted', note)); box.append(more);
    if (window.TuraReports) { const rep = el('button', 'fMore', 'Report a danger here ›'); rep.type = 'button'; rep.onclick = () => TuraReports.start(at); box.append(rep); }
    pop.update();
    if (p.deg < 30) return;
    try { r = await G.reportAt(at.lat, at.lng); } catch { return; }
    if (my !== asked || !r || !r.rules) return;
    const d = G.DIRS.indexOf(p.dir), hit = [...new Set(r.rules.filter((x) => p.height >= x.lo && p.height <= x.hi && x.on[d]).map((x) => x.name))];
    if (!hit.length) return;
    av.append(ico(line.size(), 'fi'), el('span', '', `Named in today's report: ${hit.join(', ').toLowerCase()}`)); av.hidden = false; pop.update();
  }
  // Closing a card with a tap on the map, or a double tap to zoom, is not a question about the ground.
  let covered = false, timer = 0, twice = 0;
  const phone = matchMedia('(max-width: 1023px)');
  map.getContainer().addEventListener('pointerdown', () => { covered = phone.matches && ['sheet', 'list'].some((i) => !document.getElementById(i).hidden); }, true);
  map.on('dblclick', () => { clearTimeout(timer); twice = Date.now(); });
  map.on('click', (e) => {
    clearTimeout(timer);
    if (T.busy || T.noPin || covered || map.getZoom() < 11 || T.mode() === 'hike') return; // on foot, a tap looks for a trail first
    const st = window.TuraRoute && window.TuraRoute.state(); if (st && st.editing) return;
    timer = setTimeout(() => facts(e.latlng), 260);
  });
  map.on('zoomstart', () => clearTimeout(timer));
  document.addEventListener('tura:spot', () => map.closePopup(pop));
  document.addEventListener('tura:routeopen', () => map.closePopup(pop));
  // On foot, called once the search for a trail came back empty.
  T.facts = (at, note) => { if (!covered && Date.now() - twice > 4000) facts(at, note); };
})();
