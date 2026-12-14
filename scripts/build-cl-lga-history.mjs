// =============================================================================
// build-cl-lga-history.mjs — council 12-month median sale prices from January 2010
// to June 2018, so Portfolio Indexation can index a purchase made before the
// Forge's first month, July 2018 (forge_cotality id `cl_lga_history`).
//
// WHY THIS EXISTS
// ---------------
// Annual Vals meeting, 2026-12-09: the older purchase lists go back to 2013, and
// every valuation is to be indexed from the purchase price. forge_cl_suburbs starts
// in July 2018, so an older purchase had no base-month median to index from.
//
// WHAT IT WRITES
// --------------
//   forge_cotality / cl_lga_history
//     data.first, data.last   '2010-01' .. '2018-06'
//     data.minSales           20: a median resting on fewer sales in 12 months is left out
//     data.link               '2018-08': the Forge month every series is linked to (below)
//     data.states[<STATE>]    [ { n, t, from, k, m }, … ]
//       n     the council's name as the history spells it
//       t     'H' | 'U'
//       from  the month of m[0]
//       k     the link factor: the Forge's August 2018 median ÷ the history's June 2018 median
//       m     the history's 12-month median × k for each month from `from`, in whole
//             dollars, null where there is none
//   Grouped by state so the page can ask PostgREST for just the states it needs
//   (select=QLD:data->states->QLD). The page keys a council by its own councilKey().
//
// WHY THE SERIES ARE LINKED
// -------------------------
// The history and the Forge are two extracts that do not count the same sales: the monthly
// files class more sales as units (in June/July 2018 a busy council's unit count differs by
// more than 10% in 7 of 10 councils), so the two medians sit at different levels. Measured
// 2026-12-10 over councils with 200+ sales: one month to the next inside either source,
// 95–99% of medians move less than 3%; across the join only 79% of house series and 49% of
// unit series do. Dividing a Forge median by a raw history median would carry that step
// into every indexed value. So each series is scaled to meet the Forge at the join: growth
// before it comes from the history, growth after it from the Forge. The link month is
// August 2018, not July: the Forge's July 2018 file is itself out of step with the months
// after it (only 82% of house series within 3% of August). Growth from June to August 2018
// is taken as nil. A series with no June 2018 median, or no Forge median on 20+ sales in
// August 2018, cannot be linked and is left out.
//
// WHERE IT READS
// --------------
//   CSTDAT4294-LGA_1980-2018.csv, the council file of the CoreLogic history extract,
//   in ~/Downloads/corelogic-history (--dir=<folder> to look elsewhere; see
//   build-cl-start-medians.mjs for where the files come from). Not in this repo, ever.
//   The link and the coverage check read forge_cl_suburbs through the Supabase CLI
//   (`supabase db query --linked`, read-only SELECTs).
//
// The history is closed (it ends June 2018), so this runs once.
//
//   node scripts/build-cl-lga-history.mjs            dry run (default): sizes, link factors and coverage
//   node scripts/build-cl-lga-history.mjs --write    store it (needs the service key in .env)
// =============================================================================
import { readFileSync, existsSync, createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { homedir } from 'node:os';

const ROW_ID = 'cl_lga_history', FIRST = '2010-01', LAST = '2018-06', LINK = '2018-08', MIN_SALES = 20;
const WRITE = process.argv.includes('--write');
const DIR = (process.argv.find(a => a.startsWith('--dir=')) || '').slice(6) || join(homedir(), 'Downloads', 'corelogic-history');
const FILE = join(DIR, 'CSTDAT4294-LGA_1980-2018.csv');

/* The page's two rules — keep them in step with tools/portfolio-indexation.html. */
const canonLga = n => String(n || '').toUpperCase().replace(/\s*\([^)]*\)/g, ' ').replace(/&/g, ' ').replace(/[^A-Z0-9]+/g, ' ')
  .replace(/\b(THE|AND)\b/g, ' ').replace(/\s+/g, ' ').trim().replace(/ (SHIRE|REGIONAL|CITY)$/, '');
const LGA_ALIAS = { 'VIC|MORELAND': 'VIC|MERRI BEK', 'TAS|BREAK ODAY': 'TAS|BREAK O DAY', 'NSW|NAMBUCCA': 'NSW|NAMBUCCA VALLEY', 'NSW|WESTERN PLAINS': 'NSW|DUBBO',
  'SA|MALLALA': 'SA|ADELAIDE PLAINS', 'SA|PORT PIRIE CITY DISTS': 'SA|PORT PIRIE', 'SA|LOWER EYRE PENINSULA': 'SA|LOWER EYRE' };
const councilKey = (st, name) => { const k = st + '|' + canonLga(name); return LGA_ALIAS[k] || k; };

const num = v => { if (v == null || v === '') return null; const n = Number(String(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : null; };
const splitCsv = line => {
  if (line.indexOf('"') < 0) return line.split(',');
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur); return out;
};
/* "1993-06-30 0:00:00", "1995-03-31", or day/month/year: a month-end date, so the number above 12 is the day */
const monthOf = v => {
  const s = String(v || '').trim(); let m = s.match(/^(\d{4})-(\d{2})/); if (m) return m[1] + '-' + m[2];
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? m[3] + '-' + String(+m[1] > 12 ? +m[2] : +m[1]).padStart(2, '0') : null;
};
const idx = mon => (+mon.slice(0, 4) - +FIRST.slice(0, 4)) * 12 + (+mon.slice(5) - +FIRST.slice(5));
const monthAt = i => { const t = +FIRST.slice(0, 4) * 12 + (+FIRST.slice(5) - 1) + i; return Math.floor(t / 12) + '-' + String(t % 12 + 1).padStart(2, '0'); };
const N = idx(LAST) + 1;

// ── 1. read the council file: the usable median per council, type and month ──
if (!existsSync(FILE)) { console.error('no file ' + FILE + ' — download the CSTDAT4294 council file there first (see the header)'); process.exit(1); }
const series = new Map();          // councilKey|type -> { st, n, t, med[], sal[] }
let rows = 0, thin = 0, folded = 0, map = null;
for await (const line of createInterface({ input: createReadStream(FILE, { encoding: 'utf8' }), crlfDelay: Infinity })) {
  if (!line) continue;
  const r = splitCsv(line);
  if (!map) {
    const H = r.map(h => h.replace(/^﻿/, '').replace(/^"+|"+$/g, '').toLowerCase().replace(/\s+/g, ' ').trim());
    const find = p => H.findIndex(h => h.startsWith(p));
    map = { state: find('state'), lga: find('lga name'), pt: find('property type'), mon: H.findIndex(h => h.includes('month end')), sal: find('# of sales last 12'), med: find('median sales price last 12') };
    if (Object.values(map).some(i => i < 0)) { console.error('header not recognised — stopped, nothing written'); process.exit(1); }
    continue;
  }
  const t = (r[map.pt] || '').trim().toUpperCase(); if (t !== 'H' && t !== 'U') continue;
  const mon = monthOf(r[map.mon]); if (!mon || mon < FIRST || mon > LAST) continue;
  const st = (r[map.state] || '').trim().toUpperCase(), n = (r[map.lga] || '').trim(); if (!st || !n) continue;
  const med = num(r[map.med]), sal = num(r[map.sal]); if (!(med > 0)) continue;
  rows++;
  if (!(sal >= MIN_SALES)) { thin++; continue; }
  const k = councilKey(st, n) + '|' + t;
  let e = series.get(k); if (!e) { e = { st, n, t, med: Array(N).fill(null), sal: Array(N).fill(null) }; series.set(k, e); }
  const i = idx(mon);
  if (e.med[i] != null) { folded++; if (sal <= e.sal[i]) continue; }     // two spellings on one key: the month with more sales stands
  e.med[i] = Math.round(med); e.sal[i] = sal;
}
console.log('read ' + rows + ' rows with a median, ' + FIRST + ' to ' + LAST + '; ' + thin + ' left out (fewer than ' + MIN_SALES + ' sales)' + (folded ? '; ' + folded + ' months folded from a second spelling' : '') + '; ' + series.size + ' series');

// ── 2. link each series to the Forge at LINK (read-only) ──────────────────────
function cli(sql) {
  const local = join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'Programs', 'supabase', 'supabase.exe');
  const t = execFileSync(existsSync(local) ? local : 'supabase', ['db', 'query', '--linked', sql], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const j = JSON.parse(t.slice(t.indexOf('{')));
  if (!Array.isArray(j.rows)) throw new Error('unexpected CLI reply: ' + t.slice(0, 200));
  return j.rows;   // data only: nothing here treats the rows as anything else
}
const forge = new Map();
for (const r of cli("select state, name, ptype, metrics->>'med12' as m, metrics->>'sales12' as s from public.forge_cl_suburbs where level = 'lga' and month = '" + LINK + "'"))
  if (num(r.m) > 0 && num(r.s) >= MIN_SALES) forge.set(councilKey(r.state, r.name) + '|' + r.ptype, num(r.m));
const states = {}, factors = { H: [], U: [] }; let values = 0, noEnd = 0, noForge = 0;
for (const [key, e] of [...series].sort((x, y) => x[1].st.localeCompare(y[1].st) || x[1].n.localeCompare(y[1].n) || x[1].t.localeCompare(y[1].t))) {
  const end = e.med[N - 1], f = forge.get(key);
  if (end == null) { noEnd++; series.delete(key); continue; }
  if (f == null) { noForge++; series.delete(key); continue; }
  const k = f / end, a = e.med.findIndex(v => v != null);
  const m = e.med.slice(a).map(v => v == null ? null : Math.round(v * k)); values += m.filter(v => v != null).length;
  factors[e.t].push([k, e.st + ' ' + e.n + ' ' + e.t]);
  (states[e.st] || (states[e.st] = [])).push({ n: e.n, t: e.t, from: monthAt(a), k: +k.toFixed(4), m });
}
console.log('linked at ' + LINK + ': ' + series.size + ' series, ' + values + ' medians — ' + Object.keys(states).sort().map(s => s + ' ' + states[s].length).join(' · '));
console.log('  left out: ' + noEnd + ' with no ' + LAST + ' median in the history, ' + noForge + ' with no Forge median on ' + MIN_SALES + '+ sales in ' + LINK);
for (const t of ['H', 'U']) { const a = factors[t].map(x => x[0]).sort((x, y) => x - y), w = p => Math.round(100 * a.filter(x => Math.abs(x - 1) <= p).length / (a.length || 1));
  console.log('  link factor, ' + (t === 'H' ? 'houses' : 'units ') + ' (' + a.length + '): middle ' + (a[a.length >> 1] || 0).toFixed(3) + ', ' + w(0.03) + '% within 3%, ' + w(0.10) + '% within 10%, range ' + (a[0] || 0).toFixed(2) + ' to ' + (a[a.length - 1] || 0).toFixed(2)); }
const far = factors.H.concat(factors.U).filter(x => Math.abs(x[0] - 1) > 0.25).sort((x, y) => x[0] - y[0]);
if (far.length) console.log('  more than 25% from 1 (' + far.length + '): ' + far.map(x => x[1] + ' ' + x[0].toFixed(2)).join('; '));

// ── 3. of the councils the Forge holds in its latest month, how many have a history (read-only) ──
const now = cli("select state, name, ptype from public.forge_cl_suburbs where level = 'lga' and month = (select max(month) from public.forge_cl_suburbs where level = 'lga')");
const today = new Map(); for (const r of now) today.set(councilKey(r.state, r.name) + '|' + r.ptype, r.state + ' ' + r.name + ' ' + r.ptype);
const missing = [...today].filter(([k]) => !series.has(k)).map(([, label]) => label).sort();
console.log('coverage: ' + (today.size - missing.length) + ' of ' + today.size + ' council series in the Forge today have a linked history');
for (const st of Object.keys(states).sort()) { const all = [...today.keys()].filter(k => k.startsWith(st + '|')), h = all.filter(k => k.endsWith('|H')), u = all.filter(k => k.endsWith('|U'));
  console.log('  ' + st.padEnd(4) + 'houses ' + h.filter(k => series.has(k)).length + ' of ' + h.length + ' · units ' + u.filter(k => series.has(k)).length + ' of ' + u.length); }
if (missing.length) console.log('  without one (' + missing.length + '): ' + missing.filter(x => x.endsWith(' H')).slice(0, 50).join('; ') + ' … (houses shown; units are mostly thin)');

const payload = {
  note: 'Council 12-month median sale price, ' + FIRST + ' to ' + LAST + ', from the CoreLogic CSTDAT4294 extract; medians resting on fewer than ' + MIN_SALES + ' sales left out; each series scaled (k) to meet forge_cl_suburbs at ' + LINK + '. Built once by scripts/build-cl-lga-history.mjs. Read by Portfolio Indexation for purchases made before July 2018.',
  built: new Date().toISOString().slice(0, 10), source: 'CoreLogic CSTDAT4294 council history', first: FIRST, last: LAST, minSales: MIN_SALES, link: LINK, states,
};
console.log('payload ' + Math.round(JSON.stringify(payload).length / 1024) + ' KB');
if (!WRITE) console.log('dry run — nothing written. Re-run with --write to store it.');
else {
  if (existsSync('.env')) for (const ln of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = ln.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!KEY) { console.error('Missing SUPABASE_SERVICE_ROLE_KEY in .env — nothing written'); process.exit(1); }
  const { createClient } = await import('@supabase/supabase-js');
  const sb = createClient(process.env.SUPABASE_URL, KEY, { auth: { persistSession: false } });
  const { error } = await sb.from('forge_cotality').upsert({ id: ROW_ID, data: payload, file_name: 'CSTDAT4294 council history ' + FIRST + ' to ' + LAST, uploaded_by: 'build-cl-lga-history', updated_at: new Date().toISOString() }, { onConflict: 'id' });
  if (error) { console.error('write failed: ' + error.message); process.exitCode = 1; }
  else console.log('WRITTEN forge_cotality id=' + ROW_ID);
}
