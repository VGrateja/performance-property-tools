# Research Pipeline (Data Architecture) — feature note

Retro note: it describes `tools/data-architecture.html` (registry key `data-map`, shown as "Research Pipeline") as the
code stands on 2026-12-22. This repo is public: no staff names, no client names or addresses, no licensed figures.

## 1. What it is

The owner's board for the monthly research-data cycle. Tab one, "Monthly pipeline", lays the cycle out as Gather,
Check, Publish, Render & links and a Periodic lane; each step checks itself against the live database or takes a
manual tick, and a ring plus a "next step" card show how far the month has got. Tab two, "System map", is a static
tool-to-tool diagram (which tool feeds which) with hover tracing, line tooltips, a click drawer and a "Hide the Data
Forge lines" switch.

- Entry points: the dev-only floating button on the hub desktop (`openDataMap` / `closeDataMap` in `index.html`)
  opens a modal that frames the page with `?chrome=0` (the page then skips `PP_OS.initChrome`); the hub search entry
  `data-map` (`devOnly`) opens the same modal; "Open in tab" opens the page on its own. No hub card.
- Only URL parameter: `chrome=0`. The cycle month is the current month in Australia/Melbourne (`CYCLE`).

## 2. Why

From the head comment and the owner's notes: one look should answer "what is my next step, did I miss something"
in the monthly cycle, from live run logs rather than a static list. It replaced an earlier static architecture map.
The modal launcher copies Usage Analytics on the owner's request.

## 3. Data

- Reads (`loadPipelineData`, all in parallel, each failure read as empty): `rdp_runs` (this cycle), `forge_data_status`
  (including the `pipeline_gather` / `pipeline_publish` stamps the workflows write), `forge_cotality`,
  `forge_demand_inputs` and `forge_arrears` (`id = 'latest'`), `rdp_raw_series` (latest REA `listings_h` period),
  `report_pdf_links` (`id = 1`), `report_data_cache`, `region_dashboard` (latest `computed_at`), `pipeline_checks`.
- Storage: lists the `online-reports` bucket folder for the cycle and counts PDFs (policy "authenticated read
  online-reports", migration 028).
- Writes: only `pipeline_checks`, by `toggleTick` (upsert of the whole `ticks` object for the cycle row or the
  `periodic` row). Nothing writes on load. No database functions.
- Who may read and write `pipeline_checks`: policy `pipeline_checks_dev`, all commands, `current_tier() = 'dev'`.
  This page adds no policy to the tables it only reads.
- Migration: `103_pipeline_checks.sql`. The page refreshes every 5 minutes while visible, and on "Refresh".

## 4. Access

- Registry key `data-map`, section `vault`, `devOnly: true` (hidden from the Groups panel; no card).
- Page gate `daBoot`: `tier = sessionStorage 'pp_auth_level'` (the real tier); if not `'dev'`, it waits up to 6 s for
  `window.sb`, then awaits `sbCurrentProfile()`. Anything but `tier === 'dev'` adds `body.da-denied`: a full cover
  reading "Dev only ... Redirecting", then `location.replace('../')` after 2.6 s, only when not framed.
- The hub button and search entry use `_realDev()`. On the server only `pipeline_checks` is dev-only by RLS; the
  status tables keep their own policies (not checked for this note), and the System map is static page code.
- Whether `data-map` still sits in any group row is not confirmed from the code.

## 5. The check

- `node scripts/check-static.mjs` and `node scripts/smoke-pages.mjs tools/data-architecture.html`.
- `scripts/smoke-staging.mjs` lists this page in `DEV_ONLY` and reports it as SKIP: its test account is company tier.
- No page-specific script or workflow exists.

## 6. What the OS port must copy

- `STEPS` holds every step: phase, `check(d)` for auto steps, `manual` + `tick` key for human steps, `req` for
  order, `due()` for periodic months, `soft` for "tick when it happens". `computeStates` then marks unmet `req` as
  Waiting and met ones as Next up.
- An auto step with a `tick` key can be ticked as a manual override; a database "done" always wins.
- Trap in `g_points`: skip `source = 'derived'` rows and rows with no timestamps, or rebuilt-on-publish points show
  as stale. A point is late after 45 days.
- Hard-coded bars: 30 PDFs in the bucket for the render step; 36 regional edition links plus national and commercial
  for the links step. Ticks live as `{ key: { done, at } }`; periodic keys carry their period (`infra:YYYY-Qn`).
- Before migration 103 the board still loads and a tick says "Apply migration 103 first" (`ticksReadable`).
- System map: `MAP_COLS`, `MAP_NODES`, `MAP_LINKS` (solid = updates itself, dashed = pushed or published); no table
  names on screen. Redraw on resize, font load and a theme change.

## 7. Changelog

- 2026-06-26: first version (interactive Data Architecture Map, a Vault card).
- 2026-07-07: map redrawn to match the live Forge pipeline.
- 2026-08-19: rebuilt as the dev-only Research Pipeline board; Vault card replaced by the hub button and modal;
  manual ticks in `pipeline_checks` (migration 103); auto steps gain a manual-override tick.
- 2026-08-31: the System map becomes a plain-English tool-to-tool connection map.
- 2026-09-03 and 2026-09-08: IR Samples, the client Summary and the Bookshelf added to the map.
- 2026-12-19: the page loads `shared/error-reporter.js`.
- 2026-12-22: note written from the code as it stands; no behaviour change.
- 2026-12-22: the refusal cover no longer names a person.
