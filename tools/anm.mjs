/* Reads the Meteo Romania snow and avalanche bulletin (PDF) and keeps the parts the app shows in data/anm.json.
   Run by .github/workflows/anm.yml. A problem never overwrites the last good copy. */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const PDF = 'https://www.meteoromania.ro/Upload-Produse/nivologie/nivologie.pdf';
const OUT = 'data/anm.json';
const REGIONS = { rodnei: 'RO-1', bistritei: 'RO-2', bucegi: 'RO-3', fagaras: 'RO-4', parang: 'RO-5', tarcu: 'RO-6', vladeasa: 'RO-7' };
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// '21.12.2026 20:00' in Romania -> ISO time
export function when(d) {
  const [, dd, mm, yy, h, m] = /(\d\d)\.(\d\d)\.(\d{4})\s+(\d\d):(\d\d)/.exec(d);
  const utc = Date.UTC(yy, mm - 1, dd, h, m);
  const there = new Date(new Date(utc).toLocaleString('en-US', { timeZone: 'Europe/Bucharest' }) + ' UTC');
  return new Date(utc - (there - utc)).toISOString();
}

// Lines of one paragraph are ~13.5 points apart; a new "La peste 1800 m:" / "Sub 1800 m:" starts a new paragraph.
const join = (lines) => lines.reduce((t, l) => t + (t && /^(La peste|Peste|Sub) \d+ ?m|^Carpații /.test(l) ? '\n' : t ? ' ' : '') + l, '')
  .replace(/(\d)\s*(?:\.{2,3}|…)\s*(\d)/g, '$1–$2').replace(/ +/g, ' ').trim();

// lines: [{ page, x, y, s }] in reading order
export function parse(lines) {
  const all = lines.map((l) => l.s).join('\n');
  const span = /(\d\d\.\d\d\.\d{4} \d\d:\d\d)\s*[—–-]\s*(\d\d\.\d\d\.\d{4} \d\d:\d\d)/.exec(all), out = /Emis:\s*(\d\d\.\d\d\.\d{4} \d\d:\d\d)/.exec(all);
  if (!span || !out) throw new Error('no dates found');
  const b = { issued: when(out[1]), from: when(span[1]), until: when(span[2]), reports: [], stations: [], weather: '', temps: [], zero: '' };
  const text = lines.filter((l) => l.y < 730 && l.y > 60).map((l) => l.s.trim()).filter(Boolean);
  let rep = null, part = '', buf = { activity: [], snowpack: [], state: [], weather: [], cond: [] };
  const flush = () => { if (rep) { rep.activity = join(buf.activity); rep.snowpack = join(buf.snowpack); } buf.activity = []; buf.snowpack = []; };
  for (const s of text) {
    if (/^RAPORT REGIONAL/.test(s)) { flush(); rep = { regions: [] }; b.reports.push(rep); part = 'names'; continue; }
    if (/^RISC DE AVALAN/.test(s) || /^PROBLEME DE AVALAN/.test(s)) { part = ''; continue; }
    if (/^EVALUAREA RISCULUI/.test(s)) { part = 'activity'; continue; }
    if (/^STRUCTURA STRATULUI/.test(s)) { part = 'snowpack'; continue; }
    if (/^SINTEZ/.test(s)) { flush(); rep = null; part = ''; continue; }
    if (/^CARACTERIZAREA VREMII/.test(s)) { part = 'state'; continue; }
    if (/^PROGNOZA VREMII/.test(s)) { part = 'weather'; continue; }
    if (/^CONDI.II METEOROLOGICE/.test(s)) { part = 'cond'; continue; }
    if (/^TENDIN/.test(s)) { part = ''; continue; }
    if (part === 'names') { const p = plain(s); for (const [k, id] of Object.entries(REGIONS)) if (p.includes(k) && !rep.regions.includes(id)) rep.regions.push(id); continue; }
    if (part) buf[part].push(s);
  }
  flush();
  b.weather = join(buf.weather);
  const state = join(buf.state);
  // "39 cm la Vârful Omu, 43 cm la Bâlea-Lac, ... petice la Fundata și Sinaia."
  const at = state.search(/În data de/), day = /În data de (\d{1,2}) (\p{L}+), la ora (\d{1,2})/u.exec(state);
  if (at >= 0 && day) {
    b.measured = `${day[1]} ${day[2]}, ${day[3]}:00`;
    const NAME = '(\\p{Lu}[\\p{L}-]+(?: (?:de )?\\p{Lu}[\\p{L}-]+)*)';
    const rows = state.slice(at);
    for (const m of rows.matchAll(new RegExp(`(\\d+) cm la ${NAME}`, 'gu'))) b.stations.push({ name: m[2], cm: +m[1] });
    for (const m of rows.matchAll(new RegExp(`petice la (${NAME.slice(1, -1)}(?:(?:, | și )${NAME.slice(1, -1)})*)`, 'gu'))) m[1].split(/, | și /).forEach((name) => b.stations.push({ name, cm: 0 }));
  }
  b.review = join(buf.state).slice(0, at >= 0 ? at : undefined).trim();
  for (const c of buf.cond) {
    const t = /^temperaturi (minime|maxime) (la peste|sub) (\d+) m: (-?\d+) și (-?\d+)/i.exec(c);
    if (t) b.temps.push({ max: t[1] === 'maxime', above: t[2] !== 'sub', at: +t[3], lo: +t[4], hi: +t[5] });
    const z = /izotermei de 0 grade:\s*(.+)$/i.exec(c); if (z) b.zero = join([z[1]]);
  }
  if (!b.reports.some((r) => r.regions.length && (r.activity || r.snowpack))) throw new Error('no regional report found');
  return b;
}

async function read(data) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await getDocument({ data, isEvalSupported: false }).promise, lines = [];
  for (let page = 1; page <= doc.numPages; page++) {
    let cur = null;
    for (const i of (await (await doc.getPage(page)).getTextContent()).items) {
      if (!i.str) continue;
      const y = Math.round(i.transform[5]);
      if (cur && Math.abs(cur.y - y) <= 2) cur.s += i.str;
      else if (i.str.trim()) lines.push(cur = { page, x: Math.round(i.transform[4]), y, s: i.str });
    }
  }
  return lines;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const r = await fetch(PDF, { signal: AbortSignal.timeout(60e3) });
    if (!r.ok) throw new Error(`the bulletin answered ${r.status}`);
    const b = parse(await read(new Uint8Array(await r.arrayBuffer())));
    const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')).bulletins : [];
    // Two bulletins: the evening's one is published hours before the running one ends.
    const bulletins = [b, ...old.filter((x) => x.issued !== b.issued)].sort((x, y) => (x.issued < y.issued ? 1 : -1)).slice(0, 2);
    mkdirSync('data', { recursive: true });
    writeFileSync(OUT, JSON.stringify({ source: PDF, bulletins }, null, 1) + '\n');
    console.log(`ok ${b.issued}: ${b.reports.length} reports, ${b.stations.length} stations`);
  } catch (e) { console.log(`::warning::Avalanche bulletin not read, keeping the last copy: ${e.message}`); }
}
