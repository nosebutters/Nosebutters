/* Detailed weather screen: a 7-day chart, an hour-by-hour table and a week list. */
window.WxDetail = (() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const r0 = (n) => Math.round(n);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const ico = (html, cls) => { const e = el('span', cls); e.innerHTML = html; return e; }; // html only from icons.js
  const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short' });
  const DATE = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
  const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const NS = 'http://www.w3.org/2000/svg';

  let onClose = null, views = 0;

  const dayName = (d, i) => (i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : DAY.format(new Date(d + 'T12:00')));

  function svgEl(tag, attrs) {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    return e;
  }

  // One forecast on the page. `at` holds the elements it draws into; `toTop` runs when a day in the week list is picked.
  function view(at, toTop) {
  let data = null, dayIdx = 0;
  const gid = `tg${++views}`;

  // One wide, scrollable chart for all 7 days: temperature line, rain/snow bars, gust dots.
  function drawChart() {
    const hrs = data.hours;
    const W = 14, PAD = 28, H = 220, TOP = 62, BOT = 160; // px per hour
    const width = PAD + hrs.length * W + 12;
    const temps = hrs.map((h) => h.temp);
    let tMin = Math.floor(Math.min(...temps) / 5) * 5, tMax = Math.ceil(Math.max(...temps) / 5) * 5;
    if (tMax - tMin < 10) tMax = tMin + 10;
    const y = (t) => BOT - (t - tMin) / (tMax - tMin) * (BOT - TOP);
    const pMax = Math.max(4, ...hrs.map((h) => Math.max(h.precip, h.snow * 1.0)));
    const svg = svgEl('svg', { width, height: H, viewBox: `0 0 ${width} ${H}` });

    // day bands + labels
    hrs.forEach((h, i) => {
      if (h.time.endsWith('T00:00')) {
        const x = PAD + i * W;
        const di = data.days.findIndex((d) => d.date === h.time.slice(0, 10));
        svg.append(svgEl('rect', { x, y: 0, width: 24 * W, height: H, fill: di % 2 ? '#f6f8fa' : '#fff' }));
        const t = svgEl('text', { x: x + 6, y: 14, 'font-size': 12, 'font-weight': 700, fill: '#0f2a44' });
        t.textContent = dayName(h.time.slice(0, 10), di);
        svg.append(t);
      }
    });
    // zero line + temp gridlines
    for (let t = tMin; t <= tMax; t += 5) {
      svg.append(svgEl('line', { x1: PAD, x2: width, y1: y(t), y2: y(t), stroke: t === 0 ? '#4fb6e8' : '#e3e9ef', 'stroke-width': t === 0 ? 1.5 : 1, 'stroke-dasharray': t === 0 ? '4 3' : '' }));
      const lab = svgEl('text', { x: 2, y: y(t) + 4, 'font-size': 10, fill: '#4a5e73' });
      lab.textContent = `${t}°`;
      svg.append(lab);
    }
    // precipitation bars (bottom area)
    hrs.forEach((h, i) => {
      const amt = h.snow > 0 ? h.snow : h.precip; // cm for snow, mm for rain
      if (amt < 0.05) return;
      const bh = Math.min(1, amt / pMax) * 40;
      svg.append(svgEl('rect', { x: PAD + i * W + 2, y: H - 18 - bh, width: W - 4, height: bh, rx: 2, fill: h.snow > 0 ? 'var(--snow)' : 'var(--rain)' }));
    });
    // gusts as dots when strong
    hrs.forEach((h, i) => {
      if (h.gust >= 40) svg.append(svgEl('circle', { cx: PAD + i * W + W / 2, cy: H - 8, r: Math.min(5, 2 + (h.gust - 40) / 15), fill: h.gust >= 60 ? '#e4572e' : '#14a3a3' }));
    });
    // temperature line, coloured below/above zero
    const pts = hrs.map((h, i) => `${PAD + i * W + W / 2},${y(h.temp).toFixed(1)}`).join(' ');
    const grad = svgEl('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: H, gradientUnits: 'userSpaceOnUse' });
    const z = Math.max(0, Math.min(1, y(0) / H));
    grad.append(svgEl('stop', { offset: z, 'stop-color': '#e4572e' }), svgEl('stop', { offset: z, 'stop-color': '#2f80ed' }));
    const defs = svgEl('defs', {}); defs.append(grad); svg.append(defs);
    svg.append(svgEl('polyline', { points: pts, fill: 'none', stroke: `url(#${gid})`, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
    // weather icons + temps every 3 hours
    hrs.forEach((h, i) => {
      if (+h.time.slice(11, 13) % 3) return;
      const x = PAD + i * W + W / 2;
      const t = svgEl('text', { x, y: y(h.temp) - 6, 'font-size': 10, 'font-weight': 600, 'text-anchor': 'middle', fill: '#0f2a44' });
      t.textContent = `${r0(h.temp)}°`;
      svg.append(t);
      const g = svgEl('g', { transform: `translate(${x - 9} ${22})` });
      g.innerHTML = Icons.weather(h.code, h.isDay).replace('<svg class="ic"', '<svg width="18" height="18"');
      svg.append(g);
      const hl = svgEl('text', { x, y: 52, 'font-size': 9, 'text-anchor': 'middle', fill: '#9aaabb' });
      hl.textContent = h.time.slice(11, 13);
      if (h.time.slice(11, 13) !== '00') svg.append(hl);
    });
    // now marker
    const nowIdx = hrs.findIndex((h) => new Date(h.time) > new Date()) - 1;
    if (nowIdx >= 0) svg.append(svgEl('line', { x1: PAD + nowIdx * W + W / 2, x2: PAD + nowIdx * W + W / 2, y1: 20, y2: H, stroke: '#0f2a44', 'stroke-width': 1.5, 'stroke-dasharray': '2 2' }));

    const box = at.chart;
    box.textContent = '';
    box.append(svg);
    return { W, PAD };
  }

  function arrow(deg) {
    // Arrow points where the wind blows to.
    return `<svg class="ic" viewBox="0 0 24 24"><g transform="rotate(${deg + 180} 12 12)"><path d="M12 3l5 9h-3.5v9h-3v-9H7z" fill="#14a3a3"/></g></svg>`;
  }

  function drawTable() {
    const d = data.days[dayIdx];
    at.dayTitle.textContent = `Hour by hour · ${DATE.format(new Date(d.date + 'T12:00'))}`;
    const box = at.table;
    box.textContent = '';
    // High up, the wind on open ridges gets its own column.
    const high = data.hours.some((h) => h.ridge != null); box.classList.toggle('high', high);
    const head = el('div', 'hrow hhead');
    ['', '', 'Temp', 'Rain/snow', 'Wind km/h', ...(high ? ['Ridges'] : []), 'Clouds', '0° lvl m', 'Vis. km'].forEach((t) => head.append(el('span', null, t)));
    box.append(head);
    data.hours.filter((h) => h.time.startsWith(d.date)).forEach((h) => {
      const row = el('div', 'hrow');
      const pr = h.snow >= 0.1 ? `${h.snow.toFixed(1)} cm` : h.precip >= 0.1 ? `${h.precip.toFixed(1)} mm` : '–';
      const prEl = el('span', h.snow >= 0.1 ? 'sn' : h.precip >= 0.1 ? 'rn' : 'muted', pr);
      if (h.prob != null && h.prob >= 20) {
        if (pr === '–') prEl.textContent = '';
        prEl.append(el('small', null, ` ${h.prob}%`));
      }
      const wind = el('span', 'wd');
      wind.append(ico(arrow(h.dir), 'arr'), `${r0(h.wind)}`);
      if (h.gust >= 40) wind.append(el('small', h.gust >= 60 ? 'gust' : '', ` ${r0(h.gust)}`));
      const temp = el('span', 'tp');
      temp.append(el('b', h.temp <= 0 ? 'cold' : 'warm', `${r0(h.temp)}°`), el('small', null, `${r0(h.feels)}°`));
      row.append(el('span', 'tm', h.time.slice(11, 16)), ico(Icons.weather(h.code, h.isDay), 'wi'), temp, prEl, wind, ...(high ? [el('span', h.ridge >= 50 ? 'rdg strong' : 'rdg', h.ridge != null ? `${r0(h.ridge)}` : '–')] : []),
        el('span', null, `${r0(h.cloud)}%`), el('span', null, `${Math.round(h.frz / 50) * 50}`),
        el('span', null, h.vis >= 10000 ? '10+' : h.vis >= 1000 ? `${(h.vis / 1000).toFixed(0)}` : `${(h.vis / 1000).toFixed(1)}`));
      box.append(row);
    });
  }

  function drawChips() {
    const box = at.chips;
    box.textContent = '';
    data.days.forEach((d, i) => {
      const b = el('button', 'chipBtn' + (i === dayIdx ? ' on' : ''));
      b.type = 'button';
      b.append(el('span', null, dayName(d.date, i)), ico(Icons.weather(d.code, 1), 'ci'), el('b', null, `${r0(d.max)}°`), el('small', null, `${r0(d.min)}°`));
      b.onclick = () => { dayIdx = i; drawChips(); drawTable(); scrollChartTo(i); };
      box.append(b);
    });
  }

  let geo = null;
  function scrollChartTo(i) {
    const wrap = at.wrap;
    const first = data.hours.findIndex((h) => h.time.startsWith(data.days[i].date));
    if (geo && first >= 0) wrap.scrollTo({ left: Math.max(0, geo.PAD + first * geo.W - 20), behavior: 'smooth' });
  }

  function drawWeek() {
    const ol = at.week;
    ol.textContent = '';
    data.days.forEach((d, i) => {
      const li = el('li');
      const left = el('div');
      left.append(el('b', null, dayName(d.date, i)), el('small', null, `${d.word} · ☀ ${d.rise.slice(11)}–${d.set.slice(11)}`));
      const precip = d.snow >= 0.5 ? el('span', 'sn', `${r0(d.snow)} cm`) : d.precip >= 0.5 ? el('span', 'rn', `${r0(d.precip)} mm`) : el('span', 'muted', d.prob >= 20 ? '' : '–');
      if (d.prob != null && d.prob >= 20) precip.append(el('small', null, ` ${d.prob}%`));
      const wind = el('span', 'wd');
      wind.append(ico(Icons.wind(), 'arr'), `${r0(d.wind)}`);
      if (d.gust >= 40) wind.append(el('small', d.gust >= 60 ? 'gust' : '', ` ${r0(d.gust)}`));
      li.append(ico(Icons.weather(d.code, 1), 'wi'), left, precip, wind, (() => { const t = el('span', 'tp'); t.append(el('b', null, `${r0(d.max)}°`), el('small', null, `${r0(d.min)}°`)); return t; })());
      li.onclick = () => { dayIdx = i; drawChips(); drawTable(); scrollChartTo(i); toTop(); };
      ol.append(li);
    });
  }

  let seq = 0;
  async function load(spot) {
    const mine = ++seq;
    at.chart.textContent = 'Loading forecast…';
    at.chips.textContent = ''; at.table.textContent = ''; at.week.textContent = '';
    try {
      const d = await Conditions.detail(spot.lat, spot.lng);
      if (mine !== seq) return true;
      data = d; dayIdx = 0;
      at.ele.textContent = `${r0(data.elevation)} m`;
      geo = drawChart();
      drawChips(); drawTable(); drawWeek();
      const nowIdx = Math.max(0, data.hours.findIndex((h) => new Date(h.time) > new Date()) - 2);
      at.wrap.scrollLeft = geo.PAD + nowIdx * geo.W - 20;
      return true;
    } catch {
      if (mine === seq) at.chart.textContent = 'The detailed forecast needs an internet connection.';
      return false;
    }
  }
  return { load };
  }

  const screen = view({ chart: $('wxdChart'), chips: $('wxdChips'), table: $('wxdTable'), week: $('wxdWeek'), dayTitle: $('wxdDayTitle'), ele: $('wxdEle'), wrap: document.querySelector('#wxDetail .chartWrap') },
    () => $('wxDetail').querySelector('.screenBody').scrollTo({ top: 0, behavior: 'smooth' }));

  // The same forecast as a block inside another panel. load() is up to the caller, so nothing is fetched until it is needed.
  function inline(title) {
    const box = el('div', 'wxInline');
    const at = { chips: el('div', 'dayChips'), chart: el('div', 'chart'), wrap: el('div', 'chartWrap'), dayTitle: el('h3', null, 'Hour by hour'), table: el('div', 'hourTable'), week: el('ol', 'week'), ele: el('span') };
    at.wrap.append(at.chart);
    const legend = document.querySelector('#wxDetail .legend').cloneNode(true);
    const foot = el('p', 'muted small'); foot.append("Forecast from Open-Meteo for this spot's height (", at.ele, ').');
    const head = el('h3', 'wxiHead', title);
    box.append(head, at.chips, at.wrap, legend, at.dayTitle, at.table, el('h3', null, 'Next 7 days'), at.week, foot);
    const v = view(at, () => head.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    return { box, load: v.load, wrap: at.wrap };
  }

  function open(spot, closeCb) {
    onClose = closeCb;
    $('wxdName').textContent = spot.name || 'This spot';
    $('wxdSub').textContent = spot.alt != null ? `${spot.alt} m` : '';
    $('wxDetail').hidden = false;
    history.pushState({ wx: 1 }, '');
    return screen.load(spot);
  }

  function close(fromHistory) {
    if ($('wxDetail').hidden) return;
    $('wxDetail').hidden = true;
    if (!fromHistory) history.back();
    if (onClose) onClose();
  }
  $('wxBack').onclick = () => close(false);
  // Android back button closes the screen.
  window.addEventListener('popstate', () => close(true));

  return { open, inline };
})();
