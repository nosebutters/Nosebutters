/* Small coloured SVG icons, drawn in code so they work offline. */
window.Icons = (() => {
  'use strict';
  const C = {
    sun: '#f5a623', moon: '#f2c94c', cloud: '#9aaabb', dark: '#6b7c8f',
    rain: '#2f80ed', snow: '#4fb6e8', storm: '#8e5bd6', fog: '#a9b6c3',
    warm: '#e4572e', cold: '#2f80ed', wind: '#14a3a3', ice: '#4fb6e8'
  };
  const svg = (body, vb = '0 0 24 24') => `<svg class="ic" viewBox="${vb}" aria-hidden="true">${body}</svg>`;

  const sun = (cx = 12, cy = 12, r = 4.2) => {
    let rays = '';
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, x1 = cx + Math.cos(a) * (r + 2), y1 = cy + Math.sin(a) * (r + 2);
      const x2 = cx + Math.cos(a) * (r + 4), y2 = cy + Math.sin(a) * (r + 4);
      rays += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${C.sun}" stroke-width="2" stroke-linecap="round"/>`;
    }
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${C.sun}"/>${rays}`;
  };
  const moon = (cx = 12, cy = 12) => `<path d="M${cx + 4} ${cy + 3.5}A7 7 0 1 1 ${cx - 1} ${cy - 6.5}a5.5 5.5 0 0 0 5 10z" fill="${C.moon}"/>`;
  const cloud = (fill = C.cloud, dy = 0) => `<path d="M7 ${19 + dy}h10.5a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.6-1.2A4.6 4.6 0 0 0 7 ${19 + dy}z" fill="${fill}"/>`;
  const drops = (col) => `<g stroke="${col}" stroke-width="2" stroke-linecap="round"><line x1="8" y1="20" x2="7" y2="23"/><line x1="12.5" y1="20" x2="11.5" y2="23"/><line x1="17" y1="20" x2="16" y2="23"/></g>`;
  const flakes = () => `<g fill="${C.snow}"><circle cx="8" cy="21.5" r="1.5"/><circle cx="12.5" cy="22.5" r="1.5"/><circle cx="17" cy="21.5" r="1.5"/></g>`;

  // Open-Meteo weather codes
  function weather(code, isDay = 1) {
    const sky = isDay ? sun(9, 9, 3.6) : moon(10, 9);
    if (code === 0) return svg(isDay ? sun() : moon());
    if (code === 1 || code === 2) return svg(sky + cloud(C.cloud, 1));
    if (code === 3) return svg(cloud(C.cloud, -1));
    if (code === 45 || code === 48) return svg(`<g stroke="${C.fog}" stroke-width="2.2" stroke-linecap="round"><line x1="4" y1="8" x2="20" y2="8"/><line x1="2" y1="12.5" x2="18" y2="12.5"/><line x1="6" y1="17" x2="22" y2="17"/></g>`);
    if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) {
      return svg(([80, 81, 82].includes(code) ? sun(16, 6, 3) : '') + cloud(C.dark, -4) + drops(C.rain));
    }
    if ([71, 73, 75, 77, 85, 86].includes(code)) return svg(cloud(C.cloud, -4) + flakes());
    if ([95, 96, 99].includes(code)) return svg(cloud(C.dark, -4) + `<path d="M13 16l-3 4h3l-2 4" fill="none" stroke="${C.storm}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`);
    return svg(cloud());
  }

  const thermo = (t) => svg(`<path d="M10 4a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z" fill="none" stroke="${t <= 0 ? C.cold : C.warm}" stroke-width="2"/><circle cx="12" cy="17" r="2" fill="${t <= 0 ? C.cold : C.warm}"/><line x1="12" y1="9" x2="12" y2="15" stroke="${t <= 0 ? C.cold : C.warm}" stroke-width="2"/>`);
  const wind = () => svg(`<g fill="none" stroke="${C.wind}" stroke-width="2" stroke-linecap="round"><path d="M3 9h11a3 3 0 1 0-3-3"/><path d="M3 14h15a3 3 0 1 1-3 3"/><path d="M3 19h7"/></g>`);
  const snowflake = (col = C.snow) => svg(`<g stroke="${col}" stroke-width="2" stroke-linecap="round"><line x1="12" y1="3" x2="12" y2="21"/><line x1="4.2" y1="7.5" x2="19.8" y2="16.5"/><line x1="4.2" y1="16.5" x2="19.8" y2="7.5"/><path d="M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5" fill="none"/></g>`);
  const freezing = () => svg(`<path d="M2 20l6-9 4 5 3-4 7 8z" fill="${C.cloud}"/><line x1="1" y1="11" x2="23" y2="11" stroke="${C.ice}" stroke-width="2" stroke-dasharray="3 2"/><text x="20" y="8" font-size="7" font-weight="700" fill="${C.ice}" text-anchor="middle">0°</text>`);
  const car = () => svg(`<path d="M5 16V12l2-5h10l2 5v4z" fill="none" stroke="#0f2a44" stroke-width="2" stroke-linejoin="round"/><circle cx="8" cy="17" r="1.8" fill="#0f2a44"/><circle cx="16" cy="17" r="1.8" fill="#0f2a44"/>`);

  // ---- avalanche ----
  const DANGER = ['#d5dee7', '#ccff66', '#ffff00', '#ff9900', '#ff0000', '#000000'];
  const dangerFill = (lvl) => lvl === 5
    ? 'url(#chk)'
    : DANGER[lvl] || DANGER[0];
  const chk = '<defs><pattern id="chk" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#ff0000"/><rect width="3" height="3" fill="#000"/><rect x="3" y="3" width="3" height="3" fill="#000"/></pattern></defs>';

  // Mountain split at a height: top coloured for above, bottom for below.
  function dangerMountain(above, below, split) {
    const top = `<path d="M24 4 40 32H8z" fill="${dangerFill(above)}" stroke="#0f2a44" stroke-width="1.5" stroke-linejoin="round"/>`;
    if (!split || above === below) {
      return svg(chk + `<path d="M24 4 44 40H4z" fill="${dangerFill(above)}" stroke="#0f2a44" stroke-width="1.5" stroke-linejoin="round"/>`, '0 0 48 44');
    }
    return svg(chk + `<path d="M8 32 4 40h40l-4-8z" fill="${dangerFill(below)}" stroke="#0f2a44" stroke-width="1.5" stroke-linejoin="round"/>` + top, '0 0 48 44');
  }

  const PROB_COL = '#0f2a44';
  const problem = {
    new_snow: () => svg(`<path d="M2 21 22 9v12z" fill="#d5dee7"/><g stroke="${C.snow}" stroke-width="1.8" stroke-linecap="round"><line x1="9" y1="2" x2="9" y2="12"/><line x1="4.7" y1="4.5" x2="13.3" y2="9.5"/><line x1="4.7" y1="9.5" x2="13.3" y2="4.5"/></g>`),
    wind_slab: () => svg(`<path d="M2 21 22 9v12z" fill="#d5dee7"/><path d="M12 15l10-6v6z" fill="${PROB_COL}"/><g fill="none" stroke="${C.wind}" stroke-width="1.8" stroke-linecap="round"><path d="M2 5h8a2 2 0 1 0-2-2"/><path d="M2 9h11a2 2 0 1 1-2 2"/></g>`),
    persistent_weak_layers: () => svg(`<path d="M2 21 22 9v12z" fill="#d5dee7"/><path d="M2 21 22 9" stroke="${PROB_COL}" stroke-width="2"/><path d="M6 21 22 11.5" stroke="#ff9900" stroke-width="1.6" stroke-dasharray="2 1.5"/><path d="M10 21 22 14" stroke="${PROB_COL}" stroke-width="2"/>`),
    wet_snow: () => svg(`<path d="M2 21 22 9v12z" fill="#d5dee7"/><path d="M9 2c3 4 4.5 6 4.5 8a4.5 4.5 0 0 1-9 0c0-2 1.5-4 4.5-8z" fill="${C.rain}"/>`),
    gliding_snow: () => svg(`<path d="M2 21 22 9v12z" fill="#d5dee7"/><path d="M10 16.2 13 14.4l1 3-2 1.2z" fill="${PROB_COL}"/><path d="M6 10l6-3.6M9 12l6-3.6" stroke="${PROB_COL}" stroke-width="1.6" stroke-linecap="round"/>`),
    cornices: () => svg(`<path d="M2 21V9h14c4 0 6 2 4 3H8v9z" fill="#d5dee7" stroke="${PROB_COL}" stroke-width="1.5"/>`),
    no_distinct: () => svg(`<path d="M2 21 22 9v12z" fill="#d5dee7"/>`)
  };

  // Compass rose with the dangerous aspects filled.
  function aspects(list) {
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    let s = '';
    dirs.forEach((d, i) => {
      const a0 = (i * 45 - 22.5 - 90) * Math.PI / 180, a1 = (i * 45 + 22.5 - 90) * Math.PI / 180;
      const p = (a, r) => `${(12 + Math.cos(a) * r).toFixed(2)} ${(12 + Math.sin(a) * r).toFixed(2)}`;
      const on = list.includes(d);
      s += `<path d="M${p(a0, 3)}L${p(a0, 10)}A10 10 0 0 1 ${p(a1, 10)}L${p(a1, 3)}A3 3 0 0 0 ${p(a0, 3)}z" fill="${on ? '#0f2a44' : '#fff'}" stroke="#0f2a44" stroke-width=".8"/>`;
    });
    s += '<text x="12" y="1.6" font-size="3.2" font-weight="700" text-anchor="middle" fill="#0f2a44">N</text>';
    return svg(s, '0 -1 24 25');
  }

  function elevation(e) {
    const above = !!(e && e.lowerBound), below = !!(e && e.upperBound);
    const shade = above && !below ? '<path d="M12 3 17.5 12h-11z" fill="#0f2a44"/>' : below && !above ? '<path d="M6.5 12h11L22 20H2z" fill="#0f2a44"/>' : '<path d="M12 3 22 20H2z" fill="#0f2a44"/>';
    return svg(`<path d="M12 3 22 20H2z" fill="#fff" stroke="#0f2a44" stroke-width="1.4" stroke-linejoin="round"/>${shade}<line x1="1" y1="12" x2="23" y2="12" stroke="#0f2a44" stroke-width="1" stroke-dasharray="2 1.5"/>`);
  }

  const trend = (t) => {
    const r = { increasing: -40, steady: 0, decreasing: 40 }[t];
    if (r == null) return '';
    return svg(`<g transform="rotate(${r} 12 12)"><line x1="4" y1="12" x2="18" y2="12" stroke="#0f2a44" stroke-width="2.4" stroke-linecap="round"/><path d="M14 7l5 5-5 5" fill="none" stroke="#0f2a44" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g>`);
  };

  return { weather, thermo, wind, snowflake, freezing, car, dangerMountain, problem, aspects, elevation, trend, DANGER };
})();
