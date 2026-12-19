#!/usr/bin/env node
// Test for scripts/valuation-score.mjs, on made-up figures whose answers are worked out by hand below.
//   node scripts/valuation-score.test.mjs
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const dir = join(tmpdir(), 'valuation-score-test');   // one fixed folder, overwritten on each run
mkdirSync(dir, { recursive: true });
let pass = 0, fail = 0;
const check = (name, ok, detail) => { if (ok) { pass += 1; console.log('PASS  ' + name); } else { fail += 1; console.log('FAIL  ' + name + (detail ? '\n        ' + String(detail).trim().split('\n').join('\n        ') : '')); } };
const run = (...a) => { const r = spawnSync(process.execPath, [join(HERE, 'valuation-score.mjs'), ...a], { encoding: 'utf8' }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };

/* Manual value 100,000 on every row. Method values give errors of 0, +2, -3, +5, -6, +10, -12, +15, +25 percent, and one
   row has no method value. So: 10 with a manual value, 9 valued (90.0%).
     absolute errors sorted: 0 2 3 5 6 10 12 15 25   -> median 6.0, mean 78/9 = 8.7, 95th percentile 25.0
     signed errors sorted:  -12 -6 -3 0 2 5 10 15 25 -> median +2.0
     within 5: 4 of 9 = 44.4   within 10: 6 of 9 = 66.7   within 15: 8 of 9 = 88.9   over 20: 1 of 9 = 11.1
   The first six rows are houses (errors 0 +2 -3 +5 -6 +10: median abs 4.0, median signed +1.0, within 10 = 100.0);
   the last four are units (three valued: -12 +15 +25: median abs 15.0, median signed +15.0, within 10 = 0.0).
   The range columns hold method value -8% / +8%, so the manual value is inside it for errors up to 8%: 0 2 3 5 6 = 5 of 9. */
const vals = [100000, 102000, 97000, 105000, 94000, 110000, 88000, 115000, 125000, ''];
const csv = ['Record ID,"Address, full",Type,Manual Value,AI Value,Low,High',
  ...vals.map((v, i) => [`id-${i}`, `"${i} Made-up Street, Nowhere"`, i < 6 ? 'House' : 'Unit', '"$100,000"', v === '' ? '' : `"$${v.toLocaleString('en-US')}"`, v === '' ? '' : Math.round(v * 0.92), v === '' ? '' : Math.round(v * 1.08)].join(','))].join('\r\n');
const file = join(dir, 'set.csv');
writeFileSync(file, csv);
writeFileSync(join(dir, 'set.json'), JSON.stringify(vals.map((v, i) => ({ id: 'id-' + i, kind: i < 6 ? 'House' : 'Unit', manual: 100000, ai: v === '' ? null : v }))));

let r = run(file, '--method', 'AI Value', '--manual', 'Manual Value');
check('totals: coverage, median and mean error, bias, 95th percentile', r.code === 0 && /with a manual value:\s+10\b/.test(r.out) && /valued by the method:\s+9 \(90\.0%\)/.test(r.out) && /median absolute error:\s+6\.0%/.test(r.out) && /mean absolute error:\s+8\.7%/.test(r.out) && /median signed error:\s+\+2\.0%/.test(r.out) && /95th percentile:\s+25\.0%/.test(r.out), r.out);
check('bands: a value exactly on a band edge counts as inside it', /within 5%:\s+44\.4%/.test(r.out) && /within 10%:\s+66\.7%/.test(r.out) && /within 15%:\s+88\.9%/.test(r.out) && /over 20%:\s+11\.1%/.test(r.out), r.out);
check('no row, id, address or single value is ever printed', r.code === 0 && !/id-\d|Made-up|Nowhere|100,?000|125,?000|88,?000/.test(r.out), r.out);

r = run(file, '--method', 'AI Value', '--manual', 'Manual Value', '--by', 'Type');
check('a group smaller than 5 is folded into "(small groups)", not shown by name', r.code === 0 && /House\s+6\s+4\.0%\s+\+1\.0%\s+100\.0%/.test(r.out) && /\(small groups\)\s+3\s+15\.0%\s+\+15\.0%\s+0\.0%/.test(r.out) && !/^\s*Unit\b/m.test(r.out), r.out);
r = run(file, '--method', 'AI Value', '--manual', 'Manual Value', '--by', 'Type', '--min-group', '3');
check('--min-group lowers that floor', /Unit\s+3\s+15\.0%\s+\+15\.0%\s+0\.0%/.test(r.out), r.out);

r = run(file, '--method', 'AI Value', '--manual', 'Manual Value', '--low', 'Low', '--high', 'High');
check('range: share of manual values inside the method\'s low-high range', /manual value inside the range:\s+55\.6% \(5 of 9\)/.test(r.out), r.out);

r = run(join(dir, 'set.json'), '--method', 'ai', '--manual', 'manual', '--by', 'kind');
check('a JSON list gives the same totals', r.code === 0 && /median absolute error:\s+6\.0%/.test(r.out) && /within 10%:\s+66\.7%/.test(r.out), r.out);

r = run(file, '--method', 'AI Value', '--manual', 'Manual Value', '--min-within10', '80');
check('--min-within10 fails the run when the share is below it', r.code === 1 && /FAIL: within 10% is 66\.7%, the bar is 80%/.test(r.out), r.out);
r = run(file, '--method', 'AI Value', '--manual', 'Manual Value', '--min-within10', '60', '--max-median', '6');
check('the bars pass when met (edges count as met)', r.code === 0 && /PASS/.test(r.out), r.out);
r = run(file, '--method', 'AI Value', '--manual', 'Manual Value', '--max-median', '5');
check('--max-median fails the run when the median error is above it', r.code === 1 && /FAIL: median absolute error is 6\.0%, the bar is 5%/.test(r.out), r.out);

/* A value that sits exactly on a bar: three properties each 7% high, and 57 of 100 within 10%. Dividing before
   multiplying gives 7.000000000000001 and 56.99999999999999, which would fail bars of 7 and 57. */
writeFileSync(join(dir, 'edge.json'), JSON.stringify([...Array(57).fill({ manual: 100000, ai: 107000 }), ...Array(43).fill({ manual: 100000, ai: 150000 })]));
r = run(join(dir, 'edge.json'), '--method', 'ai', '--manual', 'manual', '--min-within10', '57');
check('a share exactly on the bar meets it (57 of 100 against a bar of 57)', r.code === 0 && /within 10%:\s+57\.0%/.test(r.out) && /PASS/.test(r.out), r.out);
writeFileSync(join(dir, 'edge2.json'), JSON.stringify(Array(3).fill({ manual: 100000, ai: 107000 })));
r = run(join(dir, 'edge2.json'), '--method', 'ai', '--manual', 'manual', '--max-median', '7');
check('a median exactly on the bar meets it (7% against a bar of 7)', r.code === 0 && /median absolute error:\s+7\.0%/.test(r.out) && /PASS/.test(r.out), r.out);

r = run(file, '--method', 'Nope', '--manual', 'Manual Value');
check('a column that does not exist stops with the list of columns', r.code === 2 && /no column "Nope"/.test(r.out) && /AI Value/.test(r.out), r.out);
r = run(join(dir, 'missing.csv'), '--method', 'a', '--manual', 'b');
check('a missing file stops with exit 2', r.code === 2, r.out);

console.log(`\n${pass} of ${pass + fail} checks pass`);
process.exit(fail ? 1 : 0);
