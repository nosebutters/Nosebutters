/* Account sync: sign in with Google and keep saved spots, routes and trip notes the same on every device.
   Data lives in Firebase Firestore under users/{uid}/items/{kind}_{id}. Only the signed-in person can read it.
   Each item is stored as a JSON string with a change time; deleted items leave a small "deleted" marker. */
(() => {
  const T = window.Tura; const CFG = window.TURA_FIREBASE;
  if (!T || !CFG) return;
  const SDK = new URL('vendor/firebase/', document.baseURI).href; // Firebase JS SDK 13.5.1 (Apache-2.0), vendored
  const KINDS = { s: 'tura.spots.v1', r: 'tura.routes.v1', t: 'tura.trips.v1' };
  const KIND_OF = Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [v, k]));
  const ON = 'tura.sync.on', META = 'tura.sync.meta', SNAP = 'tura.sync.snap';
  const $ = (id) => document.getElementById(id);
  const el = T.el || ((tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; });
  const toast = (m) => T.toast && T.toast(m);

  let fb = null, user = null, unsub = null, state = 'off', applying = false;
  const meta = JSON.parse(localStorage.getItem(META) || '{}'); // "kind_id" -> last change time (ms)
  const snap = JSON.parse(localStorage.getItem(SNAP) || '{}'); // "kind_id" -> JSON last seen, to spot changes
  const saveMeta = () => { localStorage.setItem(META, JSON.stringify(meta)); localStorage.setItem(SNAP, JSON.stringify(snap)); };
  const read = (key) => { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; } };
  const rawSet = Storage.prototype.setItem;

  // ---------- notice local changes ----------
  function diff(kind) {
    const list = read(KINDS[kind]); const now = Date.now(); const seen = new Set(); const out = [];
    list.forEach((it) => {
      if (!it || !it.id) return;
      const k = `${kind}_${it.id}`; const j = JSON.stringify(it); seen.add(k);
      if (snap[k] !== j) { snap[k] = j; meta[k] = now; out.push({ k, j }); }
    });
    Object.keys(snap).forEach((k) => {
      if (k.startsWith(kind + '_') && !seen.has(k)) { delete snap[k]; meta[k] = now; out.push({ k, del: true }); }
    });
    saveMeta();
    return out;
  }
  let pending = {}; let flushT = 0;
  function queue(changes) {
    changes.forEach((c) => { pending[c.k] = c; });
    clearTimeout(flushT); flushT = setTimeout(flush, 1200);
  }
  async function flush() {
    if (!fb || !user) return;
    const items = Object.values(pending); pending = {};
    if (!items.length) return;
    const { doc, writeBatch } = fb.fs;
    for (let i = 0; i < items.length; i += 400) {
      const b = writeBatch(fb.db);
      items.slice(i, i + 400).forEach((c) => {
        const ref = doc(fb.db, 'users', user.uid, 'items', c.k);
        b.set(ref, c.del ? { del: true, t: meta[c.k] || Date.now() } : { j: c.j, t: meta[c.k] || Date.now() });
      });
      try { await b.commit(); setState('on'); } catch (e) { console.warn('sync', e); items.forEach((c) => { pending[c.k] = c; }); setState('error'); }
    }
  }
  // Watch the three storage keys, whichever part of the app writes them.
  Storage.prototype.setItem = function (k, v) {
    rawSet.call(this, k, v);
    if (this === localStorage && KIND_OF[k] && !applying) {
      const ch = diff(KIND_OF[k]);
      if (user && ch.length) queue(ch);
    }
  };

  // ---------- same place saved twice (e.g. on both devices before signing in) ----------
  function dedupe() {
    const spots = read(KINDS.s); if (spots.length < 2) return;
    const near = (a, b) => Math.abs(a.lat - b.lat) < 0.003 && Math.abs(a.lng - b.lng) < 0.004;
    const score = (x) => (x.notes ? x.notes.length + 10 : 0) + (x.tag ? 5 : 0);
    const keep = []; const gone = {};
    spots.forEach((x) => {
      const twin = keep.find((k) => near(k, x) && (k.name || '').trim().toLowerCase() === (x.name || '').trim().toLowerCase());
      if (!twin) { keep.push(x); return; }
      const xWins = score(x) > score(twin) || (score(x) === score(twin) && x.id < twin.id); // same choice on every device
      const [win, lose] = xWins ? [x, twin] : [twin, x];
      const m = { ...win }; // nothing written on the removed copy is lost
      if (lose.notes && !(win.notes || '').includes(lose.notes)) m.notes = [win.notes, lose.notes].filter(Boolean).join('\n');
      if (lose.tag && !win.tag) m.tag = lose.tag;
      keep[keep.indexOf(twin)] = m; gone[lose.id] = win.id;
    });
    if (!Object.keys(gone).length) return;
    const trips = read(KINDS.t); let moved = false;
    trips.forEach((t) => { while (gone[t.spotId]) { t.spotId = gone[t.spotId]; moved = true; } });
    if (moved) { localStorage.setItem(KINDS.t, JSON.stringify(trips)); document.dispatchEvent(new CustomEvent('tura:trips')); }
    T.setSpots(keep);
  }

  // ---------- apply changes from the cloud ----------
  function applyRemote(docs) {
    const touched = new Set();
    docs.forEach(({ id, d }) => {
      const kind = id.split('_')[0]; if (!KINDS[kind]) return;
      if ((meta[id] || 0) >= d.t) return; // ours is newer or the same
      const list = read(KINDS[kind]); const itemId = id.slice(2);
      const i = list.findIndex((x) => x.id === itemId);
      if (d.del) { if (i >= 0) list.splice(i, 1); delete snap[id]; }
      else { let it; try { it = JSON.parse(d.j); } catch { return; } if (i >= 0) list[i] = it; else list.push(it); snap[id] = d.j; }
      meta[id] = d.t;
      applying = true; rawSet.call(localStorage, KINDS[kind], JSON.stringify(list)); applying = false;
      touched.add(kind);
    });
    saveMeta();
    if (touched.has('s') && T.setSpots) { applying = true; T.setSpots(read(KINDS.s)); applying = false; }
    if (touched.has('r') && window.TuraRoute) window.TuraRoute.reload();
    if (touched.has('t')) document.dispatchEvent(new CustomEvent('tura:trips'));
    const l = $('list');
    if (touched.has('s') && T.openList && l && l.offsetParent && $('sheet').hidden) T.openList();
    return touched.size;
  }

  async function start() {
    const { collection, onSnapshot } = fb.fs;
    setState('syncing');
    // First pass: everything local that the cloud doesn't know yet, or that changed while signed out.
    Object.keys(KINDS).forEach((k) => diff(k));
    const col = collection(fb.db, 'users', user.uid, 'items');
    let first = true;
    unsub = onSnapshot(col, (qs) => {
      const docs = [];
      qs.docChanges().forEach((c) => { if (!c.doc.metadata.hasPendingWrites) docs.push({ id: c.doc.id, d: c.doc.data() }); });
      const n = applyRemote(docs);
      if (n) setTimeout(dedupe, 0);
      if (first) {
        first = false;
        // Upload what only this device has, or where this device has the newer copy.
        const up = [];
        Object.keys(meta).forEach((k) => {
          const r = qs.docs.find((d) => d.id === k);
          const rt = r ? (r.data().t || 0) : 0;
          if (snap[k] != null) { if (!r || rt < meta[k]) up.push({ k, j: snap[k] }); }
          else if (r && !r.data().del && rt < meta[k]) up.push({ k, del: true });
        });
        queue(up); flush();
        toast(n ? 'Synced: got your items from your account' : 'Synced with your account');
      } else if (n) toast('Updated from your other device');
      setState('on');
    }, (e) => { console.warn('sync', e); setState('error'); });
  }

  // ---------- Firebase loading and sign-in ----------
  async function load() {
    if (fb) return fb;
    const [app, auth, fs] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]);
    const a = app.initializeApp(CFG);
    // One fixed place for the sign-in. Moving it between two stores on every start could lose it when the page reloads halfway.
    const au = auth.initializeAuth(a, { persistence: [auth.browserLocalPersistence, auth.indexedDBLocalPersistence], popupRedirectResolver: auth.browserPopupRedirectResolver });
    fb = { auth, au, fs, db: fs.getFirestore(a) };
    auth.onAuthStateChanged(au, (u) => {
      if (unsub) { unsub(); unsub = null; }
      user = u;
      if (u) { localStorage.setItem(ON, '1'); start(); } else setState('off');
      drawBox();
      document.dispatchEvent(new CustomEvent('tura:user'));
    });
    return fb;
  }
  let lastErr = localStorage.getItem('tura.sync.err') || '';
  const logErr = (code, e) => { lastErr = code; localStorage.setItem('tura.sync.err', `${new Date().toISOString()} ${code} ${(e && e.message) || ''}`); };
  // Google's own "Sign in with Google" button. It hands back a Google ID token, which Firebase accepts.
  // This avoids the separate Firebase sign-in window, which some browsers lose or block.
  const CLIENT_ID = window.TURA_GOOGLE_CLIENT_ID;
  let gis = null;
  function loadGis() {
    if (gis) return gis;
    gis = new Promise((res, rej) => {
      const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true;
      sc.onload = () => {
        if (!window.google || !google.accounts) { gis = null; return rej(new Error('gsi')); }
        google.accounts.id.initialize({ client_id: CLIENT_ID, callback: onCredential, use_fedcm_for_button: true, use_fedcm_for_prompt: true, auto_select: false, itp_support: true });
        res(window.google);
      };
      sc.onerror = () => { gis = null; rej(new Error('gsi')); };
      document.head.append(sc);
    });
    return gis;
  }
  async function onCredential(r) {
    setState('syncing');
    try {
      await load();
      await fb.auth.signInWithCredential(fb.au, fb.auth.GoogleAuthProvider.credential(r.credential));
      localStorage.removeItem('tura.sync.err');
    } catch (e) { console.warn('sign-in', e); logErr((e && e.code) || String(e), e); setState('off'); toast("Couldn't sign in just now. Try again in a minute."); }
  }
  async function signIn() {
    setState('syncing'); lastErr = '';
    const stuck = setTimeout(() => { if (!user && state === 'syncing') setState('off'); }, 120000);
    try {
      await load();
      const p = new fb.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
      await fb.auth.signInWithPopup(fb.au, p);
      localStorage.removeItem('tura.sync.err');
    } catch (e) {
      console.warn('sign-in', e);
      const code = (e && e.code) || String(e);
      if (!/cancelled-popup-request/.test(code)) logErr(code, e);
      setState(user ? 'on' : 'off');
      if (code === 'auth/popup-blocked') toast('Your browser blocked the sign-in window. Allow pop-ups and try again.');
      else if (!/cancelled|closed/.test(code)) toast("Couldn't sign in just now. Try again in a minute.");
    } finally { clearTimeout(stuck); }
  }
  async function signOut() {
    await flush();
    localStorage.removeItem(ON);
    if (fb) await fb.auth.signOut(fb.au);
    if (window.google && google.accounts) google.accounts.id.disableAutoSelect();
    toast('Signed out. Your saved items stay on this device.');
  }

  // ---------- the Account box in the Saved list ----------
  function setState(s) { state = s; drawBox(); }
  function popupBtn() {
    const b = el('button', 'chip main', state === 'syncing' ? 'Signing in…' : 'Sign in with Google'); b.type = 'button'; b.onclick = signIn; b.disabled = state === 'syncing';
    return b;
  }
  function googleButton(slot) {
    loadGis().then((g) => {
      const dark = document.body.classList.contains('dark');
      g.accounts.id.renderButton(slot, { type: 'standard', theme: dark ? 'filled_black' : 'outline', size: 'large', shape: 'pill', text: 'signin_with', logo_alignment: 'left', locale: document.documentElement.lang === 'ro' ? 'ro' : 'en' });
    }).catch(() => { slot.replaceWith(popupBtn()); });
  }
  function drawBox() {
    const list = $('list'); if (!list) return;
    let box = $('accountBox');
    if (!box) { box = el('div'); box.id = 'accountBox'; }
    const bk = $('backupBox');
    if (bk && bk.parentNode === list) list.insertBefore(box, bk); else list.append(box);
    box.textContent = '';
    const head = el('div', 'listHead'); head.append(el('h3', '', 'Account'));
    const acts = el('div', 'listActs');
    if (user) {
      const b = el('button', 'chip ghost', 'Sign out'); b.type = 'button'; b.onclick = signOut; acts.append(b);
    } else if (CLIENT_ID && state !== 'syncing') {
      const slot = el('div', 'gisSlot'); acts.append(slot); googleButton(slot);
    } else {
      acts.append(popupBtn());
    }
    head.append(acts); box.append(head);
    if (!user && state === 'syncing' && !CLIENT_ID) box.append(el('p', 'small syncHint', 'A Google window has opened. Pick your account there. If you can\'t see it, look for it behind this window or in the taskbar.'));
    const msg = user
      ? (state === 'error' ? `Signed in as ${user.email}. Sync is having trouble, it will retry.` : `Signed in as ${user.email}. Spots, routes and trip notes sync to your other devices${state === 'syncing' ? ' (syncing…)' : ''}. Trip photos stay on this device.`)
      : 'Not signed in yet. Tap the Google button to sign in. Use the same Google account on your PC and phone to keep your spots, routes and trip notes the same on both.';
    box.append(el('p', 'muted small', msg));
  }
  document.addEventListener('tura:list', drawBox);
  window.addEventListener('online', () => flush());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });

  setTimeout(dedupe, 0);
  if (localStorage.getItem(ON) === '1') load().catch((e) => { console.warn('sync load', e); setState('error'); });
  window.TuraSync = { button: googleButton, signIn, signOut, user: () => user, state: () => state, flush };
})();
