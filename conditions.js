/* Weather (Open-Meteo) and avalanche danger (EAWS / Meteo Romania) for a spot. */
window.Conditions = (() => {
  'use strict';

  // Every download has a time limit. On a weak signal, or when the phone has just woken up, a request can stay open
  // for good, and everything that waits for it would too. One that takes too long is asked again once. 404 gives null.
  async function json(url) {
    let last;
    for (const ms of [8e3, 15e3]) {
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout(ms) });
        if (r.status === 404) return null;
        if (!r.ok) throw new Error(`${r.status} ${url}`);
        return await r.json();
      } catch (e) { if (e.name !== 'TimeoutError' && e.name !== 'AbortError') throw e; last = e; }
    }
    throw last;
  }

  // ---------- weather ----------
  const WX_WORDS = [
    [[0], 'Clear'], [[1], 'Mostly clear'], [[2], 'Partly cloudy'], [[3], 'Cloudy'],
    [[45, 48], 'Fog'], [[51, 53, 55, 56, 57], 'Drizzle'], [[61, 63, 65, 66, 67], 'Rain'],
    [[71, 73, 75, 77], 'Snow'], [[80, 81, 82], 'Showers'], [[85, 86], 'Snow showers'],
    [[95, 96, 99], 'Thunderstorm']
  ];
  const wxWord = (c) => (WX_WORDS.find(([codes]) => codes.includes(c)) || [0, ''])[1];
  const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const dirName = (deg) => DIRS[Math.round(deg / 45) % 8];

  // Wind on open summits and ridges at this height. The usual "10 m" forecast sees smoothed-out mountains and
  // misses most of the wind up there; checked against the summit stations (Omu, Țarcu, Ceahlău, Călimani), the wind
  // of the free air at the same height is about twice as close. 850 hPa is near 1500 m, 700 hPa near 3000 m.
  function ridgeWind(H, i, alt) {
    const lo = H.wind_speed_850hPa && H.wind_speed_850hPa[i], hi = H.wind_speed_700hPa && H.wind_speed_700hPa[i];
    if (alt == null || alt < 1400 || lo == null || hi == null) return null;
    return Math.max(H.wind_speed_10m[i] || 0, lo + (hi - lo) * Math.min(1, Math.max(0, (alt - 1500) / 1500)));
  }

  // One request for a list of places: [{ lat, lng }]. Gives one answer per place, in the same order.
  async function weatherFor(list) {
    // Open-Meteo adjusts temperatures to the real terrain height at this point.
    const url = 'https://api.open-meteo.com/v1/forecast'
      + `?latitude=${list.map((s) => s.lat.toFixed(4)).join(',')}&longitude=${list.map((s) => s.lng.toFixed(4)).join(',')}`
      + '&current=apparent_temperature,temperature_2m,wind_speed_10m,wind_gusts_10m,wind_direction_10m,weather_code,is_day'
      + '&hourly=temperature_2m,weather_code,snowfall,precipitation,wind_speed_10m,wind_gusts_10m,freezing_level_height,is_day,snow_depth,visibility,dew_point_2m,wind_speed_850hPa,wind_speed_700hPa'
      + '&daily=precipitation_probability_max,uv_index_max,sunrise,sunset,daylight_duration,weather_code,temperature_2m_max,temperature_2m_min,snowfall_sum,wind_gusts_10m_max'
      + '&past_days=1&forecast_days=7&timezone=auto';
    // (the API also returns the terrain height it used, as j.elevation)
    const j = await json(url);
    return (Array.isArray(j) ? j : [j]).map(readWeather);
  }
  const weather = async (lat, lng) => (await weatherFor([{ lat, lng }]))[0];

  function readWeather(j) {
    const now = new Date(j.current.time).getTime();
    const times = j.hourly.time.map((t) => new Date(t).getTime());
    let snow24 = 0, frz = null, cur = -1;
    const snowNext = { h24: 0, d3: 0, d6: 0 }; // forecast snowfall from now, cm
    times.forEach((t, i) => {
      if (t <= now && t > now - 24 * 3600e3) snow24 += j.hourly.snowfall[i] || 0;
      if (t > now) { const v = j.hourly.snowfall[i] || 0; if (t <= now + 24 * 3600e3) snowNext.h24 += v; if (t <= now + 72 * 3600e3) snowNext.d3 += v; if (t <= now + 144 * 3600e3) snowNext.d6 += v; }
      if (cur < 0 && t >= now - 3599e3) cur = i;
    });
    const H = j.hourly, at = (k) => (cur >= 0 ? H[k][cur] : null);
    frz = at('freezing_level_height');
    // Cloud base estimate: about 125 m per degree between air and dew point, above this point.
    const spread = at('temperature_2m') - at('dew_point_2m');
    const cloudBase = spread != null && !isNaN(spread) ? Math.round((j.elevation + Math.max(0, spread) * 125) / 50) * 50 : null;
    const ti = j.daily.time.indexOf(j.current.time.slice(0, 10));
    const sunOn = (i) => (i >= 0 && j.daily.sunrise[i] ? { rise: j.daily.sunrise[i], set: j.daily.sunset[i], daylight: j.daily.daylight_duration[i] } : null);
    const sun = sunOn(ti), sunNext = ti >= 0 ? sunOn(ti + 1) : null;

    // Skip yesterday (past_days=1) in the daily list.
    const today = j.current.time.slice(0, 10);
    const days = j.daily.time.map((d, i) => ({
      date: d, code: j.daily.weather_code[i],
      word: wxWord(j.daily.weather_code[i]),
      max: j.daily.temperature_2m_max[i], min: j.daily.temperature_2m_min[i],
      snow: j.daily.snowfall_sum[i], gust: j.daily.wind_gusts_10m_max[i]
    })).filter((d) => d.date >= today).slice(0, 4);

    // Next 24 hours, starting with the current hour.
    const hours = [];
    times.forEach((t, i) => {
      if (t >= now - 3599e3 && hours.length < 24) {
        const h = j.hourly;
        hours.push({ time: h.time[i], temp: h.temperature_2m[i], code: h.weather_code[i], isDay: h.is_day[i],
          snow: h.snowfall[i], rain: h.precipitation[i], wind: h.wind_speed_10m[i], gust: h.wind_gusts_10m[i], vis: h.visibility[i], ridge: ridgeWind(h, i, j.elevation) });
      }
    });

    // The same hour yesterday, to say what changed.
    const y = cur >= 24 ? { temp: H.temperature_2m[cur - 24], wind: H.wind_speed_10m[cur - 24] } : null;

    // When this was fetched: offline, the last saved answer comes back and must not pass for a fresh one.
    const off = j.utc_offset_seconds ?? -new Date().getTimezoneOffset() * 60;
    const fetched = Math.min(Date.now(), Date.parse(`${j.current.time}Z`) - off * 1000);

    return {
      at: fetched, off, yesterday: y, code: j.current.weather_code, isDay: j.current.is_day, hours, sun, sunNext, cloudBase,
      elevation: j.elevation,
      snowDepth: at('snow_depth'), visibility: at('visibility'),
      // Snow usually falls down to roughly 300 m below the freezing level.
      snowLine: frz != null ? Math.max(0, Math.round((frz - 300) / 50) * 50) : null,
      ridge: cur >= 0 ? ridgeWind(H, cur, j.elevation) : null, wind3000: at('wind_speed_700hPa'),
      temp: j.current.temperature_2m, feels: j.current.apparent_temperature,
      rainChance: ti >= 0 && j.daily.precipitation_probability_max ? j.daily.precipitation_probability_max[ti] : null,
      uv: ti >= 0 && j.daily.uv_index_max ? j.daily.uv_index_max[ti] : null,
      wind: j.current.wind_speed_10m, gust: j.current.wind_gusts_10m,
      windDir: dirName(j.current.wind_direction_10m),
      word: wxWord(j.current.weather_code),
      snow24, snowNext, frz, days
    };
  }

  // The forecast hours that are still to come, for an answer that may have been saved a while ago.
  function ahead(w) {
    const now = new Date(Date.now() + (w.off ?? -new Date().getTimezoneOffset() * 60) * 1000).toISOString().slice(0, 13);
    return (w.hours || []).filter((h) => h.time.slice(0, 13) >= now);
  }

  // ---------- avalanche ----------
  // Meteo Romania (ANM) massifs, as used in the EAWS feed. A few points along each range.
  const RO_REGIONS = {
    'RO-1': { name: 'Rodnei', pts: [[47.58, 24.55], [47.57, 24.80], [47.55, 25.00]] },
    'RO-2': { name: 'Bistriței, Ceahlău, Călimani', pts: [[47.10, 25.25], [47.35, 25.35], [46.98, 25.95], [47.45, 25.70]] },
    'RO-3': { name: 'Bucegi', pts: [[45.40, 25.47], [45.48, 25.45], [45.53, 25.25]] },
    'RO-4': { name: 'Făgăraș', pts: [[45.60, 24.35], [45.60, 24.60], [45.60, 24.80], [45.55, 25.05]] },
    'RO-5': { name: 'Parâng, Șureanu', pts: [[45.36, 23.55], [45.40, 23.75], [45.58, 23.50]] },
    'RO-6': { name: 'Țarcu, Godeanu', pts: [[45.28, 22.53], [45.27, 22.75], [45.36, 22.88]] },
    'RO-7': { name: 'Vlădeasa, Muntele Mare, Gilău', pts: [[46.75, 22.80], [46.50, 23.25], [46.60, 23.00]] }
  };
  const LEVELS = { low: 1, moderate: 2, considerable: 3, high: 4, very_high: 5 };
  const LEVEL_NAMES = ['', 'Low', 'Moderate', 'Considerable', 'High', 'Very high'];
  const PROBLEMS = {
    new_snow: 'new snow', wind_slab: 'wind slabs', persistent_weak_layers: 'weak layers',
    wet_snow: 'wet snow', gliding_snow: 'gliding snow', cornices: 'cornices'
  };

  function km(a, b) {
    const r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLng = (b[1] - a[1]) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
  }

  function romanianRegion(lat, lng) {
    let best = null;
    for (const [id, reg] of Object.entries(RO_REGIONS)) {
      for (const p of reg.pts) {
        const d = km([lat, lng], p);
        if (!best || d < best.d) best = { id, name: reg.name, d };
      }
    }
    return best && best.d < 35 ? best : null;
  }

  const isoDay = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 10);

  // Everywhere else in the EAWS feed: a box around each warning service's area [west, south, east, north].
  // The exact region inside it comes from the official region shapes.
  const SERVICES = {
    'AT-02': [12.66, 46.37, 15.07, 47.13], 'AT-03': [14.47, 47.42, 16.37, 48.17], 'AT-04': [13.44, 47.46, 14.77, 47.97],
    'AT-05': [12.08, 46.94, 14, 47.83], 'AT-06': [13.56, 46.64, 16.17, 47.83], 'AT-07': [10.1, 46.65, 12.96, 47.74],
    'AT-08': [9.53, 46.84, 10.24, 47.6], CH: [5.95, 45.82, 10.49, 47.81], 'DE-BY': [9.97, 47.27, 13.1, 47.83],
    FR: [-1.31, 41.7, 9.28, 46.41], 'IT-21': [6.63, 44.06, 8.7, 46.46], 'IT-23': [6.8, 45.47, 7.94, 45.99],
    'IT-25': [8.63, 44.68, 10.82, 46.63], 'IT-32-BZ': [10.38, 46.22, 12.48, 47.09], 'IT-32-TN': [10.45, 45.67, 11.96, 46.53],
    'IT-34': [10.71, 45.53, 12.73, 46.68], 'IT-36': [12.32, 45.98, 13.72, 46.65], SI: [13.38, 45.42, 16.08, 46.66],
    SK: [18.59, 48.79, 20.32, 49.3], 'PL-12': [19.76, 49.18, 20.13, 49.3]
  };
  const SLF = 'https://whiterisk.ch/en/conditions';

  // One download per address, kept for a while (`mins`); a failed one is forgotten so it can be tried again.
  const kept = new Map();
  function getJson(url, mins) {
    const hit = kept.get(url);
    if (hit && Date.now() - hit.at < mins * 60e3) return hit.p;
    const p = json(url);
    kept.set(url, { at: Date.now(), p });
    p.catch(() => kept.delete(url));
    return p;
  }

  const inRing = (x, y, ring) => {
    let on = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) on = !on;
    }
    return on;
  };
  const inShape = (x, y, g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
    .some(([outer, ...holes]) => inRing(x, y, outer) && !holes.some((h) => inRing(x, y, h)));

  // Which warning region is this point in? { id, name, svc } or null.
  async function regionAt(lat, lng) {
    const ro = romanianRegion(lat, lng);
    if (ro) return { id: ro.id, name: ro.name, svc: 'RO' };
    const today = isoDay(new Date());
    const near = Object.keys(SERVICES).filter((k) => { const [w, s, e, n] = SERVICES[k]; return lng >= w && lng <= e && lat >= s && lat <= n; });
    const found = await Promise.all(near.map(async (svc) => {
      const j = await getJson(`https://regions.avalanches.org/micro-regions/${svc}_micro-regions.geojson.json`, 1440);
      const f = j && j.features.find(({ properties: p, geometry }) => !(p.start_date > today) && !(p.end_date && p.end_date < today) && inShape(lng, lat, geometry));
      return f ? { id: f.properties.id, name: '', svc } : null;
    }));
    return found.find(Boolean) || null;
  }
  const regionName = async (id) => { try { return (await getJson('https://regions.avalanches.org/micro-regions_names/en.json', 1440))[id] || id; } catch { return id; } };

  // The feed is filed by day; when no day is asked for, fall back a couple of days if today's isn't there yet.
  const FEED = 'https://static.avalanche.report/eaws_bulletins';
  async function bulletinFor(reg, day) {
    let failed = null;
    for (let back = 0; back < (day ? 1 : 3); back++) {
      const d = day || isoDay(new Date(Date.now() - back * 86400e3));
      try {
        // The Swiss file is close to 5 MB, too much for a phone on the mountain: only the levels are read there.
        if (reg.svc === 'CH') {
          const j = await getJson(`${FEED}/${d}/${d}.ratings.json`, 30);
          if (j) return { level: j.maxDangerRatings[reg.id] || 0 };
        } else {
          const j = await getJson(`${FEED}/${d}/${d}-${reg.svc}.json`, 30);
          if (j) return j.bulletins.find((x) => x.regions.some((r) => r.regionID === reg.id)) || null;
        }
      } catch (e) { failed = e; /* try the day before */ }
    }
    if (failed) throw failed;
    return null;
  }
  // Romania: the shared feed leaves the forecasters' texts out, so they come from a copy of the official PDF
  // that a small job in this repository renews a few times a day (tools/anm.mjs).
  const ANM = 'https://raw.githubusercontent.com/nosebutters/Tura/claude/project-thread-hxdkrw/data/anm.json';
  const RO_STATIONS = [['Vârful Omu', 45.446, 25.457, 2504], ['Bâlea Lac', 45.604, 24.615, 2070], ['Țarcu', 45.281, 22.533, 2180], ['Cuntu', 45.300, 22.502, 1456], ['Păltiniș', 45.657, 23.934, 1454],
    ['Parâng', 45.388, 23.464, 1561], ['Predeal', 45.506, 25.584, 1090], ['Fundata', 45.431, 25.272, 1384], ['Sinaia', 45.355, 25.515, 1510], ['Lăcăuți', 45.824, 26.376, 1776], ['Penteleu', 45.603, 26.410, 1632],
    ['Bucin', 46.649, 25.296, 1282], ['Călimani', 47.098, 25.246, 2022], ['Ceahlău', 46.978, 25.950, 1897], ['Vârful Iezer', 47.603, 24.650, 1785], ['Stâna de Vale', 46.690, 22.623, 1108],
    ['Semenic', 45.181, 22.056, 1432], ['Vlădeasa', 46.759, 22.795, 1836], ['Băișoara', 46.536, 23.310, 1360], ['Roșia Montană', 46.318, 23.139, 1196]];
  const bare = (s) => s.normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase();
  async function fromPdf(reg, lat, lng) {
    const j = await getJson(ANM, 30), now = Date.now();
    const b = j && (j.bulletins.find((x) => Date.parse(x.from) <= now && Date.parse(x.until) > now) || j.bulletins.find((x) => Date.parse(x.until) > now - 6 * 3600e3));
    const r = b && b.reports.find((x) => x.regions.includes(reg.id)); if (!r) return null;
    const near = b.stations.map((s) => { const k = RO_STATIONS.find((x) => bare(x[0]) === bare(s.name)); return k && { name: k[0], alt: k[3], cm: s.cm, km: km([lat, lng], [k[1], k[2]]) }; })
      .filter((s) => s && s.km < 70).sort((x, y) => x.km - y.km).slice(0, 4);
    const range = (above) => { const t = b.temps.filter((x) => x.above === above); return t.length ? `${above ? 'Peste' : 'Sub'} ${t[0].at} m: ${Math.min(...t.map((x) => x.lo))}…${Math.max(...t.map((x) => x.hi))}°C` : ''; };
    const more = [range(true), range(false), b.zero && `Izoterma 0°: ${b.zero}`].filter(Boolean).join('\n');
    return { activity: r.activity, snowpack: r.snowpack, weather: [b.weather, more].filter(Boolean).join('\n'), stations: near, measured: b.measured || '' };
  }
  const levelOf = (b) => (b ? b.level ?? Math.max(0, ...(b.dangerRatings || []).map((r) => LEVELS[r.mainValue] || 0)) : 0);

  // Danger level on another day ('YYYY-MM-DD') for a region id returned by avalanche(); null when unknown.
  async function levelOn(a, day) {
    const b = await bulletinFor({ id: a.regionId, svc: a.svc }, day).catch(() => null);
    return levelOf(b) || null;
  }

  async function avalanche(lat, lng) {
    const reg = await regionAt(lat, lng);
    if (!reg) return { kind: 'none', note: 'No avalanche report for this area.' };
    const b = await bulletinFor(reg);
    const named = b && b.regions && b.regions.find((r) => r.regionID === reg.id);
    const region = reg.name || (named && named.name) || await regionName(reg.id);
    const level = levelOf(b);
    if (!level) return { kind: 'none', region, note: 'No current bulletin for this area.' };
    if (reg.svc === 'CH') {
      return { kind: 'rating', level, levelName: LEVEL_NAMES[level], above: level, below: level, splitAt: null, problems: [],
        regionId: reg.id, svc: reg.svc, region, highlight: 'Open the SLF bulletin for the slopes and heights affected', url: SLF, source: 'SLF bulletin' };
    }

    const metres = (v) => (/^\d+$/.test(v || '') ? +v : null);
    const place = (e) => (e.lowerBound ? (metres(e.lowerBound) ? `Above ${e.lowerBound} m` : 'Above the treeline')
      : e.upperBound ? (metres(e.upperBound) ? `Below ${e.upperBound} m` : 'Below the treeline') : 'All heights');
    const problems = (b.avalancheProblems || []).map((p) => {
      const e = p.elevation || {};
      return {
        type: p.problemType,
        name: (PROBLEMS[p.problemType] || p.problemType.replace(/_/g, ' ')).replace(/^./, (x) => x.toUpperCase()),
        level: LEVELS[p.dangerRatingValue] || 0,
        aspects: p.aspects || [],
        elevation: e, where: place(e),
        size: p.avalancheSize, frequency: p.frequency, stability: p.snowpackStability,
        slide: p.customData && p.customData.ALBINA && p.customData.ALBINA.avalancheType
      };
    }).sort((x, y) => y.level - x.level);

    // Danger above and below the height the forecasters split at, if they did.
    const max = (list) => Math.max(0, ...list.map((r) => LEVELS[r.mainValue] || 0));
    const rs = b.dangerRatings || [], hi = rs.filter((r) => r.elevation && r.elevation.lowerBound), lo = rs.filter((r) => r.elevation && r.elevation.upperBound);
    let splitAt = null, above = level, below = level;
    if (hi.length && lo.length) {
      splitAt = metres(hi[0].elevation.lowerBound);
      if (splitAt) { above = max(hi); below = max(lo); }
    } else {
      const split = (problems.find((p) => p.elevation.lowerBound) || problems.find((p) => p.elevation.upperBound) || {}).elevation;
      splitAt = split && metres(split.lowerBound || split.upperBound);
      const lvl = (f) => Math.max(0, ...problems.filter(f).map((p) => p.level));
      if (splitAt) { above = lvl((p) => !p.elevation.upperBound) || level; below = lvl((p) => !p.elevation.lowerBound); }
    }

    // Plain text with one line per paragraph. Empty fields come as a lone "." from some services.
    const clean = (t) => {
      const x = (t || '').replace(/<(br|\/p)\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
      return x.length > 3 ? x : '';
    };
    const said = (k, x = b) => clean(x && x[k] && x[k].comment);
    const tend = (b.tendency || [])[0], alb = (b.customData && b.customData.ALBINA) || {};
    // The Romanian texts sometimes stay the same for a week while the levels move on: say so, and leave out their old weather.
    let stale = false;
    if (reg.svc === 'RO' && said('avalancheActivity')) {
      const was = await bulletinFor(reg, isoDay(new Date(Date.now() - 3 * 864e5))).catch(() => null);
      stale = said('avalancheActivity', was) === said('avalancheActivity');
    }
    const words = { activity: said('avalancheActivity'), snowpack: said('snowpackStructure'), weather: reg.svc === 'RO' ? '' : said('weatherForecast'), next: clean(tend && tend.highlights), stale };
    let snow = null;
    if (reg.svc === 'RO') {
      const pdf = await fromPdf(reg, lat, lng).catch(() => null);
      if (pdf) {
        Object.assign(words, { activity: pdf.activity || words.activity, snowpack: pdf.snowpack || words.snowpack, weather: pdf.weather, stale: false });
        if (pdf.stations.length) snow = { list: pdf.stations, when: pdf.measured };
      }
    }
    // Past levels, where the service sends them along.
    const prog = alb.tendencyProgression, past = prog && prog.dangerRatings && prog.dangerRatings[reg.id];
    const history = past ? Object.fromEntries(prog.dates.map((d, i) => [d, LEVELS[past[i]] || 0])) : null;
    // Some services rate the morning and the rest of the day apart.
    const part = (k) => max(rs.filter((r) => r.validTimePeriod === k || r.validTimePeriod === 'all_day' || !r.validTimePeriod));
    const parts = part('earlier') && part('later') && part('earlier') !== part('later') ? [part('earlier'), part('later')] : null;
    const from = (b.source && b.source.provider) || {};
    return {
      kind: 'rating', level, levelName: LEVEL_NAMES[level],
      above, below, splitAt, problems, words, snow, history, parts, patterns: (b.customData && b.customData.LWD_Tyrol && b.customData.LWD_Tyrol.dangerPatterns) || [],
      tendency: tend && tend.tendencyType, regionId: reg.id, svc: reg.svc,
      region,
      issued: b.publicationTime || null,
      until: b.validTime && new Date(b.validTime.endTime),
      highlight: clean(b.avalancheActivity && b.avalancheActivity.highlights),
      url: from.website || (reg.svc === 'RO' ? 'https://www.meteoromania.ro/' : 'https://www.avalanches.org/'),
      source: reg.svc === 'RO' ? 'Meteo Romania bulletin (PDF)' : `${from.name || 'Official'} bulletin`
    };
  }

  // Full 7-day hourly forecast for the detailed weather screen.
  async function detail(lat, lng) {
    const url = 'https://api.open-meteo.com/v1/forecast'
      + `?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}`
      + '&hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,snowfall,weather_code,'
      + 'cloud_cover,wind_speed_10m,wind_gusts_10m,wind_direction_10m,freezing_level_height,visibility,is_day,wind_speed_850hPa,wind_speed_700hPa'
      + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum,'
      + 'precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,sunrise,sunset'
      + '&forecast_days=7&timezone=auto';
    const j = await json(url);
    const H = j.hourly;
    const hours = H.time.map((t, i) => ({
      time: t, temp: H.temperature_2m[i], feels: H.apparent_temperature[i], prob: H.precipitation_probability[i],
      precip: H.precipitation[i], snow: H.snowfall[i], code: H.weather_code[i], cloud: H.cloud_cover[i],
      wind: H.wind_speed_10m[i], gust: H.wind_gusts_10m[i], dir: H.wind_direction_10m[i],
      frz: H.freezing_level_height[i], vis: H.visibility[i], isDay: H.is_day[i], ridge: ridgeWind(H, i, j.elevation)
    }));
    const D = j.daily;
    const days = D.time.map((d, i) => ({
      date: d, code: D.weather_code[i], word: wxWord(D.weather_code[i]), max: D.temperature_2m_max[i], min: D.temperature_2m_min[i],
      precip: D.precipitation_sum[i], snow: D.snowfall_sum[i], prob: D.precipitation_probability_max[i],
      wind: D.wind_speed_10m_max[i], gust: D.wind_gusts_10m_max[i], rise: D.sunrise[i], set: D.sunset[i]
    }));
    return { hours, days, elevation: j.elevation, now: j.current_weather ? j.current_weather.time : null };
  }

  // When to turn back: two hours before dark, or sooner when the forecast turns bad first.
  // hours: [{ time, gust, temp, code, snow }], set and from: Date. Gives { at, why }.
  function turnBack({ hours, set, from, ski }) {
    let at = new Date(Math.floor((set - 2 * 3600e3) / 300e3) * 300e3);
    for (const h of hours) {
      const t = new Date(h.time), now = new Date(Math.max(t, from));
      if (+t + 3600e3 <= +from) continue;
      if (t >= at) break;
      if (h.code >= 95) return { at: new Date(Math.max(from, t - 3600e3)), why: 'thunderstorms are forecast' };
      if (h.gust >= 60) return { at: now, why: `gusts reach ${Math.round(h.gust)} km/h` };
      if (ski && h.temp >= 2 && h.code <= 2 && t.getHours() >= 10) return { at: now, why: 'the snow turns wet in the sun' };
      if ((h.snow || 0) >= 2) return { at: now, why: 'heavy snowfall starts' };
    }
    return { at, why: 'two hours before dark' };
  }

  // The same place asked again within 10 minutes reuses the answer already in memory.
  const memo = (fn) => { const m = new Map(); return (lat, lng) => {
    const k = `${lat.toFixed(3)},${lng.toFixed(3)}`, hit = m.get(k);
    if (hit && Date.now() - hit.at < 10 * 60e3) return hit.p;
    const p = fn(lat, lng); m.set(k, { at: Date.now(), p }); p.catch(() => m.delete(k));
    if (m.size > 30) m.delete(m.keys().next().value);
    return p;
  }; };
  // What falls in one hour, in one unit for each kind: snow always in cm, rain in mm. Next to nothing counts as nothing.
  function fall(code, snow, water) {
    const snowy = [71, 73, 75, 77, 85, 86].includes(code) || (snow || 0) >= 0.1, cm = Math.max(snow || 0, snowy ? (water || 0) * 0.7 : 0); // 1 mm of water is about 0.7 cm of snow, as in the forecast itself
    if (snowy) return cm >= 0.15 ? { snow: true, text: `${cm.toFixed(1)} cm` } : null;
    return (water || 0) >= 0.15 ? { snow: false, text: `${water.toFixed(1)} mm` } : null;
  }

  return { json, fall, weather: memo(weather), weatherFor, ahead, regionAt, avalanche, levelOn, turnBack, detail: memo(detail), wxWord, LEVEL_NAMES };
})();
