// =============================================================================
// scripts/smoke-pages.mjs
//
// Browser smoke test for this no-build static site. Opens every page (root,
// tools/, client/) in headless Chrome, served from disk under a made-up
// address, and fails when a page:
//
//   1. throws an uncaught error (or leaves a promise rejection unhandled)
//      while it loads — the class of bug that leaves a tool blank;
//   2. asks for a local file that does not exist (a ref built in JS, which
//      check-static.mjs cannot see);
//   3. navigates away from itself (a sign-in or access gate that bounced);
//   4. (index.html only) has a dock that does not work when clicked: each
//      section tile must open a window with tool cards, each tool tile must
//      ask for a page that exists, and the two visibility helpers the whole
//      desktop depends on must not throw. Rendering alone proves nothing —
//      a dock that drew correctly but did nothing on click shipped once.
//
// NOTHING REACHES THE LIVE DATABASE. shared/supabase-client.js is replaced
// by a stand-in `window.sb` that answers every read with no rows (plus one
// made-up signed-in profile) and counts writes without sending them. The
// Supabase host is refused and cannot be resolved by this browser, so a
// direct request or a live socket fails too. Third-party libraries
// (scripts, styles, fonts) load from their CDNs as usual; every other
// outside request (data, images) is refused, the way a dead network would.
// A page that fails is opened a second time before it is reported, so one
// slow CDN answer does not fail the run.
//
//   node scripts/smoke-pages.mjs                     every page
//   node scripts/smoke-pages.mjs tools/a.html …      only the named pages
//   node scripts/smoke-pages.mjs --list-known        print the known list
//   node scripts/smoke-pages.mjs --stats             also print how much each page drew and read
//
// Failures already understood live in scripts/smoke-pages.known.json
// ({ "<page>": [{ "match": "<text in the failure>", "why": "<reason>" }] }).
// A known failure prints as KNOWN and does not fail the run; a known entry
// that no longer happens prints as FIXED so the list can be trimmed.
//
// Needs puppeteer (already a dependency). Exits non-zero on any new failure.
// =============================================================================

import puppeteer from 'puppeteer';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ORIGIN = 'http://hub.test';
const SETTLE_MS = 1500;      // time a page gets after `load` to finish its start-up work
const PARALLEL = 4;
const argv = process.argv.slice(2);
const named = argv.filter(a => !a.startsWith('--')).map(p => p.replace(/\\/g, '/').replace(/^\.\//, ''));

/* ── which pages ───────────────────────────────────────────────── */
const htmlIn = dir => {
  try { return readdirSync(join(ROOT, dir)).filter(n => n.endsWith('.html')).map(n => (dir === '.' ? n : dir + '/' + n)); }
  catch { return []; }
};
const ALL = [...htmlIn('.'), ...htmlIn('tools'), ...htmlIn('client')];
const pages = named.length ? named : ALL;
for (const p of pages) {
  if (!existsSync(join(ROOT, p))) { console.error(`✗ no such page: ${p}`); process.exit(2); }
}

let known = {};
try { known = JSON.parse(readFileSync(join(ROOT, 'scripts', 'smoke-pages.known.json'), 'utf8')); } catch { /* no list = nothing known */ }
if (argv.includes('--list-known')) {
  for (const [p, list] of Object.entries(known)) for (const k of list) console.log(`${p}: "${k.match}" — ${k.why}`);
  process.exit(0);
}

/* ── the stand-in for shared/supabase-client.js (runs in the page) ─ */
const SEED = {
  profile: { id: '00000000-0000-4000-8000-000000000001', email: 'smoke@hub.test', full_name: 'Smoke Test', tier: 'dev', status: 'active', team: '' },
};
function standIn(seed) {
  const session = { access_token: 'smoke', token_type: 'bearer', expires_at: 4102444800, user: { id: seed.profile.id, email: seed.profile.email } };
  const tables = { profiles: [seed.profile] };
  const seen = (window.__smoke = { reads: 0, writes: [] });
  const ok = data => Promise.resolve({ data, error: null, count: Array.isArray(data) ? data.length : null, status: 200 });
  const query = (name, rows) => {
    let mode = 'many', write = null;
    const settle = () => {
      if (write) { seen.writes.push(name + '.' + write); return ok(mode === 'many' ? [] : null); }
      seen.reads++;
      if (rows === null) return ok(null);   // a database function with nothing to return
      if (mode === 'single') return rows.length ? ok(rows[0]) : Promise.resolve({ data: null, error: { code: 'PGRST116', message: 'stand-in: no rows' }, count: null, status: 406 });
      if (mode === 'maybeSingle') return ok(rows.length ? rows[0] : null);
      return ok(rows.slice());
    };
    const q = new Proxy(function () {}, {
      get(_t, prop) {
        if (prop === 'then') return (res, rej) => settle().then(res, rej);
        if (prop === 'catch') return rej => settle().catch(rej);
        if (prop === 'finally') return fn => settle().finally(fn);
        if (typeof prop !== 'string') return undefined;
        return () => {
          if (prop === 'single' || prop === 'maybeSingle') mode = prop;
          if (prop === 'insert' || prop === 'update' || prop === 'upsert' || prop === 'delete') write = prop;
          return q;
        };
      },
    });
    return q;
  };
  const anyAsync = base => new Proxy(base, { get: (t, p) => (p in t ? t[p] : () => Promise.resolve({ data: {}, error: null })) });
  const channel = () => {
    const c = { on: () => c, subscribe: () => c, unsubscribe: () => Promise.resolve('ok'), send: () => Promise.resolve('ok'), track: () => Promise.resolve('ok'), untrack: () => Promise.resolve('ok'), presenceState: () => ({}) };
    return c;
  };
  window.sb = {
    from: t => query(t, tables[t] || []),
    rpc: n => query('rpc:' + n, null),
    auth: anyAsync({
      getSession: () => Promise.resolve({ data: { session }, error: null }),
      getUser: () => Promise.resolve({ data: { user: session.user }, error: null }),
      onAuthStateChange(cb) { setTimeout(() => cb('INITIAL_SESSION', session), 0); return { data: { subscription: { unsubscribe() {} } } }; },
      signOut: () => Promise.resolve({ error: null }),
    }),
    storage: { from: () => anyAsync({
      createSignedUrl: () => Promise.resolve({ data: { signedUrl: '' }, error: null }),
      createSignedUrls: paths => Promise.resolve({ data: (paths || []).map(path => ({ path, signedUrl: '' })), error: null }),
      list: () => Promise.resolve({ data: [], error: null }),
      download: () => Promise.resolve({ data: null, error: { message: 'stand-in: no file' } }),
      getPublicUrl: () => ({ data: { publicUrl: '' } }),
    }) },
    functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
    channel,
    removeChannel: () => Promise.resolve('ok'),
    removeAllChannels: () => Promise.resolve([]),
    getChannels: () => [],
  };
  window.sbCurrentProfile = () => Promise.resolve(seed.profile);
}
const STAND_IN = `(${standIn.toString()})(${JSON.stringify(SEED)});`;

/* what the sign-in gate looks for before any script runs */
function signedInStorage(seed) {
  try {
    if (location.origin !== 'http://hub.test') return;
    localStorage.setItem('pp-sb-auth', JSON.stringify({ access_token: 'smoke' }));
    sessionStorage.setItem('pp_auth', '1');
    sessionStorage.setItem('pp_auth_level', seed.profile.tier);
    sessionStorage.setItem('pp_view_as', seed.profile.tier);
    sessionStorage.setItem('pp_user_email', seed.profile.email);
    sessionStorage.setItem('pp_user_name', seed.profile.full_name);
  } catch (e) { /* storage not ready on this document */ }
}

/* ── serving ───────────────────────────────────────────────────── */
const TYPES = {
  '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.ttf': 'font/ttf', '.pdf': 'application/pdf', '.txt': 'text/plain', '.csv': 'text/csv',
};
const LIBRARY_TYPES = new Set(['script', 'stylesheet', 'font']);
const isSupabase = host => /\.supabase\.(co|in)$/i.test(host);

/* ── page-specific clicks, run after the page has settled ──────── */
const INTERACT = {
  'index.html': async (page, problems) => {
    const r = await page.evaluate(() => {
      const out = { helpers: '', sections: [], tools: [] };
      try { window.ppToolAllowed('clock'); window.ppSectionAllowed('arena'); } catch (e) { out.helpers = String((e && e.message) || e); }
      document.querySelectorAll('.hub-tour').forEach(e => e.remove());   // the first-run tour sits over the dock
      let went = null;
      window.navigateToTool = url => { went = url; };                    // record where a tool tile goes instead of leaving
      for (const ic of document.querySelectorAll('.dock .dicon.dtile')) {
        if (ic.dataset.tool) { went = null; ic.click(); out.tools.push({ id: ic.dataset.tool, url: went }); continue; }
        const before = document.querySelectorAll('section.win').length;
        ic.click();
        const wins = document.querySelectorAll('section.win');
        out.sections.push({ id: ic.dataset.sec, opened: wins.length > before, cards: wins.length ? wins[wins.length - 1].querySelectorAll('.app').length : 0 });
      }
      return out;
    });
    if (r.helpers) problems.push('dock: a visibility helper threw: ' + r.helpers.slice(0, 200));
    if (r.sections.length + r.tools.length === 0) problems.push('dock: no tiles found');
    for (const s of r.sections) {
      if (!s.opened) problems.push(`dock: clicking the "${s.id}" tile opened no window`);
      else if (!s.cards) problems.push(`dock: the "${s.id}" window opened with no tool cards`);
    }
    for (const t of r.tools) {
      if (!t.url) problems.push(`dock: clicking the "${t.id}" tile went nowhere`);
      else if (!existsSync(join(ROOT, t.url.split(/[?#]/)[0]))) problems.push(`dock: the "${t.id}" tile opens ${t.url}, which does not exist`);
    }
  },
};

async function smoke(browser, rel) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const problems = [];
  const notes = [];
  await page.setViewport({ width: 1440, height: 900 });
  await page.evaluateOnNewDocument(signedInStorage, SEED);
  page.on('pageerror', e => problems.push('uncaught: ' + String((e && e.message) || e).split('\n')[0].slice(0, 300)));
  page.on('dialog', d => { notes.push('dialog on load: ' + d.message().replace(/\s+/g, ' ').slice(0, 80)); d.dismiss().catch(() => {}); });
  await page.setRequestInterception(true);
  page.on('request', req => {
    let u;
    try { u = new URL(req.url()); } catch { return req.abort().catch(() => {}); }
    if (u.protocol === 'data:' || u.protocol === 'blob:' || u.protocol === 'about:') return req.continue().catch(() => {});
    if (u.origin !== ORIGIN) {
      if (!isSupabase(u.hostname) && LIBRARY_TYPES.has(req.resourceType())) return req.continue().catch(() => {});
      return req.abort().catch(() => {});
    }
    const path = decodeURIComponent(u.pathname);
    if (path === '/shared/supabase-client.js') return req.respond({ status: 200, contentType: 'application/javascript', body: STAND_IN }).catch(() => {});
    let file = join(ROOT, path);
    try { if (statSync(file).isDirectory()) file = join(file, 'index.html'); } catch { /* handled below */ }
    try {
      const body = readFileSync(file);
      return req.respond({ status: 200, contentType: TYPES[extname(file).toLowerCase()] || 'application/octet-stream', body }).catch(() => {});
    } catch {
      if (path !== '/favicon.ico') problems.push('missing local file: ' + path);
      return req.respond({ status: 404, contentType: 'text/plain', body: '' }).catch(() => {});
    }
  });
  try {
    await page.goto(`${ORIGIN}/${rel}`, { waitUntil: 'load', timeout: 45000 });
    await new Promise(r => setTimeout(r, SETTLE_MS));
    const at = decodeURIComponent(new URL(page.url()).pathname).replace(/^\//, '');
    if (at !== rel) problems.push(`left the page: ended at /${at}`);
    const state = await page.evaluate(() => ({
      text: (document.body ? document.body.innerText : '').trim().length,
      nodes: document.body ? document.body.querySelectorAll('*').length : 0,
      reads: (window.__smoke && window.__smoke.reads) || 0,
      writes: (window.__smoke && window.__smoke.writes) || [],
    })).catch(() => null);
    if (state && state.nodes === 0) problems.push('the page body is empty');
    if (state && argv.includes('--stats')) notes.push(`${state.nodes} elements, ${state.text} characters of text, ${state.reads} reads`);
    if (state && state.writes.length) notes.push('writes on load (not sent): ' + [...new Set(state.writes)].join(', '));
    if (INTERACT[rel]) await INTERACT[rel](page, problems);
  } catch (e) {
    problems.push('did not load: ' + String(e.message || e).split('\n')[0].slice(0, 200));
  }
  await context.close().catch(() => {});
  return { rel, problems: [...new Set(problems)], notes: [...new Set(notes)] };
}

/* ── run ───────────────────────────────────────────────────────── */
const browser = await puppeteer.launch({
  headless: true,
  args: [
    '--host-resolver-rules=MAP *.supabase.co 0.0.0.0, MAP *.supabase.in 0.0.0.0',   // sockets are not seen by request interception
    ...(process.env.CI ? ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'] : []),
  ],
});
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
for (const r of results) {
  const list = known[r.rel] || [];
  const fresh = r.problems.filter(p => !list.some(k => p.includes(k.match)));
  const old = r.problems.filter(p => list.some(k => p.includes(k.match)));
  const gone = list.filter(k => !r.problems.some(p => p.includes(k.match)));
  if (fresh.length) {
    failed++;
    console.log(`FAIL   ${r.rel}`);
    for (const p of fresh) console.log(`         ${p}`);
  } else if (old.length) {
    knownHit++;
    console.log(`KNOWN  ${r.rel}  (${old.length} known)`);
  } else {
    console.log(`PASS   ${r.rel}`);
  }
  for (const k of gone) console.log(`         FIXED: "${k.match}" no longer happens; remove it from smoke-pages.known.json`);
  for (const n of r.notes) console.log(`         note: ${n}`);
}
console.log(`\n${results.length - failed} of ${results.length} pages pass` + (knownHit ? ` (${knownHit} with known failures)` : '') + '.');
if (failed) { console.error(`✗ ${failed} page(s) failed.`); process.exit(1); }
console.log('✓ Smoke test passed.');
