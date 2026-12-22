# Commercial Market Overview report — feature note

Retro note, written from the code as it stands. Page: `tools/commercial-report.html`. Its twin is
`tools/national-report.html` (see `national-report.md`); the two share almost all of their code.

## 1. What it is

The Australia-wide commercial property research report: a 25-page deck of section dividers and ECharts charts (rates,
bonds, retail, building prices, industrial, medical and health). Staff read it, download it as PDF or JPEG and pin it
to their desktop; dev and admin can also decorate it with the shared report editor (text, shapes, images, pages, bands).
- Opened from: the Residential Research Reports picker (`tools/online-reports-picker.html`, "Commercial Market"), the
  hub's report cluster modal and search (`index.html`, `REGION_CLUSTERS.research`), desktop pins, the Research Pipeline
  board (`tools/data-architecture.html`), and the presentation tool's "Online Report" embed.
- URL parameters: `exportMode=1` (PDF renderer and embeds: export styling, no loading overlay), `page=pX` (show one
  page scaled to the iframe, used by `tools/presentation.html`), `fresh=1` (skip the stored snapshot fallback; set by
  `scripts/render-reports.mjs`). The hub's Lite modal appends `lite=1`; the page has no lite edition and ignores it.

## 2. Why

Not recorded for the page itself. Recorded rule: whatever the regional report (`tools/online-reports.html`) offers,
this report must offer too, and it must match the regional look exactly (the owner compares them side by side).

## 3. Data

- Chart data, read on every load by `liveBoot()`: `forge_commercial` row `id='latest'` (17 tabs), reshaped by
  `shared/forge-commercial-adapter.js`. If that fails, the stored snapshot in `report_data_cache` (source `commercial`,
  via `shared/report-cache.js`). Quarter points for p6 come from `rdp_raw_series` (`building_price_index`, freq `Q`).
- Where the store's data comes from: 12 tabs are rebuilt from `rdp_raw_series` on each Forge PUBLISH by
  `scripts/build-commercial-from-rdp.mjs` (header lists them). The other tabs are typed in by hand in the Data Forge
  COMMERCIAL editor (`tools/data-forge.html`). The snapshot is rewritten by `scripts/refresh-snapshots-from-forge.mjs`.
- Report decorations: `reports_state` row `region='commercial'` (texts, shapes, images, page backgrounds, page order,
  custom pages, labels, bands, audit log), mirrored in localStorage. History and restore: `reports_state_history` and
  the `restore_reports_state` function. Images go to the `report-images` bucket. Source library: `report_sources`.
- PDF cache: Storage bucket `online-reports`, path `<YYYY-MM>/commercial.pdf`, written by the monthly renderer.
- PDF link: `report_pdf_links` (single row `id=1`, key `commercial`), written at download time.
- Who may write: `reports_state` policies "writers insert/update reports_state" (`is_writer()`, `001_init.sql`);
  `restore_reports_state` raises unless `is_writer()` (`030_reports_state_history.sql`,
  `032_reports_history_hardening.sql`); `report_pdf_links` "writers insert/update report_pdf_links"
  (`078_report_pdf_links.sql`); `forge_commercial_write` (`060_forge_commercial.sql`); `report_data_cache`
  (`040_report_data_cache.sql`); `report-images` (`033_report_images_storage.sql`); `online-reports` bucket
  (`017_online_reports_storage.sql`, `028_online_reports_storage_lockdown.sql`). All reads are open to any signed-in
  user.
- Writes on load: yes, sometimes. `rsBoot()` upserts `reports_state` when a local bucket has content and the server
  bucket is empty, and reloads the page once when the server copy differs from the local one.

## 4. Access

- Registry key `research-reports`, section `docs`, shared with `tools/national-report.html`. It is in
  `DEFAULT_BASELINE`, so all staff see it. No `linkOpen`; `exportMode=1` or `lite=1` skips the group check.
- Page gate: `.tier1-only` (View/Edit toggle, Backup, Audit Log) is hidden by `applyAccessRestrictions()` in
  `shared/auth.js` for every tier except `dev` and `admin`. `.edit-only` buttons show only in Edit mode.
  CSS: `body.tier-client #pp-download-pill, body.tier-guest #pp-download-pill{ display:none; }`.
- `rsBoot()` skips the server sync for `isViewOnly()` (client, guest). Company-tier writes are refused by RLS.

## 5. The check

- `node scripts/check-static.mjs` and `node scripts/smoke-pages.mjs tools/commercial-report.html`.
- `.github/workflows/forge-publish.yml` (build-commercial step; fails on more than 25% divergence) and
  `scripts/render-reports.mjs` (monthly PDF; waits for `window.PPA_LIVE_BOOT_DONE`). No page-specific test script.

## 6. What the OS port must copy

- Data order: Forge store pinned to `id='latest'` (`forgeCommercialFeed()`; a bare `limit(1)` picked the wrong row),
  then the snapshot. Always set `PPA_LIVE_BOOT_DONE` and hide the overlay, even on failure (`liveBoot()`).
- Chart definitions live in `assets/Reports/charts/commercial-charts.js` and are shared with the presentation tool.
  p14 and p16 are dividers here even though builders exist (`renderAllCharts()`). Bands draw on p6 only.
- p6 quarter points: calendar-year mean of the quarterly index scaled the same as the yearly point; Canberra and
  Darwin use the `rawlinsons` source (`loadBpiQuarters()`). A failure leaves p6 yearly.
- `_mountChart()` disposes any old ECharts instance first (undo restores stale canvases) and trims a dead axis tail.
- Downloads: whole report tries the cached PDF first, then a live html2canvas + jsPDF capture (297 x 222.75 mm pages).
  PDF names carry the edition code `PPA_<Name>_report_ED<mm>-<5 letters><2 digits>` (`_researchEditionName()`), and the
  Google Cloud link for that exact name is recorded in `report_pdf_links` at that moment (`_recordPdfLink()`), because
  the random suffix makes the link unknowable later. The file still has to be uploaded by hand.
- `_flushPdfLinks()` reads the whole payload and writes it back; batch so a download-all saves once.
- Reload guard: `rsBoot()` reloads at most once per tab (`ppa-rs-sync-reloaded-<slug>` in sessionStorage). Without it a
  full localStorage looped the page forever.
- `reports_state` page ids overlap with the regional reports but mean different pages.
- Any new chrome must be added to the strip list in `scripts/render-reports.mjs` or it shows in the PDFs.

## 7. Changelog

- 2026-05-29: first version.
- 2026-07-01: Data Forge became the default data source.
- 2026-07-13: PDF downloads record the shareable Google Cloud link in `report_pdf_links`.
- 2026-07-30: the Apps Script live feed was retired; Forge, then the stored snapshot, are the only sources.
- 2026-09-08: the page no longer reloads forever when the browser's storage is full.
- 2026-09-12: the last five hand-typed tabs were wired to Forge and six dead tabs dropped.
- 2026-11-30: quarter points inside yearly charts (p6 Building Price Indices).
- 2026-12-22: note written from the code as it stands; no behaviour change.
