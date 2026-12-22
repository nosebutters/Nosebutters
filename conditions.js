/* Weather (Open-Meteo) and avalanche danger (EAWS / Meteo Romania) for a spot. */
window.Conditions = (() => {
  'use strict';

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

  async function weather(lat, lng) {
    // Open-Meteo adjusts temperatures to the real terrain height at this point.
    const url = 'https://api.open-meteo.com/v1/forecast'
      + `?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}`
      + '&current=apparent_temperature,temperature_2m,wind_speed_10m,wind_gusts_10m,wind_direction_10m,weather_code,is_day'
      + '&hourly=temperature_2m,weather_code,snowfall,precipitation,wind_speed_10m,wind_gusts_10m,freezing_level_height,is_day,snow_depth,visibility,dew_point_2m,wind_speed_850hPa,wind_speed_700hPa'
      + '&daily=precipitation_probability_max,uv_index_max,sunrise,sunset,daylight_duration,weather_code,temperature_2m_max,temperature_2m_min,snowfall_sum,wind_gusts_10m_max'
      + '&past_days=1&forecast_days=7&timezone=auto';
    // (the API also returns the terrain height it used, as j.elevation)
    const j = await (await fetch(url)).json();
    if (j.error) throw new Error(j.reason);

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
    const sun = ti >= 0 ? { rise: j.daily.sunrise[ti], set: j.daily.sunset[ti], daylight: j.daily.daylight_duration[ti] } : null;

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
          snow: h.snowfall[i], rain: h.precipitation[i], wind: h.wind_speed_10m[i], gust: h.wind_gusts_10m[i] });
      }
    });

    return {
      code: j.current.weather_code, isDay: j.current.is_day, hours, sun, cloudBase,
      elevation: j.elevation,
      snowDepth: at('snow_depth'), visibility: at('visibility'),
      // Snow usually falls down to roughly 300 m below the freezing level.
      snowLine: frz != null ? Math.max(0, Math.round((frz - 300) / 50) * 50) : null,
      wind1500: at('wind_speed_850hPa'), wind3000: at('wind_speed_700hPa'),
      temp: j.current.temperature_2m, feels: j.current.apparent_temperature,
      rainChance: ti >= 0 && j.daily.precipitation_probability_max ? j.daily.precipitation_probability_max[ti] : null,
      uv: ti >= 0 && j.daily.uv_index_max ? j.daily.uv_index_max[ti] : null,
      wind: j.current.wind_speed_10m, gust: j.current.wind_gusts_10m,
      windDir: dirName(j.current.wind_direction_10m),
      word: wxWord(j.current.weather_code),
      snow24, snowNext, frz, days
    };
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

  const inAlps = (lat, lng) => lat > 43.5 && lat < 48.6 && lng > 5 && lng < 17;
  const isoDay = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 10);

  let roCache = null;
  async function romanianBulletin() {
    if (roCache && Date.now() - roCache.at < 30 * 60e3) return roCache.data;
    // The feed is filed by day; fall back a couple of days if today's isn't there yet.
    for (let back = 0; back < 3; back++) {
      const day = isoDay(new Date(Date.now() - back * 86400e3));
      try {
        const r = await fetch(`https://static.avalanche.report/eaws_bulletins/${day}/${day}-RO.json`);
        if (!r.ok) continue;
        const data = await r.json();
        roCache = { at: Date.now(), data };
        return data;
      } catch { /* try the day before */ }
    }
    return null;
  }

  async function avalanche(lat, lng) {
    const reg = romanianRegion(lat, lng);
    if (!reg) {
      if (inAlps(lat, lng)) {
        return { kind: 'link', note: 'Alps: open the official map for this area.', url: 'https://www.avalanches.org/' };
      }
      return { kind: 'none', note: 'No avalanche report for this area.' };
    }
    const data = await romanianBulletin();
    const b = data && data.bulletins.find((x) => x.regions.some((r) => r.regionID === reg.id));
    if (!b) return { kind: 'none', region: reg.name, note: 'No current bulletin for this area.' };

    const level = Math.max(0, ...(b.dangerRatings || []).map((r) => LEVELS[r.mainValue] || 0));
    const problems = (b.avalancheProblems || []).map((p) => {
      const e = p.elevation || {};
      return {
        type: p.problemType,
        name: (PROBLEMS[p.problemType] || p.problemType.replace(/_/g, ' ')).replace(/^./, (x) => x.toUpperCase()),
        level: LEVELS[p.dangerRatingValue] || 0,
        aspects: p.aspects || [],
        elevation: e,
        where: e.lowerBound ? `Above ${e.lowerBound} m` : e.upperBound ? `Below ${e.upperBound} m` : 'All heights',
        size: p.avalancheSize, frequency: p.frequency, stability: p.snowpackStability
      };
    }).sort((x, y) => y.level - x.level);

    // Danger above and below the height the forecasters split at, if they did.
    const split = (problems.find((p) => p.elevation.lowerBound) || problems.find((p) => p.elevation.upperBound) || {}).elevation;
    const splitAt = split && (split.lowerBound || split.upperBound);
    const lvl = (f) => Math.max(0, ...problems.filter(f).map((p) => p.level));
    const above = splitAt ? Math.max(lvl((p) => !p.elevation.upperBound), 0) || level : level;
    const below = splitAt ? lvl((p) => !p.elevation.lowerBound) : level;

    const clean = (t) => (t && t.replace(/\s+/g, ' ').trim().length > 3 ? t.trim() : '');
    const text = [b.avalancheActivity && b.avalancheActivity.comment, b.snowpackStructure && b.snowpackStructure.comment,
      b.weatherForecast && b.weatherForecast.comment].map(clean).filter(Boolean).join('\n\n');
    const tend = (b.tendency || [])[0];
    const hl = b.avalancheActivity && b.avalancheActivity.highlights;
    return {
      kind: 'rating', level, levelName: LEVEL_NAMES[level] || 'No rating',
      above, below, splitAt, problems, text,
      tendency: tend && tend.tendencyType, regionId: reg.id,
      region: reg.name,
      until: b.validTime && new Date(b.validTime.endTime),
      highlight: hl && hl.length > 2 ? hl : '',
      url: (b.source && b.source.provider && b.source.provider.website) || 'https://www.meteoromania.ro/'
    };
  }

  // Full 7-day hourly forecast for the detailed weather screen.
  async function detail(lat, lng) {
    const url = 'https://api.open-meteo.com/v1/forecast'
      + `?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}`
      + '&hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,snowfall,weather_code,'
      + 'cloud_cover,wind_speed_10m,wind_gusts_10m,wind_direction_10m,freezing_level_height,visibility,is_day'
      + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum,'
      + 'precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,sunrise,sunset'
      + '&forecast_days=7&timezone=auto';
    const j = await (await fetch(url)).json();
    if (j.error) throw new Error(j.reason);
    const H = j.hourly;
    const hours = H.time.map((t, i) => ({
      time: t, temp: H.temperature_2m[i], feels: H.apparent_temperature[i], prob: H.precipitation_probability[i],
      precip: H.precipitation[i], snow: H.snowfall[i], code: H.weather_code[i], cloud: H.cloud_cover[i],
      wind: H.wind_speed_10m[i], gust: H.wind_gusts_10m[i], dir: H.wind_direction_10m[i],
      frz: H.freezing_level_height[i], vis: H.visibility[i], isDay: H.is_day[i]
    }));
    const D = j.daily;
    const days = D.time.map((d, i) => ({
      date: d, code: D.weather_code[i], word: wxWord(D.weather_code[i]), max: D.temperature_2m_max[i], min: D.temperature_2m_min[i],
      precip: D.precipitation_sum[i], snow: D.snowfall_sum[i], prob: D.precipitation_probability_max[i],
      wind: D.wind_speed_10m_max[i], gust: D.wind_gusts_10m_max[i], rise: D.sunrise[i], set: D.sunset[i]
    }));
    return { hours, days, elevation: j.elevation, now: j.current_weather ? j.current_weather.time : null };
  }

  // The same place asked again within 10 minutes reuses the answer already in memory.
  const memo = (fn) => { const m = new Map(); return (lat, lng) => {
    const k = `${lat.toFixed(3)},${lng.toFixed(3)}`, hit = m.get(k);
    if (hit && Date.now() - hit.at < 10 * 60e3) return hit.p;
    const p = fn(lat, lng); m.set(k, { at: Date.now(), p }); p.catch(() => m.delete(k));
    if (m.size > 30) m.delete(m.keys().next().value);
    return p;
  }; };
  return { weather: memo(weather), avalanche, detail: memo(detail), wxWord, LEVEL_NAMES };
})();
