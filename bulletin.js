/* The rest of the avalanche bulletin, under the problems: what the level means, the forecasters' own words
   (two lines each, the rest on tap), tomorrow, typical pattern and the last seven days. */
(() => {
  'use strict';
  const T = window.Tura; if (!T) return;
  const { el, ico, sq } = T, $ = (id) => document.getElementById(id);
  const S = (col, body) => `<svg viewBox="0 0 24 24"><g fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
  const IC = {
    info: S('#1E7FD6', '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5v.1"/>'),
    slide: S('#D64545', '<path d="M3 5l18 14H3z"/><path d="M12 5.5h8M16.5 2l3.5 3.5L16.5 9"/>'),
    snowpack: Icons.line.stability(), wx: Icons.line.cloud(),
    next: S('#0E9488', '<rect x="4" y="5" width="16" height="16" rx="3"/><path d="M4 10h16M8.5 3v4M15.5 3v4M9 15.5h6M12.8 13l2.5 2.5-2.5 2.5"/>'),
    pattern: S('#E08A00', '<path d="M4 9a8 8 0 0 1 14-3l2 2M20 4v4h-4M20 15a8 8 0 0 1-14 3l-2-2M4 20v-4h4"/>'),
    clock: S('#E08A00', '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>'),
    depth: Icons.line.depth(),
    week: S('#1E7FD6', '<path d="M5 20v-6M12 20V5M19 20v-9"/>')
  };
  const MEANS = ['',
    'The snow is mostly stable. Take care on very steep and wind-loaded spots.',
    'Stable in most places, weak on some steep slopes. Choose steep slopes carefully and cross them one at a time.',
    'One person can be enough to set off an avalanche on many steep slopes. Avoid the slopes named in the bulletin.',
    'Avalanches are likely, some without any trigger. Keep to gentle ground, away from steep slopes above you.',
    'Large avalanches come down by themselves. Stay out of the mountains.'];
  // The ten danger patterns of the Tyrolean warning service, used across the eastern Alps.
  const PATTERN = { DP1: 'Weak layer deep in the old snow', DP2: 'Gliding snow', DP3: 'Rain on snow', DP4: 'Cold after warm, or warm after cold',
    DP5: 'First snowfall after a long cold spell', DP6: 'Loose snow and wind', DP7: 'Thin snow next to deep snow', DP8: 'Surface frost buried by snow', DP9: 'Graupel buried by snow', DP10: 'Spring conditions' };
  const MONTHS = ['ian', 'feb', 'mar', 'apr', 'mai', 'iun', 'iul', 'aug', 'sep', 'oct', 'noi', 'dec'], EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short' });
  const iso = (d) => new Date(d - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 10);

  const box = el('div', 'avyInfoRows');
  $('avyText').before(box);
  let turn = 0;

  function row(icon, title, ...body) {
    const r = el('div', 'bRow'), d = el('div'); d.append(el('b', '', title), ...body); r.append(ico(icon, 'bi'), d); box.append(r); return r;
  }
  function words(icon, title, text) {
    if (!text) return;
    const p = el('p', 'bText', text), r = row(icon, title, p);
    if (text.length < 95) return;
    r.classList.add('long');
    const b = el('button', 'bMore', 'Read all'); b.type = 'button';
    b.onclick = () => { b.textContent = r.classList.toggle('open') ? 'Show less' : 'Read all'; };
    p.after(b);
  }

  async function week(a, mine) {
    const days = Array.from({ length: 6 }, (_, i) => new Date(Date.now() - (6 - i) * 864e5));
    let lv;
    if (a.history) lv = days.map((d) => a.history[iso(d)] || 0);
    else if (['RO', 'SK', 'SI', 'PL-12'].includes(a.svc)) lv = await Promise.all(days.map((d) => Conditions.levelOn(a, iso(d)))); // small files only
    else return;
    if (mine !== turn || lv.filter(Boolean).length < 2) return;
    const s = el('div', 'bWeek');
    [...days, new Date()].forEach((d, i) => {
      const l = i === 6 ? a.level : lv[i], c = el('span', i === 6 ? 'now' : ''), n = l ? sq(l) : el('span', 'sq', '–');
      c.append(n, el('small', '', i === 6 ? 'Today' : DAY.format(d))); s.append(c);
    });
    row(IC.week, 'Last 7 days', s);
  }

  function show(a) {
    const mine = ++turn;
    box.textContent = ''; box.hidden = a.kind !== 'rating';
    if (box.hidden) return;
    row(IC.info, `What level ${a.level} means`, el('p', '', MEANS[a.level]));
    if (a.parts) {
      const s = el('div', 'bWeek');
      [['Morning', a.parts[0]], ['Later', a.parts[1]]].forEach(([t, l]) => { const c = el('span'); c.append(sq(l), el('small', '', t)); s.append(c); });
      row(IC.clock, 'Changes during the day', s);
    }
    if (a.snow) {
      const s = el('div', 'bSnow');
      a.snow.list.forEach((x) => { const c = el('span'); c.append(el('b', '', x.cm ? `${x.cm} cm` : 'Patches'), el('small', '', `${x.name} · ${x.alt} m`)); s.append(c); });
      const m = /^(\d+) (\p{L}+), (.+)$/u.exec(a.snow.when), mon = m ? MONTHS.indexOf(m[2].slice(0, 3)) : -1;
      row(IC.depth, 'Measured snow', s, ...(mon >= 0 ? [el('small', 'muted', `Weather stations, ${m[1]} ${EN[mon]} ${m[3]}`)] : []));
    }
    const t = a.words || {};
    words(IC.slide, 'What can happen', t.activity);
    words(IC.snowpack, 'Inside the snow', t.snowpack);
    words(IC.wx, 'Mountain weather', t.weather);
    words(IC.next, 'Tomorrow', t.next);
    const ps = (a.patterns || []).map((k) => PATTERN[k]).filter(Boolean);
    if (ps.length) { const p = el('p'); ps.forEach((x, i) => { if (i) p.append(' · '); p.append(el('span', '', x)); }); row(IC.pattern, 'Typical danger pattern', p); }
    if (t.stale) box.append(el('p', 'bNote', 'The bulletin text has been the same for several days, so parts of it may be out of date.'));
    week(a, mine).catch(() => { /* no history, no row */ });
  }

  document.addEventListener('tura:spot', () => { turn++; box.textContent = ''; });
  document.addEventListener('tura:avalanche', (e) => { if (T.current() === e.detail.spot) show(e.detail.a); });
  if (T.lastA && T.current() === T.lastA.spot) show(T.lastA.a);
})();
