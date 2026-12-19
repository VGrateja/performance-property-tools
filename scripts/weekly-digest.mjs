#!/usr/bin/env node
// ════════════════════════════════════════════════════════════════════
// Weekly hub digest: one email with what needs a look.
//
//   node scripts/weekly-digest.mjs --dry    print it, send nothing
//   node scripts/weekly-digest.mjs          send it through Resend
//
// Sections (last 7 days unless stated):
//   1. Workflow runs that failed            (GitHub, through `gh api`)
//   2. Open pull requests and their age     (GitHub)
//   3. Errors the pages reported            (public.client_errors)
//   4. Data Forge cards in error, and the  (public.forge_data_status)
//      pipeline's own gather/publish stamps
//   5. Migrations still pending             (supabase/APPLIED_MIGRATIONS.md)
//
// It only READS (GET requests and a local file). Error messages are masked
// (emails, long numbers) and cut short before they go into the email. A
// section whose source cannot be reached says so instead of failing the run.
//
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (sections 3 and 4; loaded from
// .env when present), RESEND_API_KEY and DIGEST_TO (to send), GH_TOKEN (on
// the runner; locally `gh` uses its own login). No dependencies.
// Run weekly by .github/workflows/weekly-digest.yml.
// ════════════════════════════════════════════════════════════════════
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DRY = process.argv.includes('--dry');
if (existsSync(join(ROOT, '.env'))) { try { process.loadEnvFile(join(ROOT, '.env')); } catch { /* optional */ } }
const REPO = process.env.GITHUB_REPOSITORY || 'VGrateja/performance-property-tools';
const DAYS = 7;
const since = new Date(Date.now() - DAYS * 864e5);
const day = (d) => new Date(d).toISOString().slice(0, 10);
const ageDays = (d) => Math.floor((Date.now() - new Date(d).getTime()) / 864e5);
const mask = (s) => String(s || '').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '<email>').replace(/\d{5,}/g, '#').replace(/\s+/g, ' ').trim().slice(0, 110);
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

const ghLines = (path, jq) => execFileSync('gh', ['api', '--paginate', path, '--jq', jq], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64e6 })
  .split('\n').filter(Boolean).map((l) => JSON.parse(l));
async function rest(path) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set');
  const r = await fetch(`${url}/rest/v1/${path}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  if (!r.ok) throw new Error(`database answered ${r.status}`);
  return r.json();
}

const sections = [];   // { title, count, lines[], error }
async function section(title, fn) {
  try { const { count, lines } = await fn(); sections.push({ title, count, lines }); }
  catch (e) { sections.push({ title, count: null, lines: [], error: String(e.message || e).split('\n')[0].slice(0, 160) }); }
}

await section('Failed workflow runs', async () => {
  const runs = ghLines(`repos/${REPO}/actions/runs?per_page=100&created=%3E%3D${day(since)}`, '.workflow_runs[] | {name, conclusion, event, html_url, created_at}');
  const bad = runs.filter((r) => ['failure', 'timed_out', 'startup_failure'].includes(r.conclusion));
  const byName = new Map();
  for (const r of bad) byName.set(r.name, [...(byName.get(r.name) || []), r]);
  const lines = [...byName].map(([name, list]) => `${name}: ${list.length} failed (latest ${day(list[0].created_at)}) ${list[0].html_url}`);
  return { count: bad.length, lines: lines.length ? lines : [`None. ${runs.length} runs in the last ${DAYS} days.`] };
});

await section('Open pull requests', async () => {
  const prs = ghLines(`repos/${REPO}/pulls?state=open&per_page=50`, '.[] | {number, title, login: .user.login, created_at, draft}');
  return { count: prs.length, lines: prs.length ? prs.map((p) => `#${p.number} ${mask(p.title)} (${p.login}, open ${ageDays(p.created_at)} days${p.draft ? ', draft' : ''})`) : ['None.'] };
});

await section('Errors the pages reported', async () => {
  const all = await rest(`client_errors?select=tool,message,resolved_at,stack&created_at=gte.${since.toISOString()}&order=created_at.desc&limit=2000`);
  /* a page opened from someone's own machine reports too; those are not the live site */
  const rows = all.filter((r) => !/\/\/(localhost|127\.0\.0\.1)[:/]/.test(r.stack || ''));
  const local = all.length - rows.length;
  const open = rows.filter((r) => !r.resolved_at);
  const byTool = new Map();
  for (const r of open) { const t = byTool.get(r.tool || '(unknown page)') || new Map(); const m = mask(r.message); t.set(m, (t.get(m) || 0) + 1); byTool.set(r.tool || '(unknown page)', t); }
  const lines = [...byTool].map(([tool, msgs]) => [tool, [...msgs].sort((a, b) => b[1] - a[1])])
    .sort((a, b) => b[1].reduce((n, x) => n + x[1], 0) - a[1].reduce((n, x) => n + x[1], 0))
    .slice(0, 12).map(([tool, msgs]) => `${tool}: ${msgs.reduce((n, x) => n + x[1], 0)} (most common: "${msgs[0][0]}" x${msgs[0][1]})`);
  if (!lines.length) lines.push(`None unresolved on the live site. ${rows.length} reported in the last ${DAYS} days.`);
  if (local) lines.push(`${local} more came from a local copy (localhost) and are not counted.`);
  return { count: open.length, lines };
});

/* Only what the status rows state outright: a card in error, and the pipeline's own stamps. How fresh each card is has
   card-by-card rules that live in tools/data-forge.html (derived cards, manual stores, wide cadences); guessing them
   here would raise false alarms, so that stays on the Forge page. */
await section('Data Forge cards in error', async () => {
  const rows = await rest('forge_data_status?select=data_key,label,status,message,last_ok_at');
  const errors = rows.filter((r) => r.status === 'error' || r.status === 'stale');
  const stamp = (key, label) => { const r = rows.find((x) => x.data_key === key); return `${label}: ${r ? `${r.status}, last ok ${r.last_ok_at ? day(r.last_ok_at) : 'never'}` : 'no record'}`; };
  return { count: errors.length, lines: [
    ...errors.map((r) => `${r.label || r.data_key}: ${r.status} (${mask(r.message)})`),
    ...(errors.length ? [] : [`None of ${rows.length} cards is in error.`]),
    [stamp('pipeline_gather', 'Gather'), stamp('pipeline_publish', 'Publish'), stamp('pipeline_watchdog', 'Watchdog')].join(' · '),
  ] };
});

await section('Migrations still pending', async () => {
  const pending = readFileSync(join(ROOT, 'supabase/APPLIED_MIGRATIONS.md'), 'utf8').split(/\r?\n/)
    .map((l) => l.split('|').map((c) => c.trim())).filter((c) => c.length >= 5 && /\.sql$/.test(c[1]) && c[2] === 'pending').map((c) => c[1]);
  return { count: pending.length, lines: pending.length ? pending : ['None.'] };
});

const n = (title) => sections.find((s) => s.title === title)?.count;
const attention = sections.reduce((t, s) => t + (s.title === 'Open pull requests' ? 0 : s.count || 0), 0) + sections.filter((s) => s.error).length;
const subject = attention
  ? `Hub weekly: ${n('Failed workflow runs') ?? '?'} failed runs, ${n('Errors the pages reported') ?? '?'} page errors, ${n('Data Forge cards in error') ?? '?'} Forge cards in error, ${n('Open pull requests') ?? '?'} open PRs`
  : `Hub weekly: all clear (${n('Open pull requests') ?? '?'} open PRs)`;
const text = [subject, `Week to ${day(new Date())}`, '', ...sections.flatMap((s) => [`${s.title}${s.count === null ? '' : ` (${s.count})`}`, ...(s.error ? [`  could not be read: ${s.error}`] : s.lines.map((l) => '  ' + l)), ''])].join('\n');

if (DRY) { console.log(text); process.exit(0); }
if (!process.env.RESEND_API_KEY || !process.env.DIGEST_TO) { console.log(text); console.error('\nRESEND_API_KEY or DIGEST_TO is not set; printed above, not sent.'); process.exit(process.env.CI ? 1 : 0); }
const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#0f172a"><p>Week to ${day(new Date())}</p>` + sections.map((s) =>
  `<h3 style="margin:16px 0 4px;font-size:15px">${esc(s.title)}${s.count === null ? '' : ` (${s.count})`}</h3><ul style="margin:0;padding-left:20px">` +
  (s.error ? [`could not be read: ${s.error}`] : s.lines).map((l) => `<li>${esc(l).replace(/(https:\/\/\S+)/g, '<a href="$1">open</a>')}</li>`).join('') + '</ul>').join('') + '</div>';
const res = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ from: 'Performance Property Alerts <cadence@performanceproperty.com.au>', to: process.env.DIGEST_TO, subject, html }) });
if (!res.ok) { console.error(`Resend answered ${res.status}; the digest was not sent.`); process.exit(1); }
console.log('sent: ' + subject);
