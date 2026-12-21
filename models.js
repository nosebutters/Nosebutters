/* Several weather models side by side for the open spot, with a note on how much they agree. */
(() => {
  const T = window.Tura; if (!T) return;
  const { el } = T;
  const MODELS = [['ecmwf_ifs025', 'ECMWF', 'European'], ['icon_seamless', 'ICON', 'German'], ['gfs_seamless', 'GFS', 'American'], ['meteofrance_seamless', 'ARPEGE', 'French']];
  const box = el('details', 'modBox'); box.id = 'modBox'; box.hidden = true;
  document.getElementById('wxdDayTitle').before(box); box.open = true;
  box.addEventListener('click', (e) => e.stopPropagation());
  const cache = new Map();
  let cur = null, data = null;

  async function load(spot) {
    const key = `${spot.lat.toFixed(2)},${spot.lng.toFixed(2)}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.t < 30 * 60e3) return hit.d;
    const ele = spot.alt ? `&elevation=${Math.round(spot.alt)}` : '';
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${spot.lat.toFixed(4)}&longitude=${spot.lng.toFixed(4)}${ele}`
      + '&daily=snowfall_sum,precipitation_sum,temperature_2m_max,temperature_2m_min,wind_gusts_10m_max'
      + `&models=${MODELS.map((m) => m[0]).join(',')}&forecast_days=4&timezone=auto`;
    const j = await (await fetch(u)).json();
    if (!j.daily) throw new Error('no models');
    const d = { days: j.daily.time, rows: MODELS.map(([id, name, from]) => {
      const g = (k) => j.daily[`${k}_${id}`] || [];
      return { name, from, days: j.daily.time.map((_, i) => {
        const pr = g('precipitation_sum')[i], mx = g('temperature_2m_max')[i], mn = g('temperature_2m_min')[i];
        let sn = g('snowfall_sum')[i];
        // Some models leave snowfall empty: when it stays below freezing, count 1 mm of water as about 1 cm of snow.
        if (!(sn > 0) && pr > 0 && mx != null && mx <= 0.5) sn = pr;
        return { snow: sn, rain: pr, max: mx, min: mn, gust: g('wind_gusts_10m_max')[i] };
      }) };
    }).filter((r) => r.days.some((x) => x.max != null)) };
    if (!d.rows.length) throw new Error('no models');
    cache.set(key, { t: Date.now(), d });
    return d;
  }

  function draw() {
    if (!data) { box.hidden = true; return; }
    const hike = T.mode() === 'hike';
    box.hidden = false; box.textContent = '';
    const val = (x) => (hike ? x.rain : x.snow);
    const tbl = el('div', 'modTbl'); tbl.style.gridTemplateColumns = `minmax(64px, 1.1fr) repeat(${data.days.length}, minmax(0, 1fr))`;
    tbl.append(el('span', 'mh', ''));
    data.days.forEach((d, i) => tbl.append(el('span', 'mh', i === 0 ? 'Today' : new Date(d + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short' }))));
    data.rows.forEach((r) => {
      const n = el('span', 'mn'); n.append(el('b', '', r.name), el('small', '', r.from)); tbl.append(n);
      r.days.forEach((x) => {
        const c = el('span', 'mc'); const v = val(x);
        c.append(el('b', v >= (hike ? 5 : 5) ? 'big' : '', v == null ? '–' : v < 0.5 ? '0' : String(Math.round(v))), el('small', x.gust >= 50 ? 'gusty' : '', x.gust == null ? '' : String(Math.round(x.gust))));
        tbl.append(c);
      });
    });
    box.append(tbl);
    // How far apart are they?
    const unit = hike ? 'mm' : 'cm'; const notes = [];
    data.days.forEach((d, i) => {
      const vs = data.rows.map((r) => val(r.days[i])).filter((v) => v != null); if (vs.length < 2) return;
      const lo = Math.min(...vs), hi = Math.max(...vs);
      const day = i === 0 ? 'today' : new Date(d + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long' });
      if (hi - lo >= 5 && hi >= 2 * Math.max(lo, 1)) notes.push(`${day}: ${Math.round(lo)} to ${Math.round(hi)} ${unit}`);
    });
    const sum = el('summary', 'modHead'); sum.append(el('h4', 'hikeH', 'Compare forecasts'), el('small', notes.length ? 'warn' : 'ok', notes.length ? 'Models disagree' : 'Models agree'));
    box.prepend(sum);
    box.append(el('small', 'modUnit', hike ? 'Top number: rain or snow in mm. Small number: gusts in km/h.' : 'Top number: new snow in cm. Small number: gusts in km/h.'));
    box.append(el('p', 'modNote ' + (notes.length ? 'warn' : ''), notes.length ? `The models disagree for ${notes.join('; ')}. Treat that forecast as uncertain.` : 'The models agree fairly well, so this forecast is quite reliable.'));
  }

  document.addEventListener('tura:spot', () => { data = null; box.hidden = true; });
  const onW = async (det) => {
    const spot = det.spot; cur = spot;
    try { const d = await load(spot); if (cur === spot) { data = d; draw(); } } catch { /* leave the box hidden */ }
  };
  document.addEventListener('tura:weather', (e) => onW(e.detail));
  if (T.lastW && T.current() === T.lastW.spot) onW(T.lastW);
  document.addEventListener('tura:mode', draw);
})();
