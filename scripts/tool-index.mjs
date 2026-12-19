#!/usr/bin/env node
// ════════════════════════════════════════════════════════════════════
// Tool index: what each page is, and what it touches.
//
//   node scripts/tool-index.mjs                all pages, one table
//   node scripts/tool-index.mjs ir-samples     one page in detail
//   node scripts/tool-index.mjs --table rdp_raw_series   who uses a table
//
// Printed from the code each time, so it cannot go out of date; nothing is
// written. It is a TEXT SCAN of each page and the shared files that page
// loads: `.from('x')` followed by select / insert / update / upsert /
// delete, `.rpc('x')`, `storage.from('x')` and `functions.invoke('x')`.
// A table named through a variable shows as (variable). Treat it as a map,
// not as proof: read the page before relying on it.
//
// No dependencies; Node built-ins only.
// ════════════════════════════════════════════════════════════════════
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const args = process.argv.slice(2);

/* ── the registry: key, section, label and flags per page file ─────── */
const registry = new Map();   // file -> [{ key, sec, label, flags }]
for (const m of read('shared/tool-registry.js').matchAll(/^\s*'([a-z0-9-]+)':\s*\{([^}]*)\}/gm)) {
  const body = m[2];
  const files = [...body.matchAll(/'([a-z0-9-]+\.html)'/g)].map((x) => x[1]);
  const entry = {
    key: m[1],
    sec: (body.match(/sec:\s*'([a-z]+)'/) || [])[1] || '',
    label: (body.match(/label:\s*'([^']*)'/) || [])[1] || '',
    flags: ['linkOpen', 'embedOpen'].filter((f) => new RegExp(f + ':\\s*true').test(body)),
  };
  for (const f of files) registry.set(f, [...(registry.get(f) || []), entry]);
}

/* ── feature notes: which note names which page ─────────────────────── */
const NOTES = 'docs/pp-os-migration';
const notes = existsSync(join(ROOT, NOTES)) ? readdirSync(join(ROOT, NOTES)).filter((n) => n.endsWith('.md') && !n.startsWith('_')) : [];
const noteText = new Map(notes.map((n) => [n, read(`${NOTES}/${n}`)]));
const notesFor = (file) => notes.filter((n) => noteText.get(n).includes(file));

/* ── scan one piece of source ───────────────────────────────────────── */
function scan(src) {
  const out = { reads: new Set(), writes: new Set(), rpcs: new Set(), buckets: new Set(), functions: new Set() };
  const code = src.replace(/<!--[\s\S]*?-->/g, '');
  for (const m of code.matchAll(/(storage\s*)?\.from\(\s*(?:(['"`])([A-Za-z0-9_.-]+)\2|([A-Za-z_$][\w$.]*))\s*\)/g)) {
    if (m[1]) { out.buckets.add(m[3] || '(variable)'); continue; }
    if (!m[3] && /^(Array|Object|Uint8Array|Buffer|Set|Map)$/.test((code.slice(Math.max(0, m.index - 12), m.index).match(/([A-Za-z0-9_]+)$/) || [])[1] || '')) continue;
    const name = m[3] || '(variable)';
    const chain = code.slice(m.index + m[0].length, m.index + m[0].length + 400).split(/\.from\(|;\s*\n/)[0];
    const kind = chain.match(/\.\s*(insert|update|upsert|delete|select)\s*\(/);
    if (kind && kind[1] !== 'select') out.writes.add(name); else out.reads.add(name);
  }
  for (const m of code.matchAll(/\.rpc\(\s*(['"`])([a-z0-9_]+)\1/g)) out.rpcs.add(m[2]);
  for (const m of code.matchAll(/functions\s*\.invoke\(\s*(['"`])([a-z0-9_-]+)\1/g)) out.functions.add(m[2]);
  return out;
}
const merge = (a, b) => { for (const k of Object.keys(a)) for (const v of b[k]) a[k].add(v); return a; };

/* ── every page ─────────────────────────────────────────────────────── */
const pages = ['index.html', ...readdirSync(join(ROOT, 'tools')).filter((n) => n.endsWith('.html')).sort().map((n) => 'tools/' + n),
  ...(existsSync(join(ROOT, 'client')) ? readdirSync(join(ROOT, 'client')).filter((n) => n.endsWith('.html')).sort().map((n) => 'client/' + n) : [])];
const sharedScan = new Map();
const rows = pages.map((rel) => {
  const src = read(rel);
  const shared = [...new Set([...src.matchAll(/(?:src|href)="(?:\.\.\/|\.\/)?shared\/([A-Za-z0-9._-]+?\.(?:js|css))(?:\?[^"]*)?"/g)].map((m) => m[1]))].sort();
  const own = scan(src);
  const viaShared = { reads: new Set(), writes: new Set(), rpcs: new Set(), buckets: new Set(), functions: new Set() };
  for (const s of shared.filter((n) => n.endsWith('.js'))) {
    if (!sharedScan.has(s)) sharedScan.set(s, existsSync(join(ROOT, 'shared', s)) ? scan(read('shared/' + s)) : scan(''));
    merge(viaShared, sharedScan.get(s));
  }
  const file = basename(rel);
  return { rel, file, kb: Math.round(statSync(join(ROOT, rel)).size / 1024), reg: registry.get(file) || [], notes: notesFor(rel.startsWith('tools/') ? rel : file), shared, own, viaShared };
});

const list = (set) => [...set].sort().join(', ') || '-';
if (args[0] === '--table') {
  const t = args[1];
  if (!t) { console.error('--table needs a table name'); process.exit(2); }
  for (const r of rows) {
    const how = [r.own.reads.has(t) && 'reads', r.own.writes.has(t) && 'WRITES', r.viaShared.reads.has(t) && 'reads (shared file)', r.viaShared.writes.has(t) && 'WRITES (shared file)'].filter(Boolean);
    if (how.length) console.log(`${r.rel}: ${how.join(', ')}`);
  }
} else if (args.length) {
  const want = args.map((a) => a.replace(/^tools\//, '').replace(/\.html$/, ''));
  const hit = rows.filter((r) => want.includes(r.file.replace(/\.html$/, '')));
  if (!hit.length) { console.error('no such page: ' + args.join(' ')); process.exit(2); }
  for (const r of hit) {
    console.log(`# ${r.rel}  (${r.kb} KB)`);
    console.log(`registry:      ${r.reg.map((e) => `${e.key} [${e.sec}] "${e.label}"${e.flags.length ? ' ' + e.flags.join(' ') : ''}`).join('; ') || 'not registered (visible by its own gate only)'}`);
    console.log(`feature note:  ${r.notes.map((n) => `${NOTES}/${n}`).join(', ') || 'none'}`);
    console.log(`reads:         ${list(r.own.reads)}`);
    console.log(`writes:        ${list(r.own.writes)}`);
    console.log(`functions:     ${list(r.own.rpcs)}`);
    console.log(`storage:       ${list(r.own.buckets)}`);
    console.log(`edge functions:${' ' + list(r.own.functions)}`);
    console.log(`shared files:  ${r.shared.join(', ') || '-'}`);
    console.log(`  through those: reads ${list(r.viaShared.reads)} | writes ${list(r.viaShared.writes)} | functions ${list(r.viaShared.rpcs)}\n`);
  }
} else {
  console.log('| Page | KB | Registry key (section) | Reads | Writes | Functions | Feature note |');
  console.log('|---|---:|---|---|---|---|---|');
  for (const r of rows) {
    console.log(`| ${r.rel} | ${r.kb} | ${r.reg.map((e) => `${e.key} (${e.sec})`).join(', ') || '-'} | ${list(r.own.reads)} | ${list(r.own.writes)} | ${list(r.own.rpcs)} | ${r.notes.join(', ') || '-'} |`);
  }
  console.log(`\n${rows.length} pages. Reads, writes and functions are the page's own code; \`node scripts/tool-index.mjs <page>\` adds what it reaches through shared files.`);
}
