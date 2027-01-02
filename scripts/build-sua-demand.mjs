// =============================================================================
// build-sua-demand.mjs — the Demand Score for the top 100 Significant Urban
// Areas (SUAs), houses only: the "Top 100 SUAs" view of tools/demand-score.html
// (forge_cotality id `sua_demand`).
//
// It is its own score beside the 36 markets', not a wider copy of it. The formula
// and the benchmark row are the page's own (PP_DEMAND_ENGINE, loaded from the
// page, never copied); the inputs differ:
//
//   population     the SUA's ABS population, from forge_cotality `cl_region_history`
//                  (which also holds the list of 100 and smooth / workforce)
//   listings       Cotality `listings1` (houses for sale in the latest month) summed
//                  over the suburbs inside the SUA. Not `listings12`, which counts
//                  every listing of the past year. The 36 use realestate.com.au counts.
//   vacancy        Cotality's reading for the month, as published. The 36 use our
//                  one-year projection of it.
//   days on market, rent growth over 36 months (one Cotality series, two months)
//
// Vacancy, days on market and rent growth exist by council, not by suburb, so an
// SUA takes the average of its councils, weighted by the share of its houses in each
// (Cotality `props`, summed over the SUA's suburbs by their council). The 8 capitals
// take the Cotality capital city rows instead. Listings are the suburbs' sum for the
// capitals too: Cotality's capital city is a wider area than the SUA (Sydney's holds
// the Central Coast, which is an SUA of its own), and the population is the SUA's.
//
// An SUA is left unscored, with the reason, when an input is missing. Nothing is
// guessed or filled. Marks: `shared` (same main council as another SUA), `thin`
// (see THIN). Suburb -> SUA names: scripts/data/sua-suburbs-2021.json.
//
//   node scripts/build-sua-demand.mjs [--vacancy-lga <csv> --vacancy-capitals <csv>] [--bench sua-median] [--write]
//
//   --vacancy-lga / --vacancy-capitals   the monthly Cotality CustomMT files. Without them the
//                        same readings come from the rows the Data Forge upload already keeps:
//                        `lga_vacancy_history` and `cot_rentvacancy_history`.
//   --bench sua-median   grade against the SUAs' own median listings per 1,000, instead of the
//                        fixed benchmark the 36 houses markets use. The median of the first
//                        month stored this way is kept as the constant for the months after.
//   --write              store the row; also needs HUB_WRITE=1. Months already stored are kept.
//
// The dry run (default) prints coverage only and writes scratch/sua-demand/row-dry.json.
// Run it after each Cotality month lands (the Cotality drop and the rent/vacancy drop).
// =============================================================================
import { createClient } from '@supabase/supabase-js';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROW_ID = 'sua_demand';
const arg = n => { const i = process.argv.indexOf('--' + n); return i < 0 ? null : process.argv[i + 1]; };
const WRITE = process.argv.includes('--write');
const BENCH = arg('bench') || 'committee';
const MIN_COVER = 0.8;     // councils with all three readings must hold this share of the SUA's houses
/* days on market and rent rest on 12 months of sales and rental listings; the vacancy is one month's count, so at about
   four rental listings a week or fewer one or two homes move it */
const THIN = { sales: 50, listings: 50, rentals: 200 };
const THIN_RULE = 'fewer than ' + THIN.sales + ' house sales in 12 months or ' + THIN.listings + ' houses for sale in the SUA, or fewer than ' + THIN.rentals + ' house rental listings in 12 months in its councils';
const log = (...a) => console.log(...a);

const num = v => (v == null || v === '' || !isFinite(Number(v))) ? null : Number(v);
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
const addM = (m, n) => { const d = new Date(m + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
const median = a => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
const canonSub = n => String(n || '').toUpperCase().replace(/\s*\([^)]*\)\s*$/, '').replace(/['’`.]/g, '').replace(/[^A-Z0-9]+/g, ' ').trim();   // as build-cl-region-history.mjs
const canonCity = n => String(n || '').toUpperCase().replace(/^GREATER\s+/, '').trim();
const lgaKey = (state, name) => (String(state || '') + ' ' + String(name || '')).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');   // as build-lga-vacancy-history.mjs

/* the page's own engine, lifted from the page (the extractor in build-cotality-rvd-history.mjs) */
function loadEngine() {
  const html = readFileSync(join(ROOT, 'tools', 'demand-score.html'), 'utf8');
  const start = html.indexOf('const PP_DEMAND_ENGINE = (function () {');
  const marker = html.indexOf('window.PP_DEMAND_ENGINE = PP_DEMAND_ENGINE', start);
  const end = marker < 0 ? -1 : html.lastIndexOf('\n', html.lastIndexOf('try', marker));
  if (start < 0 || end <= start) throw new Error('PP_DEMAND_ENGINE not found in tools/demand-score.html');
  return new Function(html.slice(start, end) + '\n return PP_DEMAND_ENGINE;')();
}

/* a Cotality CustomMT file: houses only, one month; key -> vacancy in PERCENT (the file holds a fraction) */
function readVacancyCsv(file, nameCol, keyOf) {
  const rows = readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean)
    .map(l => (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) || []).map(c => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"')));
  const head = rows[0], col = n => { const i = head.indexOf(n); if (i < 0) throw new Error('column "' + n + '" not found in ' + file); return i; };
  const st = col('State'), nm = col(nameCol), pt = col('Property Type'), me = col('Month end'), vr = col('Vacancy Rate (1 month)');
  const out = {}, months = new Set();
  for (const r of rows.slice(1)) {
    if (r[pt] !== 'H') continue;
    months.add(String(r[me]).slice(0, 7));
    const v = num(r[vr]); if (v == null) continue;
    if (!(v >= 0 && v < 1)) throw new Error('vacancy is not a fraction in ' + file);
    out[keyOf(r[st], r[nm])] = v * 100;
  }
  if (months.size !== 1) throw new Error('expected one month in ' + file + ', found ' + months.size);
  return { month: [...months][0], vr: out };
}

async function main() {
  if (BENCH !== 'committee' && BENCH !== 'sua-median') throw new Error('--bench is sua-median or left out');
  const csvL = arg('vacancy-lga'), csvC = arg('vacancy-capitals');
  if (!csvL !== !csvC) throw new Error('give both --vacancy-lga and --vacancy-capitals, or neither');
  if (WRITE && process.env.HUB_WRITE !== '1') throw new Error('refusing: --write needs HUB_WRITE=1');
  if (existsSync(join(ROOT, '.env'))) for (const ln of readFileSync(join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
    const m = ln.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY in .env');
  const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const ok = (what, { data, error }) => { if (error) throw new Error(what + ': ' + error.message); return data; };
  const row = async (id, sel) => ok(id, await sb.from('forge_cotality').select(sel).eq('id', id).maybeSingle());
  /* a few metric keys of one month and level, houses, paged past the 1,000-row cap on the table's own key order */
  const cl = async (month, level, cols, keys) => {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const d = ok('forge_cl_suburbs ' + month + ' ' + level, await sb.from('forge_cl_suburbs').select([...cols, ...keys.map(k => k + ':metrics->' + k)].join(','))
        .eq('month', month).eq('level', level).eq('ptype', 'H').order('state').order('name_key').range(from, from + 999));
      out.push(...d); if (d.length < 1000) return out;
    }
  };

  // ── 1. read ────────────────────────────────────────────────────────────────
  const ENGINE = loadEngine();
  const MAP = JSON.parse(readFileSync(join(ROOT, 'scripts', 'data', 'sua-suburbs-2021.json'), 'utf8')).sua;
  const latest = ok('latest month', await sb.from('forge_cl_suburbs').select('month').eq('level', 'suburb').eq('ptype', 'H').order('month', { ascending: false }).limit(1));
  const MONTH = latest[0].month, BACK = addM(MONTH, -36);
  const reg = await row('cl_region_history', 'top:data->lists->top,regions:data->regions,pop:data->pop');
  const fixed = await row('rvd_v3_methods', 'bench:data->benchFixed');
  if (!reg || !(reg.top || []).length) throw new Error('cl_region_history holds no list of SUAs');
  if (!(fixed && fixed.bench && fixed.bench.h > 0)) throw new Error('benchFixed.h not found in rvd_v3_methods');
  const subs = await cl(MONTH, 'suburb', ['state', 'name', 'postcode', 'lga'], ['props', 'listings1', 'sales12']);
  const place = { lga: {}, capital: {} };     // key -> { dom, rent, rentals, rent3, vr }
  for (const level of ['lga', 'capital']) {
    const key = r => level === 'lga' ? lgaKey(r.state, r.name) : canonCity(r.name);
    for (const r of await cl(MONTH, level, ['state', 'name'], ['dom', 'rent', 'rentListings'])) place[level][key(r)] = { dom: num(r.dom), rent: num(r.rent), rentals: num(r.rentListings) || 0 };
    for (const r of await cl(BACK, level, ['state', 'name'], ['rent'])) { const p = place[level][key(r)]; if (p) p.rent3 = num(r.rent); }
  }
  let vacSource;
  if (csvL) {
    const L = readVacancyCsv(csvL, 'Council Name', lgaKey), C = readVacancyCsv(csvC, 'Capital City', (s, n) => canonCity(n));
    if (L.month !== MONTH || C.month !== MONTH) throw new Error('the vacancy files are for ' + L.month + ' and ' + C.month + ', the Cotality suburb data for ' + MONTH);
    for (const [k, v] of Object.entries(L.vr)) if (place.lga[k]) place.lga[k].vr = v;
    for (const [k, v] of Object.entries(C.vr)) if (place.capital[k]) place.capital[k].vr = v;
    vacSource = 'the Cotality files';
  } else {
    const L = await row('lga_vacancy_history', 'lgas:data->lgas'), C = await row('cot_rentvacancy_history', 'regions:data->regions');
    for (const [k, p] of Object.entries(place.lga)) { const e = ((((L || {}).lgas || {})[k] || {}).months || {})[MONTH]; if (e && e.h) p.vr = num(e.h.vr); }
    for (const [k, p] of Object.entries(place.capital)) { const e = (((C || {}).regions || {})[k.toLowerCase()] || {})[MONTH]; if (e && e.h) p.vr = num(e.h.vr); }
    vacSource = 'the stored rows lga_vacancy_history and cot_rentvacancy_history';
  }

  // ── 2. one row per SUA ─────────────────────────────────────────────────────
  const suaOf = {};
  for (const [code, o] of Object.entries(MAP)) for (const [st, names] of Object.entries(o.suburbs)) for (const n of names) suaOf[st + '|' + n] = code;
  const inside = {};
  for (const s of subs) {
    const k = s.state + '|' + canonSub(s.name), code = suaOf[k] || suaOf[k + '|' + String(s.postcode || '').padStart(4, '0')];
    if (code) (inside[code] = inside[code] || []).push(s);
  }
  const suas = reg.top.map(id => {
    const r = reg.regions[id], mine = inside[id.slice(3)] || [], sum = k => mine.reduce((a, s) => a + (num(s[k]) || 0), 0);
    const o = { key: id, name: r.name, st: r.st, type: r.type, pop: r.pop, listings: sum('listings1'), _sales: sum('sales12') };
    const parts = {};                          // place -> houses
    if (r.kind === 'capital') parts[canonCity(r.name)] = 1;
    else for (const s of mine) if (num(s.props) > 0) parts[lgaKey(s.state, s.lga)] = (parts[lgaKey(s.state, s.lga)] || 0) + num(s.props);
    const label = {}; for (const s of mine) label[lgaKey(s.state, s.lga)] = s.lga;
    const level = r.kind === 'capital' ? 'capital' : 'lga', all = Object.values(parts).reduce((a, b) => a + b, 0);
    const list = Object.entries(parts).sort((a, b) => b[1] - a[1]).map(([k, w]) => ({ k, w, p: place[level][k] || {} }));
    const lacks = p => [p.vr == null && 'vacancy', p.dom == null && 'days on market', (p.rent == null || !(p.rent3 > 0)) && 'rent 36 months apart'].filter(Boolean);
    const use = list.filter(c => !lacks(c.p).length), held = use.reduce((a, c) => a + c.w, 0);
    o.councils = r.kind === 'capital' ? ['Cotality capital city'] : use.filter(c => c.w / held >= 0.005).map(c => [label[c.k], Math.round(100 * c.w / held)]);
    o._main = r.kind === 'capital' ? null : (list[0] || {}).k;
    if (!(o.pop > 0)) o.why = 'no population';
    else if (!(o.listings > 0)) o.why = 'no Cotality listings';
    else if (!all || held / all < MIN_COVER) { const big = list.find(c => lacks(c.p).length); o.why = big ? 'no ' + lacks(big.p).join(' or ') + ' for ' + (label[big.k] || r.name) : 'no council found'; }
    if (o.why) return o;
    const avg = f => use.reduce((a, c) => a + c.w * f(c.p), 0) / held;
    o.cover = Math.round(100 * held / all);
    /* rounded first, then scored, so the stored row can be re-scored to the same number */
    o.l1k = r2(o.listings / o.pop * 1000); o.vr = r2(avg(p => p.vr)); o.dom = r1(avg(p => p.dom)); o.rg = r2(100 * avg(p => p.rent / p.rent3 - 1));
    o.thin = [o._sales < THIN.sales && 'sales', o.listings < THIN.listings && 'listings', use.reduce((a, c) => a + c.p.rentals, 0) < THIN.rentals && 'rentals'].filter(Boolean);
    return o;
  });
  for (const o of suas) o.shared = o._main ? suas.filter(x => x !== o && x._main === o._main).map(x => x.name) : [];

  // ── 3. score ───────────────────────────────────────────────────────────────
  const scored = suas.filter(o => !o.why);
  const old = await row(ROW_ID, 'data'), frozen = old && old.data && old.data.bench;
  const bench = BENCH === 'committee' ? { kind: BENCH, h: fixed.bench.h, basis: 'the fixed benchmark of the 36 houses markets' }
    : frozen && frozen.kind === BENCH ? frozen
    : { kind: BENCH, h: r2(median(scored.map(o => o.l1k))), basis: 'the median of the SUAs scored in ' + MONTH };
  const input = o => ({ population: o.pop, listings: o.listings, vr: o.vr, dom: o.dom, rentGrowth: o.rg / 100 });
  const Nb = ENGINE.benchmark([], bench.h).Nb;
  for (const o of scored) o.score = r1(ENGINE.scoreOne(input(o), Nb));
  for (const o of suas) { delete o._sales; delete o._main; }

  const months = { ...((old && old.data && old.data.months) || {}) };
  months[MONTH] = { bench, suas: Object.fromEntries(scored.map(o => [o.key, [o.score, o.listings, o.pop, o.vr, o.dom, o.rg]])) };
  const stored = Object.keys(months).sort();
  if (stored[stored.length - 1] !== MONTH) throw new Error('the stored row already holds a later month than ' + MONTH);
  const data = {
    month: MONTH, built: new Date().toISOString(), property: 'houses', bench, thinRule: THIN_RULE,
    note: 'Demand Score for the top 100 Significant Urban Areas, houses, by scripts/build-sua-demand.mjs. Not comparable with the 36 markets. listings = Cotality listings1 summed over the suburbs in the SUA; pop = ABS ' + reg.pop.year + '; vr (%), dom (days) and rg (rent growth over 36 months, %) = the council readings averaged by the share of the SUA\'s houses in each council (councils: [name, %]), or the Cotality capital city row for the 8 capitals. months[YYYY-MM].suas[key] = [score, listings, pop, vr, dom, rg].',
    suas, months,
  };

  // ── 4. report: coverage and agreement, no figures of any place ─────────────
  const json = JSON.stringify(data), pct = (a, b) => a + ' of ' + b;
  log('month ' + MONTH + ' (rent against ' + BACK + '), vacancy from ' + vacSource + ', benchmark ' + BENCH + ' (' + bench.h.toFixed(3) + ' listings per 1,000)');
  log('suburbs placed in an SUA: ' + Object.values(inside).flat().length + ' of ' + subs.length + '; SUAs with none: ' + (reg.top.filter(id => !inside[id.slice(3)]).length));
  log('scored ' + pct(scored.length, suas.length) + (scored.length < suas.length ? '; unscored: ' + suas.filter(o => o.why).map(o => o.name + ' (' + o.why + ')').join('; ') : ''));
  log('shared ' + suas.filter(o => o.shared.length).length + ': ' + suas.filter(o => o.shared.length).map(o => o.name).join('; '));
  for (const k of ['sales', 'listings', 'rentals']) log('thin on ' + k + ' ' + scored.filter(o => o.thin.includes(k)).length + ': ' + scored.filter(o => o.thin.includes(k)).map(o => o.name).join('; '));
  log('thin in all ' + scored.filter(o => o.thin.length).length + '; councils hold under all of the houses for ' + scored.filter(o => o.cover < 100).length + ' (lowest ' + Math.min(...scored.map(o => o.cover)) + '%)');
  const sc = scored.map(o => o.score).sort((a, b) => a - b);
  log('scores: ' + sc.filter(s => s <= -20).length + ' at the floor (-20), ' + sc.filter(s => s < 0).length + ' below 0, ' + sc.filter(s => s >= 25).length + ' at 25 or more, ' + sc.filter(s => s >= 80).length + ' at the cap (80); median ' + median(sc));
  await agreement();
  log('row ' + (json.length / 1024).toFixed(1) + ' KB, months held: ' + stored.join(', '));

  /* against today's 36: each market beside the SUA named after it (first name of a joint one), on the newest
     capture re-graded on the fixed benchmark, which is what the page shows */
  async function agreement() {
    const di = ok('forge_demand_inputs', await sb.from('forge_demand_inputs').select('regions:data->regions').eq('id', 'latest').maybeSingle()).regions;
    const cap = ok('captures', await sb.from('forge_demand_snapshots').select('version,houses:data->houses').like('version', 'cot-%').order('version', { ascending: false }).limit(1))[0];
    const NbC = ENGINE.benchmark([], fixed.bench.h).Nb, pairs = [];
    for (const o of scored) {
      const slug = o.name.split('–')[0].toLowerCase().replace(/[^a-z0-9]+/g, '-'), c = cap.houses[slug], d = di[slug];
      if (c && d && d.listings_h > 0 && c.pop > 0) pairs.push({ sua: o.score, now: ENGINE.scoreOne({ population: c.pop, listings: c.listings, vr: c.avr, dom: c.dom, rentGrowth: c.rg / 100 }, NbC), ratio: o.l1k / (d.listings_h / c.pop * 1000) });
    }
    const rank = a => a.map(v => a.filter(x => x < v).length + (a.filter(x => x === v).length + 1) / 2), mean = a => a.reduce((x, y) => x + y, 0) / a.length;
    const a = rank(pairs.map(p => p.sua)), b = rank(pairs.map(p => p.now)), ma = mean(a), mb = mean(b);
    const rho = a.reduce((s, x, i) => s + (x - ma) * (b[i] - mb), 0) / Math.sqrt(a.reduce((s, x) => s + (x - ma) ** 2, 0) * b.reduce((s, x) => s + (x - mb) ** 2, 0));
    const q = pairs.map(p => p.ratio).sort((x, y) => x - y);
    log('against the 36 (' + cap.version + '), ' + pairs.length + ' places in both: listings per 1,000, Cotality over realestate.com.au, median ratio ' + median(q).toFixed(2) + ' (middle half ' + q[Math.floor(q.length / 4)].toFixed(2) + ' to ' + q[Math.floor(3 * q.length / 4)].toFixed(2) + ')');
    log('  scores within 10 points: ' + pairs.filter(p => Math.abs(p.sua - p.now) <= 10).length + '; median difference (SUA minus today) ' + median(pairs.map(p => p.sua - p.now)).toFixed(1) + '; rank correlation ' + rho.toFixed(2));
  }

  // ── 5. store ───────────────────────────────────────────────────────────────
  if (!WRITE) {
    const out = join(ROOT, 'scratch', 'sua-demand'); mkdirSync(out, { recursive: true });
    const f = join(out, 'row-dry.json'); writeFileSync(f, json);
    log('dry run, nothing stored: ' + f);
    return;
  }
  ok('write', await sb.from('forge_cotality').upsert({ id: ROW_ID, data, file_name: 'forge_cl_suburbs ' + MONTH + ' + Cotality vacancy', uploaded_by: 'build-sua-demand', updated_at: data.built }, { onConflict: 'id' }));
  const back = (await row(ROW_ID, 'data')).data;
  const same = back.built === data.built && back.suas.length === suas.length && stored.every(m => back.months[m] && Object.keys(back.months[m].suas).length === Object.keys(months[m].suas).length);
  if (!same) throw new Error('the row read back does not match what was sent');
  log('WRITTEN forge_cotality id=' + ROW_ID + ', read back: ' + back.suas.length + ' SUAs, months ' + Object.keys(back.months).sort().join(', '));
}
main().catch(e => { console.error('build-sua-demand: ' + e.message); process.exitCode = 1; });
