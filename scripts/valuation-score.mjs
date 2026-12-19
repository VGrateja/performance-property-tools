#!/usr/bin/env node
// ════════════════════════════════════════════════════════════════════
// Valuation scorer: how close is a method's value to the manual appraisal?
//
//   node scripts/valuation-score.mjs <set.csv|set.json> --method <column> --manual <column>
//        [--by <column>]...          also break the figures down by this column (type, state, ...)
//        [--low <column> --high <column>]   the method's own range, if it gives one
//        [--min-group 5]             groups smaller than this are folded together
//        [--min-within10 80]         fail (exit 1) if fewer than this % are within 10%
//        [--max-median 6]            fail (exit 1) if the median absolute error is above this %
//
// The set is a list of properties that have BOTH a manual appraisal and the method's value, kept OUTSIDE this
// repo (it is client data; this repo is public). The method can be anything that produces a value: an
// automated valuation, an indexation, a comps calculation.
//
// It prints TOTALS ONLY. It never prints a row, an id, an address or one property's value, and a group with
// fewer than --min-group properties is folded into "(small groups)" so a figure cannot be traced to a property.
// Error = (method value - manual value) / manual value. Positive means the method is HIGH.
//
// No dependencies. Test: node scripts/valuation-score.test.mjs
// ════════════════════════════════════════════════════════════════════
import { readFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const stop = (msg) => { console.error('valuation-score: ' + msg); process.exit(2); };
const opt = (name) => { const i = argv.indexOf(name); return i < 0 ? null : (argv[i + 1] ?? stop(`${name} needs a value`)); };
const opts = (name) => argv.flatMap((a, i) => (a === name ? [argv[i + 1]] : []));
const file = argv[0] && !argv[0].startsWith('--') ? argv[0] : stop('give the file first, then --method <column> --manual <column>');
const METHOD = opt('--method') || stop('--method <column> is required');
const MANUAL = opt('--manual') || stop('--manual <column> is required');
const BY = opts('--by'), LOW = opt('--low'), HIGH = opt('--high');
const MIN_GROUP = Number(opt('--min-group') ?? 5);
const BAR_WITHIN10 = opt('--min-within10'), BAR_MEDIAN = opt('--max-median');

/* ── read the set ───────────────────────────────────────────────────── */
function parseCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i += 1; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i += 1; row.push(cell); cell = ''; if (row.some((x) => x !== '')) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some((x) => x !== '')) rows.push(row);
  const head = rows.shift().map((h) => h.trim());
  return rows.map((r) => Object.fromEntries(head.map((h, k) => [h, r[k] ?? ''])));
}
let rows;
try {
  const text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  rows = /^\s*[[{]/.test(text) ? JSON.parse(text) : parseCsv(text);
  if (!Array.isArray(rows) || !rows.length) throw new Error('no rows');
} catch (e) { stop(`cannot read ${file}: ${e.message}`); }
const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))];
for (const c of [METHOD, MANUAL, ...BY, LOW, HIGH].filter(Boolean)) if (!columns.includes(c)) stop(`no column "${c}". Columns in the file: ${columns.join(', ')}`);
const num = (v) => { if (v === null || v === undefined || v === '') return null; const n = Number(String(v).replace(/[$,\s]/g, '')); return Number.isFinite(n) && n > 0 ? n : null; };

/* ── measure ────────────────────────────────────────────────────────── */
/* Multiply before dividing: 7,000 * 100 / 100,000 is exactly 7, while 7,000 / 100,000 * 100 is 7.000000000000001,
   which would put a value that sits exactly on a bar or a band edge on the wrong side of it. */
const withManual = rows.filter((r) => num(r[MANUAL]) !== null);
const scored = withManual.filter((r) => num(r[METHOD]) !== null).map((r) => ({ r, e: (num(r[METHOD]) - num(r[MANUAL])) * 100 / num(r[MANUAL]) }));
if (!scored.length) stop(`no row has both "${MANUAL}" and "${METHOD}"`);
const median = (list) => { const s = [...list].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const pctile = (list, p) => { const s = [...list].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(p / 100 * s.length) - 1)]; };
const share = (list, test) => list.filter(test).length * 100 / list.length;
const measure = (set) => { const abs = set.map((x) => Math.abs(x.e)); return {
  n: set.length, median: median(abs), mean: abs.reduce((a, b) => a + b, 0) / abs.length, bias: median(set.map((x) => x.e)), p95: pctile(abs, 95),
  w5: share(abs, (a) => a <= 5), w10: share(abs, (a) => a <= 10), w15: share(abs, (a) => a <= 15), over20: share(abs, (a) => a > 20) }; };
const pct = (v) => v.toFixed(1) + '%';
const signed = (v) => (v > 0 ? '+' : v < 0 ? '-' : '') + Math.abs(v).toFixed(1) + '%';

const all = measure(scored);
const out = [];
out.push(`Method "${METHOD}" against manual "${MANUAL}"`, '');
out.push(`with a manual value:      ${withManual.length}`);
out.push(`valued by the method:     ${all.n} (${pct(all.n * 100 / withManual.length)})`);
out.push(`median absolute error:    ${pct(all.median)}`);
out.push(`mean absolute error:      ${pct(all.mean)}`);
out.push(`median signed error:      ${signed(all.bias)}   (positive = the method is high)`);
out.push(`95th percentile:          ${pct(all.p95)}`);
out.push(`within 5%:                ${pct(all.w5)}`);
out.push(`within 10%:               ${pct(all.w10)}`);
out.push(`within 15%:               ${pct(all.w15)}`);
out.push(`over 20%:                 ${pct(all.over20)}`);
if (LOW && HIGH) {
  const ranged = scored.filter((x) => num(x.r[LOW]) !== null && num(x.r[HIGH]) !== null);
  const inside = ranged.filter((x) => num(x.r[MANUAL]) >= num(x.r[LOW]) && num(x.r[MANUAL]) <= num(x.r[HIGH])).length;
  out.push(ranged.length ? `manual value inside the range: ${pct(inside * 100 / ranged.length)} (${inside} of ${ranged.length})` : 'manual value inside the range: no row has both range columns');
}
for (const col of BY) {
  const groups = new Map();
  for (const x of scored) { const k = String(x.r[col] ?? '').trim() || '(blank)'; groups.set(k, [...(groups.get(k) || []), x]); }
  const shown = [...groups].filter(([, set]) => set.length >= MIN_GROUP).sort((a, b) => b[1].length - a[1].length);
  const small = [...groups].filter(([, set]) => set.length < MIN_GROUP).flatMap(([, set]) => set);
  const width = Math.max(16, ...shown.map(([k]) => k.length)) + 2;
  out.push('', `By ${col}:`, `  ${'group'.padEnd(width)}${'n'.padStart(5)}  ${'median'.padStart(8)}  ${'bias'.padStart(8)}  ${'within 10%'.padStart(10)}`);
  const line = (k, m) => `  ${k.padEnd(width)}${String(m.n).padStart(5)}  ${pct(m.median).padStart(8)}  ${signed(m.bias).padStart(8)}  ${pct(m.w10).padStart(10)}`;
  for (const [k, set] of shown) out.push(line(k, measure(set)));
  if (small.length) out.push(line('(small groups)', measure(small)));
}

/* ── the bars ───────────────────────────────────────────────────────── */
const fails = [];
if (BAR_WITHIN10 !== null && all.w10 < Number(BAR_WITHIN10)) fails.push(`within 10% is ${pct(all.w10)}, the bar is ${Number(BAR_WITHIN10)}%`);
if (BAR_MEDIAN !== null && all.median > Number(BAR_MEDIAN)) fails.push(`median absolute error is ${pct(all.median)}, the bar is ${Number(BAR_MEDIAN)}%`);
if (BAR_WITHIN10 !== null || BAR_MEDIAN !== null) out.push('', ...(fails.length ? fails.map((f) => 'FAIL: ' + f) : ['PASS: every bar is met']));
console.log(out.join('\n'));
process.exit(fails.length ? 1 : 0);
