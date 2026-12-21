/* Alerts for saved spots: avalanche level changes and fresh snow on the way.
   Loaded by the page and by the service worker (for checks in the background). */
(function (root) {
  'use strict';
  const STATE_URL = 'state/alerts.json', SPOTS_URL = 'state/spots.json', CACHE = 'tura-state';

  async function readJson(url, fallback) {
    try { const r = await (await caches.open(CACHE)).match(url); return r ? await r.json() : fallback; } catch { return fallback; }
  }
  async function writeJson(url, data) {
    try { await (await caches.open(CACHE)).put(url, new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } })); } catch { /* private mode */ }
  }

  // Snow forecast for the next 48 hours at every spot, in one call.
  async function snow48(spots) {
    const url = 'https://api.open-meteo.com/v1/forecast?daily=snowfall_sum&forecast_days=3&timezone=auto'
      + `&latitude=${spots.map((s) => s.lat.toFixed(4)).join(',')}&longitude=${spots.map((s) => s.lng.toFixed(4)).join(',')}`;
    let j = await (await fetch(url)).json();
    if (!Array.isArray(j)) j = [j];
    return j.map((r) => (r && r.daily ? (r.daily.snowfall_sum[0] || 0) + (r.daily.snowfall_sum[1] || 0) : null));
  }

  // Compare with what we saw last time; returns messages for anything new.
  async function check(spots) {
    if (!spots || !spots.length) return [];
    const prev = await readJson(STATE_URL, {});
    const next = {}, msgs = [];
    let snow = [];
    try { snow = await snow48(spots); } catch { /* offline */ }
    await Promise.all(spots.map(async (s, i) => {
      const was = prev[s.id] || {};
      const now = { level: was.level ?? null, snow: snow[i] ?? null, snowSent: was.snowSent || false };
      try {
        const a = await root.Conditions.avalanche(s.lat, s.lng);
        if (a && a.kind === 'rating') now.level = a.level;
      } catch { /* keep last */ }
      if (was.level != null && now.level != null && now.level !== was.level) {
        msgs.push({ spot: s, kind: 'avy', text: `${s.name}: avalanche danger ${now.level > was.level ? 'up' : 'down'} to ${now.level} (${root.Conditions.LEVEL_NAMES[now.level]})`, level: now.level });
      }
      if (now.snow != null && now.snow >= 10) {
        if (!was.snowSent) msgs.push({ spot: s, kind: 'snow', text: `${s.name}: about ${Math.round(now.snow)} cm of new snow in the next 2 days` });
        now.snowSent = true;
      } else now.snowSent = false;
      next[s.id] = now;
    }));
    await writeJson(STATE_URL, next);
    return msgs;
  }

  root.TuraAlerts = { check, readJson, writeJson, SPOTS_URL, CACHE };
})(typeof window !== 'undefined' ? window : self);
