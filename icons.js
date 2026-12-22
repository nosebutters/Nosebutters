/* Small coloured SVG icons, drawn in code so they work offline. */
window.Icons = (() => {
  'use strict';
  const C = {
    sun: '#E08A00', moon: '#E0A800', cloud: '#8AA3BC', dark: '#5B7A99',
    rain: 'var(--rain, #2447B8)', snow: 'var(--snow, #17B1DE)', storm: '#8e5bd6', fog: '#a9b6c3',
    warm: '#D64545', cold: '#1E7FD6', wind: '#0E9488', ice: '#1E7FD6'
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
  const drops = (col) => `<g stroke="${col}" stroke-width="2.4" stroke-linecap="round"><line x1="8.2" y1="18.6" x2="6.6" y2="23"/><line x1="13" y1="18.6" x2="11.4" y2="23"/><line x1="17.8" y1="18.6" x2="16.2" y2="23"/></g>`;
  const star = (x, y, r = 2.4) => [0, 60, 120].map((d) => { const a = d * Math.PI / 180, c = (Math.sin(a) * r).toFixed(1), e = (Math.cos(a) * r).toFixed(1); return `<path d="M${x - c} ${y - e}L${x + +c} ${y + +e}"/>`; }).join('');
  const flakes = () => `<g stroke="${C.snow}" stroke-width="1.7" stroke-linecap="round" fill="none">${star(8, 20.6, 3)}${star(16.4, 20.6, 3)}</g>`;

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
  const car = () => svg(`<path d="M3 17v-5l2.5-6h13l2.5 6v5z" fill="#2f80ed"/><path d="M6.5 11l1.6-3.5h7.8l1.6 3.5z" fill="#d6eefa"/><circle cx="8" cy="17" r="1.8" fill="#0f2a44"/><circle cx="16" cy="17" r="1.8" fill="#0f2a44"/>`);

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
    s += '<text x="12" y="0.6" font-size="5.6" font-weight="700" text-anchor="middle" fill="#0f2a44">N</text>';
    return svg(s, '0 -4 24 27');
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


  // ---- more weather + access ----
  const sunrise = () => svg(`<path d="M5 17a7 7 0 0 1 14 0z" fill="${C.sun}"/><line x1="2" y1="19" x2="22" y2="19" stroke="${C.dark}" stroke-width="2" stroke-linecap="round"/><g stroke="${C.sun}" stroke-width="2" stroke-linecap="round"><line x1="12" y1="3" x2="12" y2="6"/><line x1="4" y1="9" x2="6" y2="10.5"/><line x1="20" y1="9" x2="18" y2="10.5"/></g>`);
  const depth = () => svg(`<rect x="3" y="13" width="18" height="8" rx="2" fill="#d6eefa" stroke="${C.snow}" stroke-width="1.5"/><g stroke="#0f2a44" stroke-width="1.6" stroke-linecap="round"><line x1="18" y1="3" x2="18" y2="21"/><line x1="16" y1="7" x2="18" y2="7"/><line x1="16" y1="11" x2="18" y2="11"/><line x1="16" y1="15" x2="18" y2="15"/></g>`);
  const eye = () => svg(`<path d="M2 12s3.8-6 10-6 10 6 10 6-3.8 6-10 6S2 12 2 12z" fill="none" stroke="${C.wind}" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="${C.wind}"/>`);
  const cloudBase = () => svg(`<path d="M6 11h11a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6-1A4 4 0 0 0 6 11z" fill="${C.cloud}"/><line x1="2" y1="14" x2="22" y2="14" stroke="${C.dark}" stroke-width="1.6" stroke-dasharray="3 2"/><path d="M2 22l6-6 4 3 3-3 7 6z" fill="#d5dee7"/>`);
  const snowLine = () => svg(`<path d="M2 21 9 8l4 5 3-4 6 12z" fill="#d5dee7"/><path d="M9 8l2.4 3H6.7zM16 9l2.2 4h-4.4z" fill="#fff" stroke="${C.snow}" stroke-width="1"/><line x1="1" y1="12.5" x2="23" y2="12.5" stroke="${C.snow}" stroke-width="2"/>`);
  const phone = (col = '#e4572e') => svg(`<path d="M6.6 3h3l1.5 4.5-2 1.5a12 12 0 0 0 5.9 5.9l1.5-2L21 14.4v3c0 1.4-1.2 2.6-2.6 2.5C10.6 19.5 4.5 13.4 4 5.6 4 4.2 5.2 3 6.6 3z" fill="${col}"/>`);
  const hut = () => svg(`<path d="M3 12 12 4l9 8" fill="none" stroke="#8a5a2b" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M5.5 10.5V20h13v-9.5" fill="#c98b4f"/><rect x="10" y="14" width="4" height="6" fill="#6b4020"/>`);
  const parking = () => svg(`<rect x="3" y="3" width="18" height="18" rx="4" fill="#2f80ed"/><path d="M9.5 17V7h3.5a3 3 0 0 1 0 6H9.5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/>`);
  const rescue = () => svg(`<rect x="3" y="3" width="18" height="18" rx="4" fill="#e4572e"/><path d="M10 6.5h4v3.5h3.5v4H14v3.5h-4V14H6.5v-4H10z" fill="#fff"/>`);
  const warn = () => svg(`<path d="M12 3 22.5 21h-21z" fill="#ffb020" stroke="#c77700" stroke-width="1" stroke-linejoin="round"/><line x1="12" y1="9.5" x2="12" y2="14.5" stroke="#0f2a44" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="17.6" r="1.3" fill="#0f2a44"/>`);
  const windUp = () => svg(`<path d="M2 21 9 9l3.5 5L16 6l6 15z" fill="#d5dee7"/><g fill="none" stroke="${C.wind}" stroke-width="1.8" stroke-linecap="round"><path d="M10 3h7a2 2 0 1 0-2-2"/><path d="M6 6h6"/></g>`);

  // ---- design D: stroke icons, one colour each ----
  const S = (col, body) => svg(`<g fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</g>`);
  const line = {
    stability: () => S('#6B5BD6', '<path d="M3 8l9-4 9 4-9 4z"/><path d="M3 12l9 4 9-4"/><path d="M3 16l9 4 9-4"/>'),
    slide: () => S('#1E7FD6', '<path d="M3 5l18 14H3z"/><path d="M12 5.5h8M16.5 2l3.5 3.5L16.5 9"/>'),
    up: () => S('#0E9488', '<path d="M3 20 20 6"/><path d="M12.5 5.5H20.5V13.5"/>'),
    down: () => S('#1E7FD6', '<path d="M3 5 20 19"/><path d="M20.5 11.5V19.5H12.5"/>'),
    length: () => S('#5B7A99', '<circle cx="5" cy="18.5" r="2.5"/><circle cx="19" cy="5.5" r="2.5"/><path d="M7.5 18.5h8a3.25 3.25 0 0 0 0-6.5h-7a3.25 3.25 0 0 1 0-6.5h8"/>'),
    clock: () => S('#E08A00', '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>'),
    steep: () => S('#D64545', '<path d="M3 20h18L16 4z"/><path d="M8.5 20a6 6 0 0 0-1.6-4"/>'),
    peak: () => S('#6B5BD6', '<path d="M2 21 11 9l9 12z"/><path d="M11 9V2.5l6 2.2-6 2.2"/>'),
    often: () => S('#0E9488', '<circle cx="6" cy="17" r="1.6"/><circle cx="12" cy="11" r="1.6"/><circle cx="18" cy="6" r="1.6"/><circle cx="17" cy="16" r="1.6"/><circle cx="8" cy="8" r="1.6"/>'),
    size: () => S('#D64545', '<path d="M3 20 12 5l9 15z"/><path d="M8 20l4-7 4 7"/>'),
    temp: (t) => S(t <= 0 ? '#1E7FD6' : '#D64545', '<path d="M10 4a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z"/><path d="M12 9v6"/>'),
    wind: () => S('#0E9488', '<path d="M3 9h11a3 3 0 1 0-3-3"/><path d="M3 14h15a3 3 0 1 1-3 3"/><path d="M3 19h7"/>'),
    windUp: () => S('#0E9488', '<path d="M3 13h9a3 3 0 1 0-3-3"/><path d="M3 18h12"/><path d="M18 21V7"/><path d="M15 10l3-3 3 3"/>'),
    snow: () => S('var(--snow, #17B1DE)', '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5"/>'),
    depth: () => S('#1E7FD6', '<path d="M3 15c3-2 6 2 9 0s6 2 9 0"/><path d="M3 20h18"/><path d="M12 3v9"/><path d="M9.5 9.5 12 12l2.5-2.5"/>'),
    freezing: () => S('#D64545', '<path d="M8 4a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z"/><path d="M15 8h6M15 12h4"/>'),
    vis: () => S('#6B5BD6', '<path d="M2 12s3.8-6 10-6 10 6 10 6-3.8 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    sun: () => S('#E08A00', '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    cloud: () => S('#5B7A99', '<path d="M7 18h10.5a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.6-1.2A4.6 4.6 0 0 0 7 18z"/><path d="M3 21h18" stroke-dasharray="2 3"/>'),
    snowLine: () => S('#1E7FD6', '<path d="M2 20 9 8l4 6 3-4 6 10z"/><path d="M1 13h22" stroke-dasharray="3 2"/>'),
    car: () => S('#2E9E5B', '<path d="M5 17H3v-5l2.5-6h13L21 12v5h-2"/><path d="M9 17h6"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/><path d="M5 12h14"/>'),
    phone: () => S('#D64545', '<path d="M6.6 3h3l1.5 4.5-2 1.5a12 12 0 0 0 5.9 5.9l1.5-2L21 14.4v3c0 1.4-1.2 2.6-2.6 2.5C10.6 19.5 4.5 13.4 4 5.6 4 4.2 5.2 3 6.6 3z"/>'),
    drop: () => S('#1E7FD6', '<path d="M12 3c4 4.8 6.5 7.8 6.5 11.3a6.5 6.5 0 0 1-13 0C5.5 10.8 8 7.8 12 3z"/>'),
    trips: () => S('#A0622D', '<rect x="4" y="5" width="16" height="16" rx="3"/><path d="M4 10h16M8.5 3v4M15.5 3v4M8.5 15.5l2.5 2.3 4.5-4.6"/>'),
    hut: () => S('#A0622D', '<path d="M3 12 12 4l9 8"/><path d="M5.5 10.5V20h13v-9.5"/><path d="M10 20v-5h4v5"/>'),
    parking: () => S('#1E7FD6', '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M9.5 17V7h3.5a3 3 0 0 1 0 6H9.5"/>'),
    road: () => S('#E08A00', '<path d="M12 3 22 21H2z"/><path d="M12 10v5"/><path d="M12 18h.01"/>'),
    pen: () => S('#5B7A99', '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M13 8l3 3"/>'),
    share: () => S('#0f2a44', '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>')
  };

  return { line, sunrise, depth, eye, cloudBase, snowLine, phone, hut, parking, rescue, warn, windUp, weather, thermo, wind, snowflake, freezing, car, dangerMountain, problem, aspects, elevation, trend, DANGER };
})();
