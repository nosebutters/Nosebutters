/* Hiking extras: dangers box on the spot card, and "click a marked trail to make a route". */
(() => {
  const T = window.Tura; if (!T) return;
  const { map, el } = T;
  const $ = (id) => document.getElementById(id);

  // ---------- dangers for hikers ----------
  // Its own section at the bottom of the card, just above the notes.
  const box = el('div', 'sec hikeBox'); box.id = 'hikeBox'; box.hidden = true;
  $('sheet').append(box);
  // Then the trip log, and the notes last of all.
  if ($('tripsBox')) $('sheet').append($('tripsBox'));
  $('sheet').append($('spotNotes').closest('.sec'));
  let last = null, lastAv = null;
  const hhmm = (t) => t.slice(11, 16);

  function dangers(w, spot) {
    const out = [];   // [severity 1-3, title, detail]
    const hrs = w.hours || [];
    const storm = hrs.find((h) => h.code >= 95);
    if (storm) {
      const inH = Math.max(0, Math.round((new Date(storm.time) - Date.now()) / 3600e3));
      out.push([3, inH <= 1 ? 'Thunderstorm now or within the hour' : `Thunderstorm expected around ${hhmm(storm.time)}`,
        inH <= 1 ? 'Get off ridges and summits, keep away from cables and lone trees.' : `About ${inH} h from now. Plan to be below the ridge before then.`]);
    } else if (w.days && w.days[1] && w.days[1].code >= 95) out.push([1, 'Thunderstorms tomorrow', 'Start early and be off the high ground by early afternoon.']);
    const wet = hrs.slice(0, 12).reduce((a, h) => a + (h.rain || 0), 0);
    const pour = hrs.slice(0, 12).find((h) => (h.rain || 0) >= 4);
    if (pour) out.push([2, `Heavy rain or snow around ${hhmm(pour.time)}`, `${Math.round(wet)} mm in the next 12 hours. Streams rise fast, paths get slippery.`]);
    else if (wet >= 10) out.push([1, 'A wet day', `${Math.round(wet)} mm in the next 12 hours.`]);
    const gust = Math.max(0, ...hrs.slice(0, 12).map((h) => h.gust || 0));
    if (gust >= 70) out.push([3, `Storm gusts up to ${Math.round(gust)} km/h`, 'Exposed ridges are dangerous in this wind.']);
    else if (gust >= 50) out.push([2, `Strong gusts up to ${Math.round(gust)} km/h`, 'Hard going on ridges and summits.']);
    if (w.feels != null && w.feels <= -15) out.push([2, `Feels like ${Math.round(w.feels)}°`, 'Frostbite risk on bare skin. Cover face and hands.']);
    else if (w.feels != null && w.feels <= -8) out.push([1, `Feels like ${Math.round(w.feels)}°`, 'Take a warm layer, gloves and a hat.']);
    if (w.temp >= 28) out.push([2, `Hot: ${Math.round(w.temp)}°`, 'Carry extra water, rest in the shade at midday.']);
    if (w.uv != null && w.uv >= 6) out.push([1, `Strong sun, UV ${Math.round(w.uv)}`, 'Sun cream, hat and sunglasses.']);
    if (w.visibility != null && w.visibility < 1000) out.push([2, 'Fog, you can see under 1 km', 'Easy to lose the path. Keep to the markings.']);
    const alt = (spot && spot.alt) || w.elevation || 0;
    if (w.snowDepth != null && w.snowDepth >= 0.1) out.push([2, `Snow on the ground, about ${Math.round(w.snowDepth * 100)} cm`, 'Markings can be buried. Winter boots, gaiters, maybe spikes or snowshoes.']);
    else if (w.snowLine != null && alt && w.snowLine < alt && w.temp <= 1) out.push([1, 'Ice possible on the path', `Freezing above about ${Math.round(w.frz)} m.`]);
    if (w.sun && w.sun.set) {
      const left = (new Date(w.sun.set) - Date.now()) / 3600e3;
      if (left > 0 && left < 3) out.push([left < 1.5 ? 2 : 1, `Dark in ${left < 1 ? Math.round(left * 60) + ' min' : left.toFixed(1) + ' h'}`, `Sunset at ${hhmm(w.sun.set)}. Have a head torch.`]);
    }
    return out.sort((a, b) => b[0] - a[0]);
  }

  // Bears: there is no public live feed of sightings, so this is the season, the standing advice and a news search.
  function bears(spot) {
    const inCarp = spot.lat > 44.5 && spot.lat < 48.3 && spot.lng > 21.5 && spot.lng < 27.5;
    if (!inCarp) return null;
    const m = new Date().getMonth() + 1;
    const season = m >= 12 || m <= 2 ? ['Low', 'Most bears are in their dens, but some stay active in mild winters.']
      : m >= 8 && m <= 10 ? ['High', 'Bears feed all day before winter and come to berry patches, orchards and bins.']
        : m >= 5 && m <= 7 ? ['Raised', 'Mothers with cubs are about. Never get between them.']
          : ['Medium', 'Bears are active, mostly at dawn and dusk.'];
    const place = (spot.name || '').split('·')[0].trim();
    const q = encodeURIComponent(`urs ${place || 'munte'} turiști`);
    return { level: season[0], text: season[1], news: `https://news.google.com/search?q=${q}&hl=ro&gl=RO&ceid=RO:ro` };
  }

  // Ski touring has its own list: avalanche, loaded slopes, wet snow, wind, whiteout.
  function skiDangers(w, spot) {
    const out = [], a = lastAv, sk = window.TuraSki && window.TuraSki.spot === spot ? window.TuraSki.r : null;
    const hrs = w.hours || [];
    if (a && a.kind === 'rating') {
      if (a.level >= 4) out.push([3, `Avalanche danger ${a.level}: ${a.levelName}`, 'Stay off and away from steep slopes. Natural avalanches are likely.']);
      else if (a.level === 3) out.push([3, 'Avalanche danger 3: considerable', 'Most accidents happen at this level. Keep to slopes under 30° and away from run-out zones.']);
      else if (a.level === 2) out.push([1, 'Avalanche danger 2: moderate', 'Careful on steep slopes in the aspects and heights named in the bulletin.']);
      if (a.tendency === 'increasing') out.push([2, 'Avalanche danger rising tomorrow', 'Conditions are getting worse, not better.']);
    } else out.push([1, 'No avalanche bulletin for this area', 'You have to judge the snowpack yourself.']);
    if (sk) {
      if (sk.loaded.length) out.push([2, `Fresh wind slabs on ${sk.loaded.join(', ')} slopes`, 'The wind of the last 48 hours loaded these faces. Watch for cracks and hollow sounds.']);
      if (/Wet/.test(sk.q[0])) out.push([3, 'Wet snow, no overnight freeze', 'Wet slides become likely as the day warms. Finish early, avoid steep sunny slopes.']);
      else if (/crust|corn/i.test(sk.q[0])) out.push([1, 'Hard, icy snow in the morning', 'A slip on a steep frozen slope is hard to stop. Ski crampons help.']);
      if (sk.gust48 >= 50) out.push([1, 'Cornices on the ridges', 'Recent strong wind built overhangs. Stay well back from ridge edges.']);
      if (sk.s24 >= 20) out.push([3, `${Math.round(sk.s24)} cm of new snow in 24 hours`, 'The new snow has not bonded yet. Avoid steep slopes for a day or two.']);
    }
    const gust = Math.max(0, ...hrs.slice(0, 12).map((h) => h.gust || 0));
    if (gust >= 70) out.push([3, `Storm gusts up to ${Math.round(gust)} km/h`, 'Ridges and summits are dangerous. Snow is being moved fast.']);
    else if (gust >= 50) out.push([2, `Strong gusts up to ${Math.round(gust)} km/h`, 'Hard going on ridges. New wind slabs are forming.']);
    const snowing = hrs.slice(0, 8).reduce((s, h) => s + (h.snow || 0), 0);
    if ((w.visibility != null && w.visibility < 1000) || snowing >= 5) out.push([2, 'Whiteout likely', 'Flat light and poor visibility. Hard to read the slope or find the way down.']);
    if (w.feels != null && w.feels <= -18) out.push([2, `Feels like ${Math.round(w.feels)}°`, 'Frostbite risk on bare skin within minutes. Cover face and hands.']);
    if (w.snowDepth != null && w.snowDepth < 0.3) out.push([1, `Thin snow cover, about ${Math.round(w.snowDepth * 100)} cm`, 'Rocks and dwarf pine just under the surface, especially on the way down.']);
    const storm = hrs.find((h) => h.code >= 95);
    if (storm) out.push([3, `Thunderstorm expected around ${hhmm(storm.time)}`, 'Be off ridges and summits before then.']);
    if (w.sun && w.sun.set) { const left = (new Date(w.sun.set) - Date.now()) / 3600e3; if (left > 0 && left < 2.5) out.push([left < 1.5 ? 2 : 1, `Dark in ${left < 1 ? Math.round(left * 60) + ' min' : left.toFixed(1) + ' h'}`, `Sunset at ${hhmm(w.sun.set)}. Have a head torch.`]); }
    return out.sort((x, y) => y[0] - x[0]);
  }

  function draw() {
    const on = !!last;
    box.hidden = !on; if (!on) return;
    const hike = T.mode() === 'hike';
    box.textContent = '';
    const head = el('div', 'secHead'); head.append(el('h4', '', hike ? 'Dangers for hikers' : 'Dangers for ski touring')); box.append(head);
    const list = hike ? dangers(last.w, last.spot) : skiDangers(last.w, last.spot);
    // What other people reported nearby comes first.
    if (window.TuraReports) list.unshift(...TuraReports.near(last.spot.lat, last.spot.lng));
    T.topDanger = { spot: last.spot, list }; document.dispatchEvent(new CustomEvent('tura:dangers'));
    if (!list.length) box.append(el('p', 'hikeOk', 'Nothing notable in the next 12 hours.'));
    list.forEach(([sev, title, text, note]) => {
      const r = el('div', `hikeRow s${sev}`); r.append(el('i', 'hikeDot'), el('b', '', title), el('span', '', text)); if (note) r.append(el('span', '', note)); box.append(r);
    });
    const b = hike ? bears(last.spot) : null;
    if (b) {
      const r = el('div', 'hikeRow bear'); r.append(el('i', 'hikeDot'), el('b', '', `Bear country · ${b.level.toLowerCase()} activity this month`),
        el('span', '', `${b.text} Make noise, hike in a group, keep food packed away. If you see one, back away slowly and call 112.`));
      const a = el('a', 'link', 'Recent bear news near here ›'); a.href = b.news; a.target = '_blank'; a.rel = 'noopener';
      r.append(a); box.append(r);
    }
    const w = el('a', 'link hikeWarn', 'Official weather warnings (Meteo Romania) ›'); w.href = 'https://www.meteoromania.ro/avertizari/'; w.target = '_blank'; w.rel = 'noopener';
    box.append(w);
  }
  document.addEventListener('tura:spot', () => { last = null; lastAv = null; box.hidden = true; });
  document.addEventListener('tura:weather', (e) => { last = e.detail; draw(); });
  document.addEventListener('tura:avalanche', (e) => { lastAv = e.detail.a; draw(); });
  document.addEventListener('tura:skiday', draw);
  if (T.lastW && T.current() === T.lastW.spot) { last = T.lastW; if (T.lastA && T.lastA.spot === last.spot) lastAv = T.lastA.a; draw(); }
  document.addEventListener('tura:mode', draw);
  document.addEventListener('tura:reports', draw);

  // ---------- click a marked trail to make a route from it ----------
  const d2 = (a, b) => map.distance(a, b);
  function stitch(ways, click) {
    // Start from the piece nearest the click, then keep joining pieces end to end.
    const near = (w) => Math.min(...w.map((p) => d2(p, click)));
    const rest = ways.slice().sort((a, b) => near(a) - near(b));
    let chain = rest.shift().slice();
    let grew = true;
    while (grew && rest.length) {
      grew = false;
      for (let i = 0; i < rest.length; i++) {
        const w = rest[i], a = chain[0], z = chain[chain.length - 1], w0 = w[0], w1 = w[w.length - 1];
        if (d2(z, w0) < 25) chain = chain.concat(w.slice(1));
        else if (d2(z, w1) < 25) chain = chain.concat(w.slice().reverse().slice(1));
        else if (d2(a, w1) < 25) chain = w.slice(0, -1).concat(chain);
        else if (d2(a, w0) < 25) chain = w.slice().reverse().slice(0, -1).concat(chain);
        else continue;
        rest.splice(i, 1); grew = true; break;
      }
    }
    return chain;
  }
  let busy = false;
  async function trailAt(latlng) {
    if (busy) return; busy = true;
    try {
      const r = Math.max(25, Math.round(12 * 40075016 * Math.cos(latlng.lat * Math.PI / 180) / (256 * 2 ** map.getZoom())));   // about 12 px
      const q = `[out:json][timeout:20];way(around:${r},${latlng.lat.toFixed(5)},${latlng.lng.toFixed(5)})[highway];rel(bw)[route~"^(hiking|foot)$"];out geom 3;`;
      T.toast('Looking for a marked trail here…');
      const j = await window.overpass(q);
      const rels = (j.elements || []).filter((e) => e.type === 'relation');
      if (!rels.length) { if (T.busy) return; return T.facts(latlng, 'No marked trail right there. Zoom in and click on the coloured line.'); }
      if (T.busy) return;
      // Prefer local trails over very long ones (E8, Via Transilvanica...).
      const built = rels.map((rel) => {
        const ways = rel.members.filter((m) => m.type === 'way' && m.geometry && m.geometry.length > 1).map((m) => m.geometry.map((g) => [g.lat, g.lon]));
        if (!ways.length) return null;
        let pts = stitch(ways, [latlng.lat, latlng.lng]);
        if (pts.length > 1500) { const k = pts.length / 1500, t = []; for (let i = 0; i < 1500; i++) t.push(pts[Math.floor(i * k)]); t.push(pts[pts.length - 1]); pts = t; }
        const tg = rel.tags || {};
        return { pts, name: tg.name || [tg.from, tg.to].filter(Boolean).join(' – ') || tg.ref || 'Marked trail', sym: tg['osmc:symbol'] || '' };
      }).filter(Boolean).sort((a, b) => a.pts.length - b.pts.length);
      if (!built.length) return;
      const pick = built[0];
      const COL = { red: 'Red', blue: 'Blue', yellow: 'Yellow', green: 'Green' }, SH = { stripe: 'stripe', bar: 'stripe', cross: 'cross', triangle: 'triangle', dot: 'dot', circle: 'circle' };
      const m = pick.sym.match(/^(\w+):\w*:(\w+?)_(\w+)/);
      const mark = m && COL[m[2]] && SH[m[3]] ? `${COL[m[2]]} ${SH[m[3]]} · ` : '';
      window.TuraRoute.open({ id: crypto.randomUUID(), name: (mark + pick.name).slice(0, 80), pts: pick.pts, ele: null, saved: false });
      T.toast(built.length > 1 ? `Trail loaded. ${built.length - 1} more pass here, click again nearby for another.` : 'Trail loaded as a route. Press Save to keep it.');
    } catch (e) { if (!T.busy) T.facts(latlng); /* no connection for trails: the ground is still worth a look */ } finally { busy = false; }
  }
  map.on('click', (e) => {
    if (T.mode() !== 'hike' || T.busy || map.getZoom() < 12) return;
    const st = window.TuraRoute && window.TuraRoute.state();
    if (st && st.editing) return;
    trailAt(e.latlng);
  });
})();
