/* "Ski day" block on the spot card (ski mode): snow quality, snow history, refreeze, timing,
   ridge wind, loaded slopes, sun on slopes, avalanche trend, kit list and the nearest ski area. */
(() => {
  const T = window.Tura; if (!T) return;
  const { el } = T;
  const $ = (id) => document.getElementById(id);
  const sec = el('div', 'sec'); sec.id = 'skiDay'; sec.hidden = true;
  $('wxBlock').after(sec);

  const I = (col, body) => { const s = el('span', 'si'); s.innerHTML = `<svg viewBox="0 0 24 24"><g fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`; return s; };
  const IC = {
    snow: () => I('var(--snow, #17B1DE)', '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/>'),
    freeze: () => I('#6B5BD6', '<path d="M12 3a4 4 0 0 0 0 8 6 6 0 1 0 6 8"/><path d="M17 3v6M14 6h6"/>'),
    clock: () => I('#E08A00', '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    wind: () => I('#0E9488', '<path d="M3 9h11a3 3 0 1 0-3-3"/><path d="M3 14h15a3 3 0 1 1-3 3"/><path d="M3 19h7"/>'),
    load: () => I('#D64545', '<path d="M2 20 10 7l4 6"/><path d="M14 13c3-1 6 0 8 2v5H2"/><path d="M3 5h6M6 9h4"/>'),
    sun: () => I('#E08A00', '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    trend: () => I('#D64545', '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>'),
    kit: () => I('#2E9E5B', '<path d="M7 8V6a5 5 0 0 1 10 0v2"/><rect x="5" y="8" width="14" height="13" rx="3"/><path d="M9 13h6"/>'),
    lift: () => I('#1E7FD6', '<path d="M2 6l20-3"/><path d="M12 4.5V11"/><rect x="7" y="11" width="10" height="8" rx="2"/><path d="M7 15h10"/>'),
    chart: () => I('#1E7FD6', '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>')
  };
  const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const hm = (t) => (typeof t === 'string' ? t.slice(11, 16) : `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`);
  const AREAS = [['Poiana Brașov', 45.594, 25.553], ['Sinaia', 45.356, 25.515], ['Bușteni (Kalinderu)', 45.409, 25.522], ['Azuga', 45.448, 25.57], ['Predeal', 45.497, 25.58],
    ['Bâlea Lac', 45.604, 24.617], ['Păltiniș', 45.657, 23.93], ['Arena Platoș', 45.66, 23.99], ['Straja', 45.325, 23.23], ['Parâng', 45.38, 23.46], ['Rânca', 45.293, 23.687],
    ['Transalpina Voineasa', 45.42, 23.72], ['Șureanu', 45.585, 23.51], ['Arieșeni (Vârtop)', 46.51, 22.67], ['Muntele Mic', 45.37, 22.47], ['Borșa', 47.615, 24.79],
    ['Cavnic', 47.67, 23.87], ['Șuior', 47.69, 23.78], ['Vatra Dornei', 47.345, 25.35], ['Gura Humorului', 47.55, 25.89], ['Harghita Băi', 46.39, 25.63], ['Durău', 47.0, 25.92], ['Semenic', 45.18, 22.06], ['Mărișel / Buscat', 46.63, 23.27]];
  const km = (a, b) => { const R = 6371, r = Math.PI / 180, dy = (b[0] - a[0]) * r, dx = (b[1] - a[1]) * r * Math.cos(a[0] * r); return R * Math.hypot(dx, dy); };

  const cache = new Map();
  async function load(spot) {
    const key = `${spot.lat.toFixed(2)},${spot.lng.toFixed(2)}`;
    const hit = cache.get(key); if (hit && Date.now() - hit.t < 30 * 60e3) return hit.d;
    const ele = spot.alt ? `&elevation=${Math.round(spot.alt)}` : '';
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${spot.lat.toFixed(4)}&longitude=${spot.lng.toFixed(4)}${ele}`
      + '&current=temperature_2m&hourly=temperature_2m,apparent_temperature,snowfall,precipitation,wind_speed_10m,wind_gusts_10m,wind_direction_10m,cloud_cover,wind_speed_850hPa,wind_speed_700hPa,wind_direction_700hPa,wind_direction_850hPa'
      + '&daily=snowfall_sum,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max&past_days=7&forecast_days=4&timezone=auto';
    const j = await (await fetch(u)).json();
    if (!j.hourly) throw new Error('no data');
    cache.set(key, { t: Date.now(), d: j });
    return j;
  }

  function work(j, spot, av) {
    // Missing fields read as empty lists, so one absent value can't break the block.
    const safe = (o) => new Proxy(o, { get: (t, k) => t[k] || [] });
    const H = safe(j.hourly), D = safe(j.daily), nowS = j.current.time, alt = spot.alt || j.elevation || 0;
    const ci = Math.max(0, H.time.findIndex((t) => t >= nowS.slice(0, 13)));
    const today = nowS.slice(0, 10), di = D.time.indexOf(today);
    const rng = (a, b) => { const o = []; for (let i = Math.max(0, a); i < Math.min(H.time.length, b); i++) o.push(i); return o; };
    const sum = (k, a, b) => rng(a, b).reduce((s, i) => s + (H[k][i] || 0), 0);
    const mx = (k, a, b) => Math.max(...rng(a, b).map((i) => H[k][i] ?? -99));
    const mn = (k, a, b) => Math.min(...rng(a, b).map((i) => H[k][i] ?? 99));
    const high = alt >= 2200; const rw = high ? 'wind_speed_700hPa' : 'wind_speed_850hPa', rd = high ? 'wind_direction_700hPa' : 'wind_direction_850hPa';
    const ridge = (i) => Math.max(H.wind_speed_10m[i] || 0, H[rw] && H[rw][i] != null ? H[rw][i] * (high ? 0.8 : 0.7) : 0);

    const s24 = sum('snowfall', ci - 24, ci), s72 = sum('snowfall', ci - 72, ci), s7 = sum('snowfall', ci - 168, ci), next72 = sum('snowfall', ci, ci + 72);
    const gust48 = mx('wind_gusts_10m', ci - 48, ci), tmax48 = mx('temperature_2m', ci - 48, ci), tNow = j.current.temperature_2m;
    // Last night = 20:00 yesterday to 08:00 today; tonight = 20:00 today to 08:00 tomorrow.
    const i20 = H.time.indexOf(`${today}T20:00`);
    const lastNight = i20 >= 24 ? mn('temperature_2m', i20 - 24, i20 - 12) : null, tonight = i20 >= 0 ? mn('temperature_2m', i20, i20 + 12) : null;
    const rain48 = rng(ci - 48, ci).reduce((s, i) => s + (H.temperature_2m[i] > 0.8 ? Math.max(0, (H.precipitation[i] || 0) - (H.snowfall[i] || 0) * 0.7) : 0), 0);
    const month = new Date(today).getMonth() + 1;

    let q;
    if (rain48 >= 2 && tNow <= 0) q = ['Rain crust', 'It rained, then froze. Hard and icy until new snow covers it.', '#6B5BD6'];
    else if (rain48 >= 2) q = ['Wet and heavy', 'Rain on the snow in the last two days.', '#D64545'];
    else if (s72 >= 10 && tmax48 <= -1 && gust48 < 40) q = ['Powder', `${Math.round(s72)} cm in three days, cold and little wind since.`, '#1E7FD6'];
    else if (s72 >= 5 && gust48 >= 40) q = ['Wind-packed', `${Math.round(s72)} cm of new snow moved by gusts up to ${Math.round(gust48)} km/h. Expect slabs and bare ridges.`, '#D64545'];
    else if (tmax48 > 1 && lastNight != null && lastNight <= -2) q = [month >= 3 && month <= 5 ? 'Spring snow (corn)' : 'Morning crust', 'Thawed by day and froze overnight. Hard early, softer by late morning.', '#E08A00'];
    else if (tmax48 > 2 && lastNight != null && lastNight > -0.5) q = ['Wet, no refreeze', 'It stayed above freezing overnight. Heavy snow and wet slides are likely.', '#D64545'];
    else if (s72 >= 3) q = ['A little fresh snow', `${Math.round(s72)} cm in three days on an older base.`, '#1E7FD6'];
    else q = ['Old, firm snow', s7 < 1 ? 'No new snow for a week.' : `Only ${Math.round(s7)} cm in the last week.`, '#5B7A99'];

    // Daily bars: 7 days back, today, 3 ahead.
    const bars = D.time.map((d, i) => ({ d, v: D.snowfall_sum[i] || 0, past: d < today, today: d === today }));

    // Timing
    const rise = di >= 0 ? new Date(D.sunrise[di]) : null, set = di >= 0 ? new Date(D.sunset[di]) : null;
    let start = null, turn = null, why = '';
    if (rise && set) {
      start = new Date(rise.getTime() - 30 * 60e3);
      turn = new Date(set.getTime() - 2 * 3600e3); why = 'two hours before dark';
      const i0 = H.time.indexOf(`${today}T${String(rise.getHours()).padStart(2, '0')}:00`);
      for (let i = Math.max(i0, 0); i >= 0 && i < H.time.length && new Date(H.time[i]) < turn; i++) {
        if (H.wind_gusts_10m[i] >= 60) { turn = new Date(H.time[i]); why = `gusts reach ${Math.round(H.wind_gusts_10m[i])} km/h`; break; }
        if (H.temperature_2m[i] >= 2 && H.cloud_cover[i] < 60 && new Date(H.time[i]).getHours() >= 10) { turn = new Date(H.time[i]); why = 'the snow turns wet in the sun'; break; }
        if ((H.snowfall[i] || 0) >= 2) { turn = new Date(H.time[i]); why = 'heavy snowfall starts'; break; }
      }
    }

    // Ridge wind through the day (every 2 h, 06 to 18, or from now when later).
    const strip = [];
    const base = H.time.indexOf(`${today}T06:00`);
    for (let i = base; base >= 0 && i <= base + 12; i += 2) strip.push({ t: H.time[i].slice(11, 13), w: ridge(i), dir: DIRS[Math.round(((H[rd] && H[rd][i] != null ? H[rd][i] : H.wind_direction_10m[i]) || 0) / 45) % 8], feel: H.apparent_temperature[i], past: i < ci });

    // Loaded slopes: where the last 48 h of wind (20 km/h and more) blew the snow to.
    const load8 = new Array(8).fill(0);
    rng(ci - 48, ci).forEach((i) => { const w = ridge(i); if (w < 20) return; const from = (H[rd] && H[rd][i] != null ? H[rd][i] : H.wind_direction_10m[i]); if (from == null) return; load8[Math.round(((from + 180) % 360) / 45) % 8] += w - 15; });
    const top = Math.max(...load8);
    const loaded = top > 60 ? load8.map((v, i) => (v >= top * 0.45 ? DIRS[i] : null)).filter(Boolean) : [];

    // Sun on slopes (rough, by time of day).
    let sunRows = null;
    if (rise && set) {
      const noon = new Date((rise.getTime() + set.getTime()) / 2), h = (ms) => new Date(ms);
      const winter = month >= 11 || month <= 2;
      sunRows = [['E', `${hm(rise)}–${hm(noon)}`], ['S', `${hm(h(rise.getTime() + 3600e3))}–${hm(h(set.getTime() - 3600e3))}`], ['W', `${hm(noon)}–${hm(set)}`], ['N', winter ? 'in shade all day' : 'early and late only']];
    }
    const cloud = di >= 0 ? Math.round(rng(ci, ci + 8).reduce((s, i) => s + (H.cloud_cover[i] || 0), 0) / 8) : null;

    // Kit
    const feelMin = Math.min(...strip.map((x) => x.feel ?? 0)), uv = di >= 0 ? D.uv_index_max[di] : null;
    const kit = ['Transceiver, shovel, probe'];
    if (/crust|firm|corn/i.test(q[0])) kit.push('Ski crampons');
    if (/Rain crust|firm/i.test(q[0]) && alt >= 2000) kit.push('Crampons and ice axe for steep parts');
    if (cloud >= 80 || sum('snowfall', ci, ci + 8) >= 1) kit.push('Goggles (flat light)');
    if (feelMin <= -15) kit.push(`Extra warm layer (feels like ${Math.round(feelMin)}°)`);
    if (uv >= 3 && cloud < 70) kit.push('Sun cream and sunglasses');
    if (rise && set && (set - rise) / 3600e3 < 9.5) kit.push('Head torch (short day)');
    if (av && av.level >= 3) kit.push('Airbag if you have one');

    const near = AREAS.map((a) => ({ name: a[0], lat: a[1], lng: a[2], d: km([spot.lat, spot.lng], [a[1], a[2]]) })).sort((a, b) => a.d - b.d)[0];
    return { gust48, tmax48, rain48, q, s24, s72, s7, next72, bars, lastNight, tonight, start, turn, why, strip, loaded, load8, sunRows, cloud, kit, near, high };
  }

  function roseSvg(on, col) {
    let s = '<svg viewBox="-12 -13 24 25">';
    for (let i = 0; i < 8; i++) {
      const a0 = (i * 45 - 22.5 - 90) * Math.PI / 180, a1 = (i * 45 + 22.5 - 90) * Math.PI / 180;
      s += `<path d="M0 0L${(10 * Math.cos(a0)).toFixed(2)} ${(10 * Math.sin(a0)).toFixed(2)}A10 10 0 0 1 ${(10 * Math.cos(a1)).toFixed(2)} ${(10 * Math.sin(a1)).toFixed(2)}Z" fill="${on.includes(DIRS[i]) ? col : 'none'}" stroke="currentColor" stroke-width="0.7" stroke-linejoin="round"/>`;
    }
    return s + '<text x="0" y="-10.8" font-size="3.6" font-weight="700" text-anchor="middle" fill="currentColor" stroke="none">N</text></svg>';
  }

  let cur = null, data = null, av = null, yday = null;
  function tile(icon, title, big, small, extra) {
    const t = el('div', 'sdTile'); const h = el('div', 'sdT'); h.append(icon, el('span', '', title));
    t.append(h, el('b', '', big)); if (small) t.append(el('small', '', small)); if (extra) t.append(extra);
    return t;
  }
  function draw() {
    const on = T.mode() === 'ski' && data && cur;
    sec.hidden = !on; if (!on) { if (data && cur) { try { window.TuraSki = { spot: cur, r: work(data, cur, av) }; } catch (e) { /* ignore */ } } return; }
    let r; try { r = work(data, cur, av); } catch (e) { console.error(e); sec.hidden = true; return; }
    window.TuraSki = { spot: cur, r }; document.dispatchEvent(new CustomEvent('tura:skiday'));
    sec.textContent = '';
    const head = el('div', 'secHead'); head.append(el('h4', '', 'Ski day')); sec.append(head);
    const grid = el('div', 'sdGrid');

    const qt = tile(IC.snow(), 'Snow quality', r.q[0], r.q[1]); qt.querySelector('b').style.color = r.q[2]; grid.append(qt);

    // Snow history bars
    const bars = el('div', 'sdBars'); const max = Math.max(5, ...r.bars.map((b) => b.v));
    r.bars.forEach((b) => { const c = el('div', 'sdBar' + (b.past ? '' : b.today ? ' today' : ' next')); const f = el('i'); f.style.height = `${Math.round((b.v / max) * 34) + (b.v > 0 ? 2 : 0)}px`;
      c.append(el('small', '', b.v >= 0.5 ? String(Math.round(b.v)) : ''), f, el('span', '', b.today ? 'Now' : new Date(b.d + 'T12:00').toLocaleDateString(document.documentElement.lang === 'ro' ? 'ro-RO' : 'en-GB', { weekday: 'narrow' }))); bars.append(c); });
    grid.append(tile(IC.chart(), 'New snow, cm a day', `${Math.round(r.s7)} cm last 7 days`, `${Math.round(r.s72)} cm last 3 days · ${Math.round(r.next72)} cm coming in 3 days`, bars));

    const fz = (t) => (t == null ? '–' : t <= -2 ? `froze hard (${Math.round(t)}°)` : t <= 0 ? `light freeze (${Math.round(t)}°)` : `no freeze (${Math.round(t)}°)`);
    grid.append(tile(IC.freeze(), 'Overnight refreeze', r.lastNight == null ? '–' : r.lastNight <= 0 ? 'Froze last night' : 'No freeze last night', `Last night: ${fz(r.lastNight)} · Tonight: ${fz(r.tonight)}`));

    if (r.start) grid.append(tile(IC.clock(), 'Timing', `Start ${hm(r.start)} · turn back ${hm(r.turn)}`, `Turn back because ${r.why}.`));

    const strip = el('div', 'sdStrip');
    r.strip.forEach((x) => { const c = el('div', 'sdW' + (x.past ? ' past' : '') + (x.w >= 50 ? ' hi' : x.w >= 30 ? ' mid' : '')); c.append(el('span', '', x.t), el('b', '', String(Math.round(x.w))), el('small', '', x.dir), el('em', '', x.feel == null ? '' : `${Math.round(x.feel)}°`)); strip.append(c); });
    const wmax = Math.max(0, ...r.strip.filter((x) => !x.past).map((x) => x.w), ...(r.strip.every((x) => x.past) ? r.strip.map((x) => x.w) : []));
    grid.append(tile(IC.wind(), `Wind at ridge height, km/h${r.high ? '' : ''}`, wmax >= 50 ? `Strong, up to ${Math.round(wmax)}` : wmax >= 30 ? `Moderate, up to ${Math.round(wmax)}` : `Light, up to ${Math.round(wmax)}`, 'Hour · speed · from · feels like', strip));

    const lr = el('span', 'sdRose'); lr.innerHTML = roseSvg(r.loaded, '#D64545');
    const lt = tile(IC.load(), 'Wind-loaded slopes', r.loaded.length ? r.loaded.join(', ') : 'None obvious', r.loaded.length ? 'The wind of the last 48 hours dropped snow on these faces. Slabs are most likely there.' : 'Too little wind in the last 48 hours to move much snow.'); lt.classList.add('withRose'); lt.append(lr); grid.append(lt);

    if (r.sunRows) { const s = el('div', 'sdSun'); r.sunRows.forEach(([d, t]) => { const row = el('span'); row.append(el('b', '', d), el('small', '', t)); s.append(row); });
      grid.append(tile(IC.sun(), 'Sun on the slopes', r.cloud >= 80 ? 'Overcast, little direct sun' : r.cloud >= 40 ? 'Sun through cloud' : 'Sunny', 'When each face is in the sun today', s)); }

    if (av && av.kind === 'rating') {
      const tn = { increasing: 'rising tomorrow', decreasing: 'easing tomorrow', steady: 'steady tomorrow' }[av.tendency] || 'no trend given';
      const row = el('div', 'sdTrend'); const add = (lab, lvl) => { const c = el('span'); c.append(lvl ? T.sq(lvl) : el('i', 'sdNo', '–'), el('small', '', lab)); row.append(c); };
      add('Yesterday', yday); add('Today', av.level); const t3 = el('span'); t3.append(el('b', 'sdArrow', av.tendency === 'increasing' ? '↗' : av.tendency === 'decreasing' ? '↘' : '→'), el('small', '', 'Tomorrow')); row.append(t3);
      grid.append(tile(IC.trend(), 'Avalanche trend', yday && yday !== av.level ? (av.level > yday ? `Up from ${yday} to ${av.level}` : `Down from ${yday} to ${av.level}`) + `, ${tn}` : `Level ${av.level}, ${tn}`, '', row));
    }

    const chips = el('div', 'sdKit'); r.kit.forEach((k) => chips.append(el('span', '', k)));
    grid.append(tile(IC.kit(), 'Take with you', "Pack for today", '', chips));

    if (r.near && r.near.d < 150) {
      const links = el('div', 'sdLinks');
      const a1 = el('a', 'link', 'Webcams ›'); a1.href = `https://www.windy.com/-Webcams/webcams?${r.near.lat.toFixed(3)},${r.near.lng.toFixed(3)},11`;
      const a2 = el('a', 'link', 'Slopes open? ›'); a2.href = `https://www.google.com/search?q=${encodeURIComponent('stare pârtii ' + r.near.name)}`;
      [a1, a2].forEach((a) => { a.target = '_blank'; a.rel = 'noopener'; links.append(a); });
      grid.append(tile(IC.lift(), 'Fallback: nearest ski area', r.near.name, `${Math.round(r.near.d)} km away in a straight line`, links));
    }
    sec.append(grid);
  }

  const LV = { low: 1, moderate: 2, considerable: 3, high: 4, very_high: 5 };
  async function yesterday(a) {
    yday = null; if (!a || !a.regionId) return;
    const d = new Date(Date.now() - 86400e3), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    try {
      const j = await (await fetch(`https://static.avalanche.report/eaws_bulletins/${day}/${day}-RO.json`)).json();
      const b = j.bulletins.find((x) => x.regions.some((g) => g.regionID === a.regionId));
      if (b) yday = Math.max(0, ...(b.dangerRatings || []).map((x) => LV[x.mainValue] || 0)) || null;
    } catch { /* not there */ }
  }

  document.addEventListener('tura:spot', () => { data = null; av = null; yday = null; sec.hidden = true; window.TuraSki = null; });
  // If the forecast service is busy, try again a few times, and say so instead of hiding the box.
  const onW = async (det, tries = 0) => {
    const spot = det.spot; cur = spot;
    try { const d = await load(spot); if (cur === spot) { data = d; draw(); } }
    catch (e) {
      if (cur !== spot || data) return;
      if (T.mode() === 'ski') {
        sec.hidden = false; sec.textContent = '';
        const head = el('div', 'secHead'); head.append(el('h4', '', 'Ski day')); sec.append(head);
        const p = el('p', 'muted small', tries < 3 ? 'Loading ski day info…' : "Couldn't load ski day info. ");
        if (tries >= 3) { const b = el('button', 'rb', 'Try again'); b.type = 'button'; b.onclick = () => onW(det, 0); p.append(b); }
        sec.append(p);
      }
      if (tries < 3) setTimeout(() => { if (cur === spot && !data) onW(det, tries + 1); }, 4000 * (tries + 1));
    }
  };
  const onA = async (det) => { av = det.a; draw(); const spot = cur; await yesterday(av); if (cur === spot) draw(); };
  document.addEventListener('tura:weather', (e) => onW(e.detail));
  document.addEventListener('tura:avalanche', (e) => onA(e.detail));
  // A spot opened from a link is already loading before this file runs.
  if (T.lastW && T.current() === T.lastW.spot) onW(T.lastW);
  if (T.lastA && T.current() === T.lastA.spot) onA(T.lastA);
  document.addEventListener('tura:mode', () => { if (!data && cur && T.mode() === 'ski' && T.lastW && T.lastW.spot === cur) onW(T.lastW); else draw(); });
})();
