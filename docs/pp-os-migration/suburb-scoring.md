# Suburb Scoring — feature note

Retro note: written on 2026-12-22 from the code as it stands. Source page: `tools/suburb-scoring.html`.
This repo is public: no staff names, no client names or addresses, no figures from licensed data.

## 1. What it is

Suburb-by-suburb quality, runway and value scores with a buying recommendation, for staff choosing where to buy. A lobby
shows market tiles (capitals, then regionals) with one search box that matches a market name or any suburb inside it. A
tile opens the dashboard: a left rail (search, AAA to DDD quality chips, sort by name, runway, value, yield or price, the
benchmark pinned on top) and a detail panel of tiles plus a "How it's scored" breakdown with definitions on hover.
Dev and admin also get an "Update from Forge" card that recomputes every market from the month's data.

- Opened from the Vault card "Suburb Scoring" in `index.html` and the hub search.
- URL: `?market=<slug>&kind=h|u&suburb=<name>` skips the lobby; the page keeps the URL in step. "Pin" saves that link
  to the desktop pins (`PP_PINS`).

## 2. Why

It replaces the Looker Studio "Suburbs Scoring Interface", which was fed from Google Sheets (migration 082 header). The
owner's rule from 2026-07-20: every tool takes its data from Data Forge only, so the in-tool workbook drop was retired.

## 3. Data

- Reads `suburb_scores`: at boot only `key, label, market_slug, kind, source_month, computed_at` and `payload->meta`;
  the full payload per market and kind (`<slug>-h|u`) loads when opened (`ensureData`).
- Reads the view `suburb_market_index` (one row per market with its suburb names) for the lobby suburb search.
- Writer card only: reads `forge_cotality` row `cl_suburbs_meta` for the latest data month, then `forge_cl_suburbs` for
  that month in 1,000-row pages (`fetchForgeMonth`). Both are Data Forge stores recorded by the monthly Cotality Market
  Trends drop (`docs/DATA_FORGE_PIPELINE.md`).
- Writes `suburb_scores` (upsert per key, with `source_month = 'forge · <YYYY-MM>'`, `computed_at`, `computed_by`) only
  when a writer presses Save after the review. Nothing is written on load.
- Who may write: `082_suburb_scores.sql`, policies `suburb_scores_ins/upd/del` with `is_writer()` (dev or admin);
  `suburb_scores_sel` lets any signed-in user read. `083_forge_cl_suburbs.sql` (same pattern for the store) and
  `085_suburb_market_index.sql` (view, `security_invoker`). `tools/ir-builder.html` also reads `suburb_scores`.
- The per-suburb constants (start-of-stagnation rent and price, long-term growth, quality) are seeded outside the page
  by scratch pipelines; the page never changes them.

## 4. Access

- Registry key `suburb-scoring`, section `vault`. Migration 082 added it to the `admins` group; other groups need a tick.
- No page-level tier gate for viewing; `auth-gate.js` handles sign-in and groups.
- Writer card (`initIngestGate`): shown only when the real tier is dev or admin AND the view-as level is dev or admin.
  Denied by default until the profile resolves. RLS is the real boundary.

## 5. The check

- `node scripts/check-static.mjs`.
- `node scripts/smoke-pages.mjs tools/suburb-scoring.html`.
- No tool-specific script in `scripts/`. Seed and check scripts live in untracked `scratch/` (for example
  `seed-suburb-scores.mjs`, `ss-build-seeds.mjs`); some write to the live database, so read one before running it.

## 6. What the OS port must copy

- The model is `shared/suburb-scoring-engine.js` (`PP_SSCORE_ENGINE.recomputePayload`, `computeBenchmark`,
  `computeRow`), a 1:1 port of the workbook formulas. In words: yield = weekly rent × 52 ÷ price; rent and price growth
  are 7-year CAGRs from the stored start-of-stagnation values; rental and price scores come from fixed ladders (lower price
  growth scores higher); value score = the two added; the gap to the benchmark's value score maps to a runway adjustment
  of up to ±0.30 in 0.10 steps; suburb runway = benchmark runway + adjustment; top price = price × (1 + runway);
  recommendation bands on runway; demand label from days on market. Quality is a stored constant, derived from long-term
  growth only when missing.
- Kept on purpose for parity: the rent ladder's `=0.02` equality branch (the sheet's bug), and one dataset's different
  wording of the first recommendation band (`REC_LABELS`).
- Benchmark runway re-derives from the stored ceiling and the fresh price (`benchRunwayMode: 'derive'`).
- Matching in `runForgeRecompute`: rows are matched by normalised name within the market's state and property type.
  Price falls back 3-month → 6-month → 12-month median. Duplicate suburb names prefer the one in the row's own LGA.
  Melbourne and Adelaide are LGA-scored (`SS_LGA_SCORED`): suburbs take their LGA's data. A suburb missing that month
  falls back to its LGA row; one with no match keeps its stored values and is listed in the review.
- `SS_STATE` and `SS_BENCH` must list every market, or the monthly recompute silently skips it.
- Fetch order must be the full key (`level, ptype, state, name_key`), or rows drop at page seams.
- A tile opens the dashboard directly with the benchmark selected; there is no separate suburb-picker step.

## 7. Changelog

- 2026-07-19: first version (lobby and dashboard, with the Forge CL Suburb Data store).
- 2026-07-19: scoring engine and "Update from Forge"; LGA-scored markets and LGA fallback.
- 2026-07-20: workbook drop-zone retired; Forge is the only data path.
- 2026-07-20: monthly update covers the history-seeded markets; Hobart and Canberra join the capitals.
- 2026-07-22: lobby search by LGA or suburb (migration 085).
- 2026-12-19: page errors are reported to `client_errors` (error reporter loaded).
- 2026-12-22: note written from the code as it stands; no behaviour change.
