// =============================================================================
// build-cl-city-suburbs.mjs — a capital's suburbs for Market Cycles' "Regional growth" Swarm, drawn around the
// capital's own figure (forge_cotality id `cl_city_suburbs`). A SAMPLE: Melbourne only.
//
// WHY THIS EXISTS
// ---------------
// David, 2026-12-02, after the Regional growth Swarm: "do this for a median price of Melbourne versus suburbs of
// Melbourne … the median price of the city is the dog and then the suburbs are the tail … Just do it for Melbourne,
// so we can see it before you spend too much work on it." Van chose suburbs (not councils), with Regional growth's
// 20-sales rule.
//
// WHAT IT WRITES
// --------------
//   forge_cotality / cl_city_suburbs (a row of its own; cl_region_history is not touched)
//     data.from, data.to, data.months, data.minSales   as in cl_region_history (the same months)
//     data.lists[key]       the suburb ids of one capital, key = CITIES[...].key ('mel')
//     data.lanes[key]       [{ name, councils: [...] }]: the capital's metropolitan regions, one Swarm lane each
//     data.city[key]        { name, id, lanesFrom }: the capital, the id of its region entry, where its lanes come from
//     data.regions[id]      a suburb: { name, kind: 'suburb', st, area (its council), lane (index into lanes[key]),
//                           pop, v: { own: { H, U } } }; own = its own 12-month median sale price in $100 on
//                           data.months, null where it rests on fewer than minSales sales in 12 months, packed
//                           { s: first index into months, d: values }.
//                           The capital: { name, kind: 'capital', st, city, pop }, no series: the page draws it from
//                           cl_capital_history + the Forge's capital rows, exactly as on Rolling capital growth.
//
// HOW
// ---
//   Suburbs: every Cotality suburb whose council (Cotality's own, the Forge's latest month that has it; for a suburb
//   only in the history, the council the history files it under) is one of the capital's metropolitan councils.
//   History (January 1980 to June 2018) and the Forge (July 2018 on) are the same suburb when state, name (upper case,
//   no "(Vic.)" qualifier, no punctuation) and postcode agree; a suburb left over on one side is then tried by name
//   alone within the same council (a postcode that moved). Joined as build-cl-region-history.mjs joins them: the
//   history to June 2018, the Forge from July 2018, no rescaling.
//   People: Census 2021 usual residents of the ABS suburb (SAL) the Cotality suburb matches (state and name,
//   postcode settles a name used twice), summed from mesh blocks.
//
// WHERE IT READS (nothing here is committed; this repo is public)
//   scratch/_mc-regions/cache/hist.json and geo.json, as build-cl-region-history.mjs leaves them (run that one,
//   dry, first if they are missing); ~/Downloads/corelogic-history/reduced/series-<ST>.jsonl for the council of each
//   history suburb; the ABS allocation files in scratch/_mc-regions/abs for the people; the Forge through the Supabase
//   CLI (`supabase db query --linked`, read-only SELECTs), cached per month under scratch/_mc-regions/cache.
//
//   node scripts/build-cl-city-suburbs.mjs            dry run (default): writes scratch/_mc-regions/cl_city_suburbs.json
//   node scripts/build-cl-city-suburbs.mjs --write    store it (needs the service key in .env)
// =============================================================================
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = n => (process.argv.find(a => a.startsWith('--' + n + '=')) || '').slice(n.length + 3);
const WRITE = process.argv.includes('--write'), FRESH = process.argv.includes('--fresh');
const OUT = join(ROOT, 'scratch', '_mc-regions'), CACHE = join(OUT, 'cache'), ABS_DIR = join(OUT, 'abs');
const HIST_DIR = arg('dir') || join(homedir(), 'Downloads', 'corelogic-history');
const ROW_ID = 'cl_city_suburbs', MIN_SALES = 20;
mkdirSync(CACHE, { recursive: true });
const log = (...a) => console.log(...a);

/* the capitals built. Melbourne: the 31 metropolitan councils in the six metropolitan regions of Plan Melbourne
   2017-2050 (Metropolitan Partnerships), the Victorian Government's grouping. Council names as Cotality files them
   (canonLga below); Merri-bek is still "Moreland" there. Another capital is another entry here. */
const CITIES = [{
  key: 'mel', city: 'Melbourne', st: 'VIC', sua: 'Melbourne', lanesFrom: 'Plan Melbourne 2017-2050',
  lanes: [
    ['Inner Metro', ['Melbourne', 'Port Phillip', 'Yarra']],
    ['Inner South East', ['Bayside', 'Boroondara', 'Glen Eira', 'Stonnington']],
    ['Northern', ['Banyule', 'Darebin', 'Hume', 'Moreland', 'Nillumbik', 'Whittlesea']],
    ['Western', ['Brimbank', 'Hobsons Bay', 'Maribyrnong', 'Melton', 'Moonee Valley', 'Wyndham']],
    ['Eastern', ['Knox', 'Manningham', 'Maroondah', 'Monash', 'Whitehorse', 'Yarra Ranges']],
    ['Southern', ['Cardinia', 'Casey', 'Frankston', 'Greater Dandenong', 'Kingston', 'Mornington Peninsula']],
  ],
  shown: { Moreland: 'Merri-bek' },
  renamed: { 'ROSEBUD WEST|3940': 'CAPEL SOUND|3940' },   /* history name -> Forge name: Rosebud West became Capel Sound in 2019 */
}];

/* the rules of build-cl-region-history.mjs */
const canonLga = n => String(n || '').toUpperCase().replace(/\s*\([^)]*\)/g, ' ').replace(/&/g, ' ').replace(/[^A-Z0-9]+/g, ' ')
  .replace(/\b(THE|AND)\b/g, ' ').replace(/\s+/g, ' ').trim().replace(/ (SHIRE|REGIONAL|CITY)$/, '');
const canonSub = n => String(n || '').toUpperCase().replace(/\s*\([^)]*\)\s*$/, '').replace(/['’`.]/g, '').replace(/[^A-Z0-9]+/g, ' ').trim();
const num = v => { if (v == null || v === '') return null; const n = Number(String(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : null; };
const addM = (m, n) => { let y = +m.slice(0, 4), k = +m.slice(5, 7) - 1 + n; y += Math.floor(k / 12); k = ((k % 12) + 12) % 12; return y + '-' + String(k + 1).padStart(2, '0'); };
const readJson = f => JSON.parse(readFileSync(f, 'utf8'));
const kb = o => Math.round(JSON.stringify(o).length / 1024) + ' KB';
const H_FROM = '1980-01', H_TO = '2018-06';
const hIdx = m => (+m.slice(0, 4) - 1980) * 12 + (+m.slice(5, 7) - 1);
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

let CLI = null;
function cli(sql) {
  if (!CLI) { const local = join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'Programs', 'supabase', 'supabase.exe'); CLI = existsSync(local) ? local : 'supabase'; }
  const t = execFileSync(CLI, ['db', 'query', '--linked', sql], { cwd: ROOT, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const j = JSON.parse(t.slice(t.indexOf('{')));
  if (!Array.isArray(j.rows)) throw new Error('unexpected CLI reply: ' + t.slice(0, 200));
  return j.rows;   // data only
}

// ── inputs ──────────────────────────────────────────────────────────────────────
for (const f of ['hist.json', 'geo.json']) if (!existsSync(join(CACHE, f))) throw new Error('no ' + join(CACHE, f) + ': run node scripts/build-cl-region-history.mjs (a dry run) first');
const hist = readJson(join(CACHE, 'hist.json')), geo = readJson(join(CACHE, 'geo.json'));
const TO = cli("select max(month) as m from public.forge_cl_suburbs where level = 'suburb'")[0].m;
if (!/^\d{4}-\d{2}$/.test(TO)) throw new Error('no latest month in the Forge');
/* MONTHS exactly as build-cl-region-history.mjs picks them, so the page's periods mean the same here */
const ends = new Set([6, 12]), toEnds = new Set([+TO.slice(5, 7), ((+TO.slice(5, 7) + 5) % 12) + 1]), back30 = addM(TO, -360);
const MONTHS = []; for (let m = H_FROM; m <= TO; m = addM(m, 1)) if (ends.has(+m.slice(5, 7)) || (toEnds.has(+m.slice(5, 7)) && m >= back30)) MONTHS.push(m);
const NM = MONTHS.length, forgeMonths = MONTHS.filter(m => m > H_TO);
log('months: ' + NM + ' (' + MONTHS[0] + ' .. ' + TO + '), the Forge ' + forgeMonths.length + ' of them');

/* Census 2021 persons per ABS suburb (SAL), from mesh blocks (cache/sal-persons.json) */
function salPersons() {
  const f = join(CACHE, 'sal-persons.json'); if (existsSync(f)) return readJson(f);
  log('people: reading the ABS mesh block files (a minute or two)');
  const XLSX = createRequire(import.meta.url)('xlsx');
  const rowsOf = file => { const wb = XLSX.readFile(join(ABS_DIR, file), { dense: true }); const out = []; for (const s of wb.SheetNames) for (const r of XLSX.utils.sheet_to_json(wb.Sheets[s], { header: 1, defval: null, raw: true })) out.push(r); return out; };
  const persons = new Map();
  for (const r of rowsOf('mbcounts.xlsx')) if (r && r[0] != null && isFinite(+r[4])) persons.set(String(r[0]), +r[4]);
  const rows = rowsOf('SAL_2021_AUST.xlsx'), h = rows[0].map(String), a = h.indexOf('MB_CODE_2021'), b = h.indexOf('SAL_CODE_2021');
  if (a < 0 || b < 0) throw new Error('SAL_2021_AUST: columns not found');
  const out = {}; for (const r of rows.slice(1)) { const p = persons.get(String(r[a])); if (p) out[String(r[b])] = (out[String(r[b])] || 0) + p; }
  writeFileSync(f, JSON.stringify(out)); return out;
}
const SALP = salPersons();

/* the Forge's suburbs of a state, one month: [ptype, name_key, lga, med12, sales12, name] (cache/city-forge-ST-YYYY-MM.json) */
function forgeMonth(st, m, refresh) {
  const f = join(CACHE, 'city-forge-' + st + '-' + m + '.json');
  if (existsSync(f) && !refresh) return readJson(f);
  if (!/^\d{4}-\d{2}$/.test(m) || !/^[A-Z]{2,3}$/.test(st)) throw new Error('bad month or state');
  const rows = cli("select ptype, name_key, name, lga, metrics->>'med12' as m, metrics->>'sales12' as s from public.forge_cl_suburbs where month = '" + m + "' and level = 'suburb' and state = '" + st + "' and ptype in ('H','U')");
  const out = rows.map(r => [r.ptype, r.name_key, r.lga, num(r.m), num(r.s), r.name]);
  writeFileSync(f, JSON.stringify(out)); return out;
}

// ── build each capital ──────────────────────────────────────────────────────────
const payload = { note: '', updated: new Date().toISOString(), from: H_FROM, to: TO, months: MONTHS, minSales: MIN_SALES,
  pop: { year: 2021, source: 'ABS Census 2021 usual residents of each suburb (SAL), from mesh block counts' }, lists: {}, lanes: {}, city: {}, regions: {}, match: {} };
let failed = false;
for (const C of CITIES) {
  const laneOf = {}; C.lanes.forEach(([, cs], i) => cs.forEach(c => { laneOf[canonLga(c)] = i; }));
  /* the history's suburbs of the state: 'NAME|pc' -> { H|U: { med, s12 } }, and the council each is filed under */
  const H = new Map();
  for (const [k, e] of Object.entries(hist)) { const [lev, st, name, pc, pt] = k.split('|'); if (lev !== 's' || st !== C.st) continue; const key = name + '|' + pc; (H.get(key) || H.set(key, {}).get(key))[pt] = e; }
  const hLga = new Map();
  for (const ln of readFileSync(join(HIST_DIR, 'reduced', 'series-' + C.st + '.jsonl'), 'utf8').split('\n')) { if (!ln.trim()) continue; const o = JSON.parse(ln), [name, pc] = o.k.split('|'); hLga.set(name.trim().toUpperCase() + '|' + pc.trim(), o.lga); }
  /* the Forge's suburbs: 'NAME|pc' -> { lga and name (latest month that has them), H|U: { [month index]: [med, sales] } } */
  const F = new Map();
  forgeMonths.forEach((m, n) => { const i = MONTHS.indexOf(m);
    for (const [pt, key, lga, med, s, name] of forgeMonth(C.st, m, FRESH || n >= forgeMonths.length - 2)) {
      let e = F.get(key); if (!e) F.set(key, e = { lga: null, name: null, H: {}, U: {} }); if (lga) e.lga = lga; if (name) e.name = name; if (med > 0) e[pt][i] = [med, s]; } });
  /* the metropolitan suburbs on each side */
  const inCity = lga => laneOf[canonLga(lga)] != null;
  const fKeys = [...F.keys()].filter(k => inCity(F.get(k).lga)), hKeys = [...H.keys()].filter(k => inCity(hLga.get(k)));
  /* match: state + canonical name + postcode; then the leftovers by canonical name within the same council */
  const ck = k => { const [n, pc] = k.split('|'); return canonSub(n) + '|' + String(+pc); };
  const fBy = new Map(fKeys.map(k => [ck(k), k])), pair = new Map(), hLeft = [];
  for (const k of hKeys) { const f = fBy.get(ck(C.renamed[k] || k)); if (f) pair.set(f, k); else hLeft.push(k); }
  const fLeft = fKeys.filter(k => !pair.has(k)), byName = {}, moved = [];
  fLeft.forEach(k => { const nk = canonSub(k.split('|')[0]) + '|' + canonLga(F.get(k).lga); (byName[nk] = byName[nk] || []).push(k); });
  const hOnly = [];
  for (const k of hLeft) { const c = byName[canonSub(k.split('|')[0]) + '|' + canonLga(hLga.get(k))] || [];
    if (c.length === 1 && ![...pair.keys()].includes(c[0])) { pair.set(c[0], k); moved.push(k + ' -> ' + c[0]); } else hOnly.push(k); }
  /* also any forge suburb whose history twin is filed under a council outside the city (a boundary change) */
  for (const k of fKeys) if (!pair.has(k)) { const h = [...H.keys()].find(x => ck(x) === ck(k)); if (h) { pair.set(k, h); moved.push(k + ' <- ' + h + ' (history council ' + hLga.get(h) + ')'); } }
  const fOnly = fKeys.filter(k => !pair.has(k));
  log('\n' + C.city + ': ' + fKeys.length + ' suburbs in the Forge, ' + hKeys.length + ' in the history; ' + (pair.size - moved.length) + ' matched by name and postcode (' + hKeys.filter(k => C.renamed[k] && pair.has(fBy.get(ck(C.renamed[k])))).length + ' of them under a later name), ' + moved.length + ' by name in the same council or across a council boundary');
  if (moved.length) log('  matched the second way: ' + moved.join('; '));
  log('  Forge only (no history; they start July 2018): ' + fOnly.length + (fOnly.length ? ' — ' + fOnly.join('; ') : ''));
  log('  history only (gone from the Forge; figures to June 2018 only): ' + hOnly.length + (hOnly.length ? ' — ' + hOnly.join('; ') : ''));

  /* ABS suburb for the people */
  const salByName = {}; for (const [c, o] of Object.entries(geo.sal)) if (o.st === C.st) { const k = canonSub(o.name); (salByName[k] = salByName[k] || []).push(c); }
  const salOf = key => { const [n, pc] = key.split('|'), c = salByName[canonSub(n)] || []; return c.length === 1 ? c[0] : c.find(x => geo.sal[x].poa.includes(pc.padStart(4, '0'))) || null; };

  const ids = [], noPeople = [], jumps = [];
  const sub = [...fKeys.map(k => [k, pair.get(k) || null]), ...hOnly.map(k => [null, k])];
  for (const [fk, hk] of sub) {
    const key = fk || hk, lga = fk ? F.get(fk).lga : hLga.get(hk), lane = laneOf[canonLga(lga)], v = {};
    for (const pt of ['H', 'U']) {
      const a = Array(NM).fill(null), h = hk && H.get(hk) && H.get(hk)[pt], f = fk && F.get(fk)[pt];
      MONTHS.forEach((m, i) => {
        if (m <= H_TO) { if (h) { const j = hIdx(m); if (h.med[j] > 0 && h.s12[j] >= MIN_SALES) a[i] = Math.round(h.med[j] / 100); } }
        else if (f && f[i] && f[i][0] > 0 && f[i][1] >= MIN_SALES) a[i] = Math.round(f[i][0] / 100);
      });
      /* a join worth a look: June 2018 to December 2018 off by more than 35% */
      const i0 = MONTHS.indexOf('2018-06'), i1 = MONTHS.indexOf('2018-12');
      if (a[i0] && a[i1] && Math.abs(Math.log(a[i1] / a[i0])) > Math.log(1.35)) jumps.push(key + ' ' + pt + ' ' + a[i0] * 100 + ' -> ' + a[i1] * 100);
      const s = a.findIndex(x => x != null); let e = a.length; while (e > s && a[e - 1] == null) e--;
      v[pt] = s < 0 ? null : { s, d: a.slice(s, e) };
    }
    if (!v.H && !v.U) continue;   // never 20 sales in a year: no dot ever
    const [n, pc] = key.split('|'), sal = salOf(key), pop = sal ? Math.round(SALP[sal] || 0) : 0;
    if (!pop) noPeople.push(key);
    const name = (fk && F.get(fk).name) || n.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());   /* the Forge's spelling; a suburb only in the history, title case */
    const id = slug(C.st + '_' + key.replace('|', '_')), council = C.shown[lga] || String(lga).replace(/ \((Vic\.|NSW|Qld|SA|WA|Tas\.|NT|ACT)\)$/, '');
    payload.regions[id] = { name, kind: 'suburb', st: C.st, area: council, lane, pop, pc, v: { own: v } };
    ids.push(id);
  }
  /* a name used twice in the city says its postcode */
  const seen = {}; ids.forEach(id => { const r = payload.regions[id]; (seen[r.name] = seen[r.name] || []).push(id); });
  Object.values(seen).filter(l => l.length > 1).forEach(l => l.forEach(id => { payload.regions[id].name += ' ' + payload.regions[id].pc; }));
  ids.forEach(id => { delete payload.regions[id].pc; });
  ids.sort((a, b) => payload.regions[a].name.localeCompare(payload.regions[b].name));
  const capId = C.key + '_capital', suaCode = Object.keys(geo.sua).find(c => geo.sua[c].name === C.sua);
  payload.regions[capId] = { name: C.city, kind: 'capital', st: C.st, city: C.city, pop: suaCode ? geo.sua[suaCode].pop : 0 };
  payload.lists[C.key] = ids;
  payload.lanes[C.key] = C.lanes.map(([name, cs]) => ({ name, councils: cs.map(c => C.shown[c] || c) }));
  payload.city[C.key] = { name: C.city, id: capId, lanesFrom: C.lanesFrom };
  payload.match[C.key] = { forge: fKeys.length, history: hKeys.length, matched: pair.size, forgeOnly: fOnly.length, historyOnly: hOnly.length, noPeople: noPeople.length };

  // ── counts and sanity checks ──
  const R = payload.regions, at = (id, pt, i) => { const p = R[id].v.own[pt]; return p && i >= p.s && i < p.s + p.d.length ? p.d[i - p.s] : null; };
  log('  suburbs with a figure in some year: ' + ids.length + ' (' + (sub.length - ids.length) + ' never reach ' + MIN_SALES + ' sales in 12 months)');
  log('  per lane: ' + C.lanes.map(([nm], i) => nm + ' ' + ids.filter(id => R[id].lane === i).length).join(' · '));
  log('  people: ' + (ids.length - noPeople.length) + ' matched to an ABS suburb; none for ' + noPeople.length + (noPeople.length ? ' (' + noPeople.join('; ') + ')' : '') + '; most ' + Math.max(...ids.map(id => R[id].pop)).toLocaleString('en-AU'));
  for (const pt of ['H', 'U']) {
    const yrs = MONTHS.map((m, i) => [m, i]).filter(([m]) => m.endsWith('-12') || m === TO);
    log('  ' + pt + ' suburbs with a figure (20+ sales), by year: ' + yrs.map(([m, i]) => (m === TO ? m : m.slice(2, 4)) + ':' + ids.filter(id => at(id, pt, i) != null).length).join(' '));
    log('    by lane at ' + TO + ': ' + C.lanes.map(([nm], k) => nm + ' ' + ids.filter(id => R[id].lane === k && at(id, pt, NM - 1) != null).length).join(' · '));
  }
  log('  joins June 2018 -> December 2018 off by more than 35%: ' + jumps.length + (jumps.length ? ' — ' + jumps.slice(0, 20).join('; ') : ''));
  const lgaSeen = new Set(fKeys.map(k => canonLga(F.get(k).lga)));
  const missing = Object.keys(laneOf).filter(c => !lgaSeen.has(c));
  if (missing.length) { log('  COUNCILS NOT FOUND IN THE FORGE: ' + missing.join(', ')); failed = true; }
  else log('  all ' + Object.keys(laneOf).length + ' councils found in the Forge');
}
payload.note = 'Market Cycles, Regional growth, "Melbourne suburbs": each suburb of the capital\'s metropolitan councils with its own 12-month median sale price (houses H, units U) in $100 on data.months (v.own, { s: first index into months, d: values }), null where it rests on fewer than ' + MIN_SALES + ' sales in 12 months; lane = its metropolitan region (lanes[key]); pop = Census 2021 usual residents of its ABS suburb. The capital carries no series: the page uses cl_capital_history and the Forge. Built by scripts/build-cl-city-suburbs.mjs from the CoreLogic CSTDAT4294 history (to June 2018), forge_cl_suburbs (from July 2018) and ABS ASGS Edition 3.';
writeFileSync(join(OUT, 'cl_city_suburbs.json'), JSON.stringify(payload));
log('\npayload ' + kb(payload) + ' -> ' + join(OUT, 'cl_city_suburbs.json'));
if (failed) { console.error('sanity check failed: not written'); process.exit(1); }

if (!WRITE) log('dry run — nothing written. Re-run with --write to store it.');
else {
  try {
    if (existsSync(join(ROOT, '.env'))) for (const ln of readFileSync(join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
      const m = ln.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  } catch { /* no .env */ }
  const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!KEY) { console.error('Missing SUPABASE_SERVICE_ROLE_KEY in .env'); process.exit(1); }
  const { createClient } = await import('@supabase/supabase-js');
  const sb = createClient(process.env.SUPABASE_URL, KEY, { auth: { persistSession: false } });
  const { error } = await sb.from('forge_cotality').upsert({ id: ROW_ID, data: payload, file_name: 'CSTDAT4294 history + forge_cl_suburbs to ' + TO + ' + ABS Census 2021', uploaded_by: 'build-cl-city-suburbs', updated_at: new Date().toISOString() }, { onConflict: 'id' });
  if (error) { console.error('write failed: ' + error.message); process.exitCode = 1; }
  else log('WRITTEN forge_cotality id=' + ROW_ID);
}
