# Results — feature note

Retro note: written on 2026-12-22 from the code as it stands. Source page: `tools/results.html`.
This repo is public: no staff names, no client names or addresses, no figures from licensed data.

## 1. What it is

A two-part staff tool, still labelled a prototype on the page. **Results publications** is a list of performance reports:
each entry is a title, description, category, date and a link to the PDF. **Appraisal Hub** is a monthly workflow: one
person uploads a property sheet (.xlsx or .csv), another records a valuation, appraisal date, status, notes and a document
link against every property, and a "masterfile summary" exports as CSV or prints.

- Opened from the Vault card "Results" in `index.html` (chip "Draft", class `results-card`), which calls
  `navigateToResults()` → `navigateToTool('tools/results.html', 'Results')`.
- No URL parameters. Views switch in the page with `showView('home' | 'publications' | 'appraisal')`.

## 2. Why

Built as a prototype to shape the monthly appraisal workflow with the two staff who run it before building it "for real"
(page banner and the first commit). Four choices were left open: file upload versus a sheet link, appraisal data versus a
PDF per property, a CSV summary versus the exact masterfile format, and PDF links versus direct upload. On 2026-07-28 the
owner recorded that nobody was using it, and the thread was parked.

## 3. Data

- Reads and writes `results_state`, one row per key, whole payload per row (last write wins):
  - `publications`: an array of `{id, title, desc, category, date, link}`.
  - `appraisals`: `{ months: { 'YYYY-MM': { label, columns[], rows[{cells[], valuation, apprDate, status, notes,
    docLink}], masterLink, sheetName } } }`.
- localStorage is the instant cache (`ppa-results-publications`, `ppa-results-appraisals`). `store.set()` writes the cache
  at once and queues a debounced (800 ms) upsert per key (`_cloudQueue`). At boot `_cloudHydrate()` waits for `window.sb`,
  and the cloud copy replaces the cache.
- The property sheet is parsed in the browser with SheetJS (`parseSheet`): first sheet, first row = headers, any columns.
  The file itself is not stored; only the parsed cells go into the payload.
- No Data Forge store, no database function, no Storage bucket.
- Who may write: migration `080_results_state.sql`. Read policy "staff read results_state" (tiers dev, admin, leads,
  company). Insert, update and delete policies "staff insert/update/delete results_state" (tiers dev, admin, company). It
  does not use `is_writer()` on purpose: the staff running the workflow are company tier. A `touch_updated_at` trigger sets
  `updated_by`.
- Does not write on load. It writes only after an edit.

## 4. Access

- Registry key `results`, section `vault`. Removed from the staff default (`DEFAULT_BASELINE` and the `company_baseline`
  group) on 2026-07-28, so only dev, unassigned admins and groups that tick `results` see it.
- No tier gate in the page itself. `auth-gate.js` bounces signed-out visitors and staff whose group lacks the key.
- Any tier the RLS allows (dev, admin, company) can add, edit and delete every entry and month. There is no per-row owner.

## 5. The check

- `node scripts/check-static.mjs` (parse, local links, migration record).
- `node scripts/smoke-pages.mjs tools/results.html` (the page loads against a stand-in database).
- No tool-specific script found in `scripts/`.

## 6. What the OS port must copy

- The two areas and the three Appraisal steps: (1) upload the sheet for a month, (2) per-row valuation, appraised date,
  status (`To do`, `In progress`, `Done`), notes and doc link, with an "X of Y appraised" count, (3) CSV export of the sheet
  columns plus those five columns, file name `masterfile-summary-<YYYY-MM>.csv`, print, and a completed-masterfile link.
- Re-uploading a sheet for a month replaces all its rows and clears the appraisal columns.
- Publications sort newest date first. Delete asks for confirmation.
- The open decisions in section 2 are still open; a port should not settle them silently.
- Trap: the page once lacked the supabase-js tag, so every cloud save silently did nothing while the page looked fine
  (fixed 2026-07-20). Entries typed before then lived only in one browser.

## 7. Changelog

- 2026-07-01: first version (localStorage-only prototype, publications and Appraisal Hub).
- 2026-07-12: Performance OS skin and app bar.
- 2026-07-18: cloud copy in `results_state` (migration 080).
- 2026-07-20: page loads supabase-js; cross-device saves had been silently dead until then.
- 2026-07-28: moved to the Vault and out of the staff default.
- 2026-12-22: note written from the code as it stands; no behaviour change.
