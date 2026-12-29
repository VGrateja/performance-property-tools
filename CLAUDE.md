# CLAUDE.md — Performance Property Analytics Hub

Orientation and working rules for this repo. Read once per session. It is short on purpose: it points at the code and at
scripts that print current facts, instead of repeating them.

## What this is

- A **static, no-build, multi-tool web app** for Performance Property staff (Australian property research). Hand-written
  HTML/CSS/JS, one self-contained page per tool in `tools/`, shared code in `shared/`.
- Served by **GitHub Pages** from `main` of `VGrateja/performance-property-tools` at **tools.performanceproperty.com.au**
  (`CNAME` + `.nojekyll`). All state lives in **Supabase** project `cannojsxduvlewimwoxa`.
- **The repo is public and the database is production.** There is no staging database.
- The hub is the master copy. New work lands here first and is ported to the Performance OS (`pp-os`, a separate private
  repo) on the owner's say, so every build here carries a feature note under `docs/pp-os-migration/`.
- No bundler, transpiler or framework. Node is used only by `scripts/` (data ingests, PDF renderers, checks).

## Hard rules

1. **Never commit or push without the owner's word.** "commit" = commit plus a staging deploy; "push" = production.
   Commit named paths only (the working copy usually holds other uncommitted work). Never `git add -A`, stash,
   `reset --hard`, `clean` or force-push.
2. **Public repo: no data.** No licensed market figures, client names or addresses, book or course text, spreadsheets,
   CSVs, keys or `.env` files, and no staff names in feature notes. Content lives in the database and is fetched at runtime.
3. **The database is live.** Read in a read-only transaction. A write (SQL, a script run with `--write`, a seed, a
   migration) happens only on the owner's explicit word for that write. Scripts in `scripts/` and `scratch/` talk to the
   live database: read one before running it.
4. **Never `supabase db push` or `migration up`.** The remote history table knows only 28 migrations, under timestamp
   versions, so the CLI would replay every file from `001_init.sql` against production. Apply one file at a time:
   `supabase db query --linked -f supabase/migrations/<file>.sql`, then record it (see "Supabase").
5. **Security is Row-Level Security**, never a client-side check. The key in `shared/supabase-client.js` is the public
   anon key. Never put a service-role key in any file a browser loads.
6. **No LLM call from a hub page or Edge Function** (the chat widget and "Draft" button were removed 2026-07-31; do not
   propose adding one back). AI Valuation is a job-queue page; its model runs on a separate runner machine, not here.
7. Org policy: if real personal data, client data, credentials or confidential business documents appear, stop, say what
   was found, and ask for placeholders.

## Checks (run them and read the output before saying anything is done)

| Command | What it proves |
|---|---|
| `npm run check` | Every JS file and every inline `<script>` block parses, every local `src`/`href` exists, every migration file has a row in the applied-migrations record. |
| `npm run smoke` | Every page loads in headless Chrome against a stand-in database with no uncaught error, missing file or blank body, and the home page's dock opens every tile. Nothing reaches the live database. One page: `node scripts/smoke-pages.mjs tools/<page>.html`. |
| `npm run smoke:staging` | Signed in as the test account, every page on the staging site loads and its database reads succeed; writes are refused in the browser. `--base <url>` checks production. |

CI (`.github/workflows/ci.yml`) runs the first two on every push and pull request. There is no unit-test framework: for a
logic change, write a small script under `scratch/` that fails before the change and passes after. To look at a page
yourself it needs a real HTTP server, not `file://`.

## Architecture at a glance

- **Frontend:** vanilla JS with inline `<style>`/`<script>` per page. Third-party libraries (ECharts, D3, html2canvas,
  jsPDF, Leaflet, Lucide, supabase-js) load per page from a CDN, only where needed.
- **Database client:** `shared/supabase-client.js` creates `window.sb` and `sbCurrentProfile()`.
- **Sign-in:** Supabase Auth. `shared/auth.js` mirrors the signed-in profile into `sessionStorage` so pages can gate UI
  synchronously; `shared/auth-gate.js` bounces signed-out or not-allowed visitors. Registration is off.

## Access model: two axes

**Groups decide what you see; roles decide what you can change.** Both sit on `public.profiles`.

- **Tier** (`profiles.tier`): `dev` (the owner: edits everything, view-as, the Groups/Roles panel) · `admin` (editor
  everywhere) · `company`, shown as "Staff" (view and download) · `client`/`guest` (no members; refused at
  sign-in, as is any profile that is not `active`). Global writes need `is_writer()` (dev or admin),
  enforced by RLS, so a UI bug cannot write.
- **Per-tool editors** live in `public.tool_roles`, checked by `has_tool_role(tool, role)`. A tool that needs its own
  editors gets a predicate such as `sold_check_can_write() = is_writer() OR has_tool_role('sold-check', 'editor')` and its RLS uses
  it. Copy that pattern for a new tool.
- **Groups** (`hub_groups`): two levels since 2026-12-29. Dev sees all. An admin sees exactly the ticks on the `admins`
  row, whatever `profiles.team` holds. Any other tier (only the service accounts now) sees the `company_baseline` row,
  which the Groups panel does not list. Applied to cards, dock, search, pins and the deep-link bounce in `auth-gate.js`.
  Groups never change write rights.
- Tool keys live in `shared/tool-registry.js` (its `DEFAULT_BASELINE` fallback must stay in step with the
  `company_baseline` group row). `linkOpen` / `embedOpen` let a page load for any signed-in staff member
  when a deck links to or embeds it; the group tick still governs the card, dock and search.
- A tier is whatever the live row says. Never promote someone because of their title (a senior person can be `company`
  by choice), and the database refuses to demote the last dev. Tier strings are not renamed, on purpose: RLS, the
  sign-up trigger, view-as and CSS classes all use them. The old `leads` tier is retired (it became a group).
- **Visibility code must stay symmetric across tiers.** `applyGroupVisibility()` runs for every tier and writes
  attributes, never body classes. A one-tier-only gate has frozen the hub for hours before.
- When the allowed-state is not resolved yet, everything fails open to the legacy tier gates, so the hub can never lock
  everyone out.

## The tools

`node scripts/tool-index.mjs` prints every page with its registry key, the tables it reads and writes, and its feature
note. Add a page name for detail, or `--table <name>` to see every page that uses a table. Use it instead of a list here.

- `index.html` is the desktop: a dock of tool tiles plus one section window (Vault).
- The largest pages are `presentation.html` (about 1.2 MB, the deck builder), `irr-calculator.html`,
  `online-reports.html` (36 regional reports with an in-browser edit system; per-region state in `reports_state`) and
  `buying-selling-slides.html`. Search for the part you need; do not read one whole.
- `online-reports.html` is the source of truth for report look and feel. When porting between it and the research
  reports (`national-report.html`, `commercial-report.html`), match it exactly: the owner compares pixel for pixel.
- **A new tool needs:** a page in `tools/` that loads the standard shared files in the standard order (copy the head of a
  small recent page such as `tools/vr-projection.html`: os-chrome, os-theme, supabase-client, error-reporter,
  tool-registry, auth, auth-gate, pp-telemetry); a key in `shared/tool-registry.js`; a card in `index.html`; a feature
  note; then the owner ticks it for Admins in the Groups panel, or the Admins cannot see it.

## Shared modules (`shared/`)

- `error-reporter.js` sends uncaught errors to `client_errors`. `pp-telemetry.js` sends usage beats through
  `pp_track_usage` (silent in iframes and with `exportMode=1` or `embed=1`, so the PDF renderer never pollutes usage).
  Every staff page loads both.
- `report-edit.{js,css}` is the report editor used by the research reports; the regional tool keeps its own inline copy.
- `os-chrome.js`, `os-theme.css` and `common.css` are the app bar, theme and brand tokens.
- Calculation engines (`runway-calc.js`, `suburb-scoring-engine.js`, `traffic-lights-engine.js`, `vr-*.js`,
  `forge-*-adapter.js` and others) are loaded by several pages and some scripts: change one and all of them change.
- `academy-math.js` is a copy of the Demand Score engine inside `tools/demand-score.html`: change one, change both.
- **After editing anything in `shared/`, run `node scripts/stamp-shared-assets.mjs`** and commit the shared file together
  with every page whose `?v=` stamp moved. Skip it and returning visitors keep the old file, so online stops matching
  the local copy the owner reviewed.

## Supabase (`supabase/`)

- `migrations/` holds numbered SQL files, applied by hand one at a time. **`APPLIED_MIGRATIONS.md` is the record**: a new
  file goes in with a `pending` row (the check fails without one); once applied on the owner's word and verified, its
  row becomes `applied` with the date.
- An additive migration can be applied before its code. One that changes what live pages read or write is applied back
  to back with the push: the database serves the live site the moment it changes.
- A new public table needs explicit GRANTs as well as RLS policies.
- `functions/`: `notify-clock`, `slides-read`.
- `supabase db advisors --linked --type security` is the authoritative security lint; trust it over reading old
  migration files.

## Data pipelines

- **Data Forge (monthly).** `forge-ingests.yml` gathers from the sources on the 10th, a person fills the manual cards,
  and `forge-publish.yml` (button only) publishes to the tables the tools read. The Forge store is the source of
  truth; tools do not fetch a source themselves. Runbook: `docs/DATA_FORGE_PIPELINE.md`.
- **PDFs.** `render-online-reports.yml` runs after each successful publish and `render-deck-pdfs.yml` daily: Puppeteer
  signs in as the `pdf-renderer` account and uploads to Storage (`docs/ONLINE_REPORTS_RENDERER.md`). Any new report
  chrome must be added to the chrome-strip list in `scripts/render-reports.mjs` or it leaks into the PDFs.
- **Failures.** `alert-on-failure.yml` emails when a scheduled workflow fails; `forge-watchdog.yml` catches a run that
  never started.
- The other scheduled jobs (deck backups, document dates, Google Slides watch, image clean-up) are in
  `.github/workflows/`, each with a header comment.

## Shipping

1. Build, then `npm run check` and `npm run smoke`, plus a driven look at the changed page.
2. On "commit": commit the named paths, run `bash scripts/deploy-staging.sh main`
   (staging is https://vgrateja.github.io/pp-hub-preview/) and `npm run smoke:staging`. The owner looks at staging.
3. On "push": push to `main`, then start the Pages build, because **this repo does not build on push**:
   `gh api -X POST repos/VGrateja/performance-property-tools/pages/builds`. It is live in one to two minutes; confirm the
   live page shows the change.
4. To undo a live change, add a commit that reverses it. Never force-push `main`.
5. Pull requests from other staff: review them, and merge only on the owner's word.

## Working style

- Answer short and direct, in plain English.
- **Challenge before building.** When a request has a materially better alternative, a hidden cost, a security,
  performance or data risk, or conflicts with an earlier decision, say so first in a short paragraph, then follow the
  owner's call. Do not relitigate settled decisions or nag on small reversible choices; one line ("going with X;
  considered Y, rejected because Z") is often enough. `/challenge-decision` runs a deeper stress-test on request.
- **A short note before a big build.** For a new tool, or a change to `shared/`, access or the database, write sections
  1 to 5 of `docs/pp-os-migration/_TEMPLATE.md` first and get a yes. For anything smaller, build it and add a Changelog
  line to the tool's note.
- Change only what the task needs: no tidying, reformatting or unrequested cosmetic fixes to neighbouring code.

## Gotchas

- This repo is on Windows. Git's "LF will be replaced by CRLF" warning is harmless; judge a diff with
  `git diff --numstat`.
- Files with emoji or curly quotes have been corrupted before (UTF-8 saved as Windows-1252). Edit them carefully and read
  the diff.
- `shared/vercel-img.js` is loaded by four pages and must stay. It is deliberately inert off Vercel.
- `reports_state` page ids (`p1`, `p2`, ...) overlap between regional and research reports but mean different content.
  The sync UI warns about this on purpose.
- Book text (`public.books`) and Academy course text (`academy_*` tables) are proprietary and live only in the database.
- The Supabase MCP server no longer authenticates for this project; the `supabase` CLI is the working route.

## Brand

All UI, documents and copy follow the Performance Property brand: `.claude/skills/performance-property-brand/SKILL.md`
(copied from the private brand repo; re-copy to update). The palette is applied natively through `shared/os-theme.css`
and `shared/common.css` (Teal #00A0B4, Dark Teal #171B24, Montserrat). This is deliberate: a submodule or npm
dependency on the private brand repo would break the Pages build and every Actions run, so do not "fix" it.

- Never introduce a new brand colour or font by hand. If it is not in the skill's palette, raise it; do not add a hex.
- Logos: use the files already in `assets/`; never redraw or recolour one.
