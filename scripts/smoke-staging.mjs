// =============================================================================
// scripts/smoke-staging.mjs
//
// Signed-in check of a DEPLOYED copy of the site (staging by default), with
// real data. The step between "commit" (staging deploy) and "push": it finds
// what the stand-in smoke test (smoke-pages.mjs) cannot — a page that breaks
// only with real rows, a query the database refuses, a file missing from the
// deploy.
//
// Signs in as the hub test account, opens every page in headless Chrome, and
// fails when a page:
//   1. throws an uncaught error while it loads;
//   2. gets an error answer to a database READ (a broken query or grant);
//   3. asks the site for a file that is not there.
// A dev-only page refuses the test account (it covers itself, then goes to the
// home page). That is reported as SKIP and named in the summary, so the coverage
// is honest. Any other page that refuses the test account is a failure.
//
// READ-ONLY BY CONSTRUCTION. The site talks to the live database (staging has
// no database of its own), so the browser is fenced: every request to the
// database host that is not a read is refused before it is sent — table
// writes, file uploads, and every database function except the few the
// database itself declares read-only. Refused writes are counted per page.
// (Live sockets cannot be fenced this way; the Arena pages may show the test
// account as present for a few seconds.)
//
//   node scripts/smoke-staging.mjs                      staging, every page
//   node scripts/smoke-staging.mjs tools/a.html …       only the named pages
//   node scripts/smoke-staging.mjs --base <url>         another deploy (e.g. production)
//
// Needs, from the environment or the repo's .env (never printed):
//   SUPABASE_URL, SUPABASE_ANON_KEY, and HUB_TEST_EMAIL + HUB_TEST_PASSWORD
//   (or PDF_RENDERER_EMAIL + PDF_RENDERER_PASSWORD).
// Known failures: scripts/smoke-staging.known.json, same shape as
// smoke-pages.known.json. Exit 0 = pass, 1 = a page failed, 2 = could not run.
// =============================================================================

import puppeteer from 'puppeteer';
import { createClient } from '@supabase/supabase-js';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
try { process.loadEnvFile(join(ROOT, '.env')); } catch { /* no .env: the environment must carry the values */ }
const SETTLE_MS = 3000;
/* pages whose own gate lets only the dev tier in. The test account is company tier, so these refuse it by design and are
   reported as SKIP. Any other page that refuses it is a failure: the check cannot vouch for a page it could not open. */
const DEV_ONLY = new Set(['tools/data-architecture.html', 'tools/usage-analytics.html']);
const PARALLEL = 4;
const argv = process.argv.slice(2);
const bi = argv.indexOf('--base');
const BASE = ((bi >= 0 && argv[bi + 1]) || 'https://vgrateja.github.io/pp-hub-preview/').replace(/\/?$/, '/');
const named = argv.filter((a, i) => !a.startsWith('--') && (bi < 0 || i !== bi + 1)).map(p => p.replace(/\\/g, '/').replace(/^\.\//, ''));
const stop = m => { console.error('✗ ' + m); process.exit(2); };

const DB = process.env.SUPABASE_URL;
const ANON = process.env.SUPABASE_ANON_KEY;
const EMAIL = process.env.HUB_TEST_EMAIL || process.env.PDF_RENDERER_EMAIL;
const PASSWORD = process.env.HUB_TEST_PASSWORD || process.env.PDF_RENDERER_PASSWORD;
if (!DB || !ANON || !EMAIL || !PASSWORD) stop('missing settings: SUPABASE_URL, SUPABASE_ANON_KEY and a test account (HUB_TEST_EMAIL + HUB_TEST_PASSWORD)');
const DB_HOST = new URL(DB).hostname;

/* database functions the database itself declares read-only (STABLE) and the pages call */
const READ_FUNCTIONS = new Set(['current_tier', 'get_scrabble_rack_counts', 'pp_usage_dashboard', 'pp_usage_live']);
const isRead = (method, path) =>
  method === 'GET' || method === 'HEAD' || method === 'OPTIONS' ||
  (method === 'POST' && (/^\/auth\/v1\/token$/.test(path) || /^\/storage\/v1\/object\/(?:sign|list)\//.test(path) ||
    (/^\/rest\/v1\/rpc\/([a-z0-9_]+)$/.test(path) && READ_FUNCTIONS.has(path.split('/').pop()))));

/* ── which pages ───────────────────────────────────────────────── */
const htmlIn = dir => {
  try { return readdirSync(join(ROOT, dir)).filter(n => n.endsWith('.html')).map(n => (dir === '.' ? n : dir + '/' + n)); }
  catch { return []; }
};
const pages = named.length ? named : [...htmlIn('.'), ...htmlIn('tools'), ...htmlIn('client')];
let known = {};
try { known = JSON.parse(readFileSync(join(ROOT, 'scripts', 'smoke-staging.known.json'), 'utf8')); } catch { /* nothing known */ }

/* ── sign in (in Node), hand the session to each page ──────────── */
const sb = createClient(DB, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
const { data: signed, error: signError } = await sb.auth.signInWithPassword({ email: EMAIL, password: PASSWORD });
if (signError || !signed || !signed.session) stop('the test account could not sign in: ' + ((signError && signError.message) || 'no session'));
const session = signed.session;
const SESSION = JSON.stringify({
  access_token: session.access_token, refresh_token: session.refresh_token, expires_at: session.expires_at,
  expires_in: session.expires_in, token_type: session.token_type, user: session.user, currentSession: session,
});

async function smoke(browser, rel) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const problems = [], notes = [], refused = [];
  await page.setViewport({ width: 1440, height: 900 });
  await page.evaluateOnNewDocument(s => { try { localStorage.setItem('pp-sb-auth', s); } catch (e) { /* not this document */ } }, SESSION);
  page.on('pageerror', e => problems.push('uncaught: ' + String((e && e.message) || e).split('\n')[0].slice(0, 300)));
  page.on('dialog', d => { notes.push('dialog on load: ' + d.message().replace(/\s+/g, ' ').slice(0, 80)); d.dismiss().catch(() => {}); });
  await page.setRequestInterception(true);
  page.on('request', req => {
    let u;
    try { u = new URL(req.url()); } catch { return req.continue().catch(() => {}); }
    if (u.hostname === DB_HOST && !isRead(req.method(), u.pathname)) {
      refused.push(u.pathname.replace(/^\/(?:rest\/v1\/(?:rpc\/)?|storage\/v1\/object\/)/, ''));
      return req.abort().catch(() => {});
    }
    return req.continue().catch(() => {});
  });
  page.on('response', res => {
    let u;
    try { u = new URL(res.url()); } catch { return; }
    const status = res.status();
    if (status < 400) return;
    /* only the path is ever printed: a query string can carry a filter value */
    if (u.hostname === DB_HOST && res.request().method() === 'GET') {
      if (status === 406) return;                       // .single() with no row: the page asked for one and handles none
      problems.push(`database read refused (${status}): ${u.pathname}`);
    } else if (res.url().startsWith(BASE) && status === 404 && !/favicon\.ico$/.test(u.pathname)) {
      problems.push('missing from the deploy: ' + u.pathname);
    }
  });
  let skipped = false;
  try {
    await page.goto(BASE + rel, { waitUntil: 'load', timeout: 60000 });
    await new Promise(r => setTimeout(r, SETTLE_MS));
    /* A dev-only page covers itself (body class "<xx>-denied") and goes home 2.6 s after its gate decides, which can
       be before or after this look. Read the cover as well as the address, so the answer does not depend on timing. */
    const cover = () => page.evaluate(() => /(^|\s)[a-z]+-denied(\s|$)/.test(document.body.className));
    let covered = false;
    try { covered = await cover(); }
    catch { await new Promise(r => setTimeout(r, 1500)); covered = await cover().catch(() => false); }   // caught mid-bounce: look again once it has landed
    const at = page.url().split(/[?#]/)[0];
    if (at !== BASE + rel) {
      if (at === BASE || at === BASE + 'index.html') skipped = true;
      else problems.push('left the page: ended at ' + at.replace(BASE, '/'));
    } else if (covered) skipped = true;
  } catch (e) {
    problems.push('did not load: ' + String(e.message || e).split('\n')[0].slice(0, 200));
  }
  if (refused.length) notes.push(`writes refused (not sent): ${[...new Set(refused)].join(', ')}`);
  await context.close().catch(() => {});
  return { rel, skipped, problems: [...new Set(problems)], notes: [...new Set(notes)] };
}

/* ── run ───────────────────────────────────────────────────────── */
console.log(`Signed in as the test account; opening ${pages.length} page(s) at ${BASE}`);
const browser = await puppeteer.launch({ headless: true, args: process.env.CI ? ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'] : [] });
const results = [];
const queue = [...pages];
await Promise.all(Array.from({ length: Math.min(PARALLEL, queue.length) }, async () => {
  for (let rel = queue.shift(); rel; rel = queue.shift()) {
    let r = await smoke(browser, rel);
    if (r.problems.length) r = await smoke(browser, rel);
    results.push(r);
  }
}));
await browser.close();

/* ── report ────────────────────────────────────────────────────── */
results.sort((a, b) => a.rel.localeCompare(b.rel));
let failed = 0, knownHit = 0;
const skips = [];
for (const r of results) {
  const list = known[r.rel] || [];
  const fresh = r.problems.filter(p => !list.some(k => p.includes(k.match)));
  const old = r.problems.filter(p => list.some(k => p.includes(k.match)));
  if (fresh.length) { failed++; console.log(`FAIL   ${r.rel}`); for (const p of fresh) console.log(`         ${p}`); }
  else if (r.skipped && !DEV_ONLY.has(r.rel)) { failed++; console.log(`FAIL   ${r.rel}`); console.log('         the test account was sent away from a page it should be able to open'); }
  else if (r.skipped) { skips.push(r.rel); console.log(`SKIP   ${r.rel}  (dev tier only: the test account is not allowed to open it)`); }
  else if (old.length) { knownHit++; console.log(`KNOWN  ${r.rel}  (${old.length} known)`); }
  else console.log(`PASS   ${r.rel}`);
  for (const k of list.filter(k => !r.problems.some(p => p.includes(k.match)))) console.log(`         FIXED: "${k.match}" no longer happens; remove it from smoke-staging.known.json`);
  for (const n of r.notes) console.log(`         note: ${n}`);
}
console.log(`\n${results.length - failed - skips.length} of ${results.length} pages pass` + (skips.length ? `, ${skips.length} skipped (${skips.join(', ')})` : '') + (knownHit ? ` (${knownHit} with known failures)` : '') + '.');
if (failed) { console.error(`✗ ${failed} page(s) failed.`); process.exit(1); }
console.log('✓ Staging check passed.');
