/* Getting there and staying safe: nearest huts, parking, rescue posts (OpenStreetMap),
   driving time (OSRM) and known seasonal road closures. */
window.Access = (() => {
  'use strict';

  function km(a, b) {
    const r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLng = (b[1] - a[1]) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
  }

  // The public Overpass servers are often busy or down, so try several in turn.
  const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
  window.overpass = (q) => new Promise((ok, no) => {
    const urls = [...OVERPASS], stops = []; let left = urls.length, done = false, timer = 0, err;
    // One at a time; the next one also starts when the answer takes long, and the first good answer wins.
    const next = () => {
      clearTimeout(timer); const url = urls.shift(); if (!url || done) return;
      const c = new AbortController(), limit = setTimeout(() => c.abort(), 25000); stops.push(c);
      timer = setTimeout(next, 5000);
      fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: c.signal }).then(async (r) => {
        if (!r.ok) throw new Error('overpass ' + r.status);
        const j = JSON.parse(await r.text());
        // A busy server can answer "all fine" with nothing in it, and only say so in a remark.
        if (!Array.isArray(j.elements) || /error|timed out/i.test(j.remark || '')) throw new Error('overpass answer');
        if (done) return; done = true; clearTimeout(timer); stops.forEach((s) => s !== c && s.abort());
        const i = OVERPASS.indexOf(url); if (i > 0) OVERPASS.unshift(OVERPASS.splice(i, 1)[0]); // remember the one that works
        ok(j);
      }).catch((e) => { err = e; if (!--left && !done) { done = true; no(err); } else if (!done) next(); }).finally(() => clearTimeout(limit));
    };
    next();
  });

  // ---------- nearby places from OpenStreetMap (Overpass) ----------
  async function nearby(lat, lng) {
    const q = `[out:json][timeout:20];(
      nwr(around:12000,${lat},${lng})[tourism~"^(alpine_hut|wilderness_hut)$"];
      nwr(around:12000,${lat},${lng})[emergency=mountain_rescue];
      nwr(around:6000,${lat},${lng})[amenity=parking][access!=private];
    );out center 80;`;
    const j = await window.overpass(q);
    const items = j.elements.map((e) => {
      const p = e.type === 'node' ? [e.lat, e.lon] : e.center ? [e.center.lat, e.center.lon] : null;
      if (!p) return null;
      const t = e.tags || {};
      const kind = t.amenity === 'parking' ? 'parking' : t.emergency === 'mountain_rescue' ? 'rescue' : 'hut';
      return { kind, lat: p[0], lng: p[1], name: t.name || '', ele: t.ele, phone: t.phone || t['contact:phone'], d: km([lat, lng], p) };
    }).filter(Boolean).sort((a, b) => a.d - b.d);
    const first = (k) => items.find((i) => i.kind === k) || null;
    return { hut: first('hut'), parking: first('parking'), rescue: first('rescue') };
  }

  // ---------- driving time from where you are (OSRM demo server) ----------
  async function drive(from, to) {
    const url = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=false`;
    const j = await (await fetch(url, { signal: AbortSignal.timeout(15e3) })).json();
    if (j.code !== 'Ok' || !j.routes.length) throw new Error('no route');
    return { minutes: j.routes[0].duration / 60, km: j.routes[0].distance / 1000 };
  }

  function myPosition() {
    return new Promise((res, rej) => {
      if (!navigator.geolocation) return rej(new Error('no geolocation'));
      navigator.geolocation.getCurrentPosition((p) => res([p.coords.latitude, p.coords.longitude]), rej,
        { enableHighAccuracy: false, timeout: 15000, maximumAge: 10 * 60e3 });
    });
  }

  async function locationAllowed() {
    try { return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted'; }
    catch { return false; }
  }

  // ---------- high roads that close every winter ----------
  const SEASONAL = [
    { road: 'Transfăgărășan (DN7C)', months: [11, 12, 1, 2, 3, 4, 5, 6],
      pts: [[45.603, 24.617], [45.62, 24.61], [45.641, 24.61], [45.58, 24.62], [45.55, 24.63]],
      note: 'The high section around Bâlea Lac is usually closed from November to the end of June.' },
    { road: 'Transalpina (DN67C)', months: [11, 12, 1, 2, 3, 4, 5, 6],
      pts: [[45.29, 23.69], [45.33, 23.67], [45.38, 23.65], [45.44, 23.63]],
      note: 'The high section between Rânca and Obârșia Lotrului is usually closed in winter.' }
  ];
  function closures(lat, lng, date = new Date()) {
    const m = date.getMonth() + 1;
    return SEASONAL.filter((s) => s.months.includes(m) && s.pts.some((p) => km([lat, lng], p) < 15));
  }

  const inRomania = (lat, lng) => lat > 43.6 && lat < 48.3 && lng > 20.2 && lng < 29.8;

  return { nearby, drive, myPosition, locationAllowed, closures, inRomania, km };
})();
