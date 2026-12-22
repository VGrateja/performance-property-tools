# Suburb Selection Data — feature note

Retro note: written on 2026-12-22 from the code as it stands. Source page: `tools/suburb-selection-data.html`.
This repo is public: no staff names, no client names or addresses, no figures from licensed data.

## 1. What it is

The regional advisor dashboards: per region, an LGA benchmark table and a suburb table (clock position, growth rating,
affordability, current and bottom median, growth since the bottom, 20-year and long-term CAGR, yield, rent change,
negative-year counts, stock, days on market, household mix and income). Anyone who can open it can view a region's last
saved dashboard. Dev and admin press "Recompute all regions" after each monthly Cotality drop, review the matches, then
"Save all" to publish.

- Opened from the Vault card "Suburb Selection Data" in `index.html` (chip "Internal") and the hub search.
- No URL parameters. The region is picked from a dropdown.

## 2. Why

It is the in-house replacement for the per-region "Suburb Selection" Google Sheets (head comments of
`shared/region-dashboard-calc.js` and migration 049). It was split out of Data Forge on 2026-06-25 because it has a
different purpose from Forge's report work. Since 2026-07-19 it reads the Forge store instead of a dropped file, so one
Cotality drop feeds every tool.

## 3. Data

- Reads `region_dashboard_reference` (`region, label, reference`): the seeded per-region data that does not change
  monthly: config (rate, term, LVR, bottom year, floor, ceiling, clock lookup), the LGA and suburb lists, per-LGA
  thresholds, the slim price history and the property type.
- Reads `region_dashboard` (`data, label, source_month, computed_at`): the saved dashboard per region.
- Recompute only: reads `forge_cotality` row `cl_suburbs_meta` for the latest data month and `forge_cl_suburbs` for that
  month (suburb and LGA rows, 1,000-row pages, `fetchNationalFromForge`). Both are Data Forge stores recorded by the
  Cotality Market Trends drop (`docs/DATA_FORGE_PIPELINE.md`).
- Writes `region_dashboard` (upsert per region with `source_month = 'forge_cl_suburbs · <YYYY-MM>'`, `computed_at`,
  `computed_by`) only on "Save all". Each save overwrites last month's row. Nothing is written on load.
- Who may write: `049_region_dashboards.sql`, policies `region_dashboard_insert` and `region_dashboard_update` (and the
  same for `region_dashboard_reference`) with `is_writer()`; `*_select` lets any signed-in user read. No delete policy.
- The reference rows are seeded outside the page by `scripts/seed-region-dashboard.mjs` and `scripts/seed-all-regions.mjs`
  (service role; they write the live database).

## 4. Access

- Registry key `suburb-data`, section `vault`.
- Writer gate (`_ssGate`): `_ssCanEdit` is true only when the real tier is dev or admin and the view-as level, if any, is
  dev or admin. Denied until the profile resolves; others see a locked "View only" button.
- The page loads neither `shared/auth.js` nor `shared/auth-gate.js`. So there is no sign-in or group bounce on a direct
  link (signed-out reads fail under RLS and the dropdown says "Sign in required"), and `getViewAsLevel` is undefined
  here, so the view-as half of the writer gate never applies. RLS is the real boundary.

## 5. The check

- `node scripts/check-static.mjs`.
- `node scripts/smoke-pages.mjs tools/suburb-selection-data.html`.
- No tool-specific check script in `scripts/` (the two seed scripts above write; they are not checks).

## 6. What the OS port must copy

- The calculation is `shared/region-dashboard-calc.js`, `RegionDashboardCalc.computeRegionDashboard`, verified against a
  region workbook. Output rows carry the workbook's column letters (D, E, I, J, K, L, M, N, O, P, Q, R, S, T, V, W,
  X, AA, AB, AC, AE, AF, AG); the page shows them through `RD_COLS`.
- Current median (K): a recency pick (3-month median if 3-month sales ÷ 12-month sales passes the threshold, else
  6-month, else 12-month). Suburbs use a zero threshold; LGAs use their seeded per-LGA thresholds. No 12-month sales
  means "Low Sales".
- Growth since the bottom year, its CAGR, and 20- and 28-year CAGRs from the seeded price history. Growth rating A to D
  from the average of the 20- and 28-year CAGRs. Yield falls back to the AVM yield.
- Affordability = yearly repayment on the median at the configured LVR, rate and term ÷ yearly household income; its place
  between floor and ceiling plus growth since the bottom gives the clock position from the seeded lookup.
- Two deliberate fixes over the sheet: negative-year counts are computed (the sheet returned 0), and LGA roll-ups group
  suburbs by normalised LGA name (`normLga`).
- Matching (`buildCurrentForRegion`): rows are filtered to the region's state (from the slug suffix) and property type.
  Duplicate suburb names prefer the one whose LGA is in the region's own LGA list; the old file-order rule put rows in the
  wrong region. `SUBURB_ALIASES` maps a few workbook labels to the national name and postcode.
- Fetch order must be the full key (`level, ptype, state, name_key`), or rows drop at page seams.
- The card shows the store's data month and the published month, and says "recompute to catch up" when they differ.

## 7. Changelog

- 2026-06-25: first version (split from Data Forge; one file drop updates every region, review then save).
- 2026-07-03: data updates restricted to dev and admin.
- 2026-07-12: Performance OS skin, in the Vault.
- 2026-07-19: fed from the Forge store instead of a dropped file; duplicate-suburb matching fixed.
- 2026-07-19: deterministic Forge fetch and data-month labels.
- 2026-12-19: page errors are reported to `client_errors` (error reporter loaded).
- 2026-12-22: note written from the code as it stands; no behaviour change.
