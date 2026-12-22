# National Market Overview report — feature note

Retro note, written from the code as it stands. Page: `tools/national-report.html`. Its twin is
`tools/commercial-report.html` (see `commercial-report.md`); the two share almost all of their code.

## 1. What it is

The Australia-wide residential research report: 33 pages (cover, 31 chart pages, contact page) on prices, vacancy,
building, population, affordability, jobs, the economy and migration. Staff read it, download it as PDF or JPEG and
pin it to their desktop; dev and admin can also decorate it with the shared report editor.
- Opened from: the Residential Research Reports picker (`tools/online-reports-picker.html`, "National Market"), the
  hub's report cluster modal and search (`index.html`, `REGION_CLUSTERS.research`), desktop pins, the Research Pipeline
  board (`tools/data-architecture.html`), and the presentation tool's "Online Report" embed.
- URL parameters: `exportMode=1` (PDF renderer and embeds), `page=pX` (one page scaled to the iframe, used by
  `tools/presentation.html`), `fresh=1` (skip the snapshot fallback; set by `scripts/render-reports.mjs`). The hub's
  Lite modal appends `lite=1`; the page has no lite edition and ignores it.

## 2. Why

Not recorded for the page itself. Recorded rule: whatever the regional report (`tools/online-reports.html`) offers,
this report must offer too, matching its look exactly. The RBA cash rate line on the price charts was asked for
because advisors needed it in client meetings.

## 3. Data

- Chart data, read on every load by `forgeNationalFeed()` and assembled by `shared/forge-national-adapter.js`:
  - `forge_national_only` (`id='latest'`); `rdp_raw_series` for `region_slug='australia'` (freq A, M, Q, paged);
  - `rdp_report_feed` (all rows: national aggregates of median price, affordability and vacancy);
  - `rdp_raw_series` state rows (`st-nsw` ... `st-wa`, `nim`/`nom`, freq A) for migration by state;
  - `forge_arrears` (`id='latest'`), `forge_population_pyramid` (`id='latest'`), `forge_cotality` (`id='rentvacancy'`,
    its `monthEnd` only, for the vacancy page's date labels).
- Fallback: the stored snapshot in `report_data_cache` (source `national`, via `shared/report-cache.js`), used only when
  Forge throws or returns no `data.year`.
- Where it comes from: the Forge GATHER ingests fill these stores; the two seeded series in `forge_national_only` are
  edited by hand in `scripts/ingest-national-only.mjs` (see `docs/DATA_FORGE_PIPELINE.md`). PUBLISH runs
  `scripts/build-national-report.mjs` (the `australia` row of `rdp_report_feed`) and
  `scripts/refresh-snapshots-from-forge.mjs` (the snapshot). Nothing on the page is typed in except decorations.
- Decorations: `reports_state` row `region='national'`, mirrored in localStorage; history via `reports_state_history`
  and `restore_reports_state`; images in the `report-images` bucket; sources in `report_sources`.
- PDF cache: bucket `online-reports`, `<YYYY-MM>/national.pdf`. PDF link: `report_pdf_links` key `national`.
- Who may write: "writers insert/update reports_state" (`is_writer()`, `001_init.sql`); `restore_reports_state` checks
  `is_writer()` (`030_reports_state_history.sql`, `032_reports_history_hardening.sql`); "writers insert/update
  report_pdf_links" (`078_report_pdf_links.sql`); the Forge stores' `*_write` policies (`054_forge_cotality.sql`,
  `056_forge_population_pyramid.sql`, `057_forge_arrears.sql`, `058_forge_national_only.sql`); `rdp_*` tables
  (`050_research_data_pipeline.sql`, `111_rdp_rls_declared.sql`). All reads are open to any signed-in user.
- Writes on load: yes, sometimes. `rsBoot()` upserts `reports_state` when a local bucket has content and the server
  bucket is empty, and reloads once when the server copy differs.

## 4. Access

- Registry key `research-reports`, section `docs`, shared with `tools/commercial-report.html`; in `DEFAULT_BASELINE`,
  so all staff see it. No `linkOpen`; `exportMode=1` or `lite=1` skips the group check.
- Page gate: `.tier1-only` (View/Edit toggle, Backup, Audit Log) is hidden by `applyAccessRestrictions()` in
  `shared/auth.js` for every tier except `dev` and `admin`; `.edit-only` shows only in Edit mode.
  CSS: `body.tier-client #pp-download-pill, body.tier-guest #pp-download-pill{ display:none; }`.
- `rsBoot()` skips the server sync for `isViewOnly()` (client, guest). Company-tier writes are refused by RLS.

## 5. The check

- `node scripts/check-static.mjs` and `node scripts/smoke-pages.mjs tools/national-report.html`.
- `.github/workflows/forge-publish.yml` (build-national-report step) and `scripts/render-reports.mjs` (monthly PDF;
  waits for `window.PPA_LIVE_BOOT_DONE`). No page-specific test script.

## 6. What the OS port must copy

- Accept Forge data only if it has real content (`liveBoot()`): the adapter guards every input, so an empty table gives
  a truthy but empty object. Pin `forge_arrears` to `id='latest'`: a bare `limit(1)` read a legacy row for weeks.
- Chart definitions live in `assets/Reports/charts/national-charts.js`, shared with the presentation tool.
- `_mountChart()`: dispose old instances; trim the dead axis tail (feeds pad years to a fixed horizon) judged on shaped
  series only; every year label, staircased; rotated y-axis names; tooltips reuse each axis's formatter; bands on
  p2 to p4 only, and only after a band set is saved.
- `_addCashRateOverlay()`: RBA cash rate on p2 to p4 on a right-hand "Interest rate" axis, year-end value, stops at
  the last price year, quarter points between years. Added here, not in the shared builders, so decks are unchanged.
- Downloads, edition-coded names and link capture work exactly as in `commercial-report.md` (`_researchEditionName()`,
  `_recordPdfLink()`, `_flushPdfLinks()`, cache first then live capture).
- Reload guard in `rsBoot()` (one reload per tab); `reports_state` page ids differ from the regional reports.
- Any new chrome must be added to the strip list in `scripts/render-reports.mjs`.

## 7. Changelog

- 2026-05-29: first version.
- 2026-07-01: Data Forge became the default data source.
- 2026-07-13: PDF downloads record the shareable Google Cloud link in `report_pdf_links`.
- 2026-07-30: dead x-axis tail trimmed; the Apps Script live feed retired.
- 2026-09-17: Forge reads pinned to the `latest` row (arrears had been read from a legacy row).
- 2026-11-09: RBA cash rate drawn against the median price charts.
- 2026-11-30: quarter points inside yearly charts.
- 2026-12-22: note written from the code as it stands; no behaviour change.
