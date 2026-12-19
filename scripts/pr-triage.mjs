#!/usr/bin/env node
// ════════════════════════════════════════════════════════════════════
// Pull request first pass: sorts a PR's changed files by how carefully
// they need reading, and lists what looks incomplete.
//
//   node scripts/pr-triage.mjs files.json      (or the JSON on stdin)
//
// files.json is the list GitHub returns for a pull request's files:
//   [{ "filename": "...", "status": "added|modified|removed|renamed",
//      "additions": 0, "deletions": 0 }, ...]
//
// It reads file NAMES and line counts only, never file contents, and it
// approves nothing: a person still reviews, and merges on the owner's word.
// Prints Markdown. Exit 0 unless the input cannot be read (2).
// Run by .github/workflows/pr-triage.yml. No dependencies.
// ════════════════════════════════════════════════════════════════════
import { readFileSync } from 'node:fs';

let files;
try {
  files = JSON.parse(readFileSync(process.argv[2] || 0, 'utf8'));
  if (!Array.isArray(files)) throw new Error('not a list');
} catch (e) { console.error('pr-triage: cannot read the file list: ' + e.message); process.exit(2); }

const live = files.filter((f) => f.status !== 'removed');
const names = live.map((f) => f.filename);
const has = (re) => names.some((n) => re.test(n));
const pick = (re) => names.filter((n) => re.test(n));

/* ── 1. must not merge as it is ─────────────────────────────────────── */
const DATA = /\.(xlsx|xlsm|xls|csv|tsv|parquet|sqlite|db|bak|dump|pem|pfx|p12|key)$/i;
const blocked = names.filter((n) => DATA.test(n) || /(^|\/)\.env(\.|$)/.test(n) && !/\.env\.example$/.test(n) || /^client[ -]data\//i.test(n));

/* ── 2. read line by line ───────────────────────────────────────────── */
const CAREFUL = [
  ['Sign-in and access', /^shared\/(auth|auth-gate|supabase-client|tool-registry)\.js$/],
  ['Database', /^supabase\/(migrations|functions)\//],
  ['Automation', /^\.github\/|^scripts\/deploy-staging\.sh$/],
  ['Home page', /^index\.html$/],
  ['Site and agent setup', /^(CNAME|\.nojekyll|package(-lock)?\.json|CLAUDE\.md|\.gitignore)$|^\.claude\//],
];
const careful = CAREFUL.map(([label, re]) => [label, pick(re)]).filter(([, list]) => list.length);
const carefulSet = new Set(careful.flatMap(([, list]) => list));
const shared = pick(/^shared\//).filter((n) => !carefulSet.has(n));

/* ── 3. things that look incomplete ─────────────────────────────────── */
const gaps = [];
const pages = pick(/^(index\.html|tools\/[^/]+\.html|client\/[^/]+\.html)$/);
if (has(/^shared\/.+\.(js|css)$/) && !pages.length)
  gaps.push('A shared file changed but no page did, so the `?v=` stamps have not moved. Run `node scripts/stamp-shared-assets.mjs` and add the pages it rewrites, or returning visitors keep the old file.');
const newMigrations = live.filter((f) => f.status === 'added' && /^supabase\/migrations\/.+\.sql$/.test(f.filename)).map((f) => f.filename);
if (newMigrations.length && !names.includes('supabase/APPLIED_MIGRATIONS.md'))
  gaps.push(`New migration (${newMigrations.join(', ')}) with no row in \`supabase/APPLIED_MIGRATIONS.md\`. Add one with status \`pending\`; the check fails without it.`);
const newTools = live.filter((f) => f.status === 'added' && /^tools\/[^/]+\.html$/.test(f.filename)).map((f) => f.filename);
if (newTools.length && !names.includes('shared/tool-registry.js'))
  gaps.push(`New page (${newTools.join(', ')}) with no change to \`shared/tool-registry.js\`: without a registry key the page is not governed by groups.`);
if (newTools.length && !has(/^docs\/pp-os-migration\/.+\.md$/))
  gaps.push(`New page (${newTools.join(', ')}) with no feature note under \`docs/pp-os-migration/\` (template: \`_TEMPLATE.md\`).`);
if (has(/^scripts\/.+\.(mjs|js|py)$/))
  gaps.push('A script changed. Scripts here talk to the live database: check what it writes and that nothing runs it on a schedule before that is intended.');

/* ── report ─────────────────────────────────────────────────────────── */
const add = files.reduce((n, f) => n + (f.additions || 0), 0);
const del = files.reduce((n, f) => n + (f.deletions || 0), 0);
const li = (list) => list.map((n) => `- \`${n}\``).join('\n');
const out = ['<!-- pr-triage -->', '## First pass (automatic)', '',
  `${files.length} file(s), +${add} / -${del} lines. This reads file names only and approves nothing.`, ''];
if (blocked.length) out.push('### Do not merge as it is', '', 'This repo is public. These look like data or key files:', '', li(blocked), '');
if (careful.length) {
  out.push('### Read these line by line', '');
  for (const [label, list] of careful) out.push(`**${label}**`, '', li(list), '');
}
if (newMigrations.length || has(/^supabase\/migrations\//))
  out.push('> A migration is applied by hand, only on the owner\'s word, and its row in `supabase/APPLIED_MIGRATIONS.md` is set to `applied` afterwards. Decide the order: before the merge if the new code needs it, after if it would break the live pages.', '');
if (shared.length) out.push('### Shared files (every page that loads them changes)', '', li(shared), '');
if (gaps.length) out.push('### Looks incomplete', '', gaps.map((g) => `- ${g}`).join('\n'), '');
if (!blocked.length && !careful.length && !shared.length && !gaps.length) out.push('Nothing in the sensitive areas (sign-in, database, automation, shared files, home page).', '');
const big = [...files].sort((a, b) => (b.additions + b.deletions) - (a.additions + a.deletions)).slice(0, 5).filter((f) => f.additions + f.deletions > 0);
if (big.length) out.push('### Largest changes', '', big.map((f) => `- \`${f.filename}\` (+${f.additions} / -${f.deletions}${f.status === 'modified' ? '' : ', ' + f.status})`).join('\n'), '');
out.push('The `Static checks` and `Page smoke test` jobs say whether the pages still parse and load. They do not say the change is right.');
console.log(out.join('\n'));
