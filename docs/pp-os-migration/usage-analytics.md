# Usage Analytics — feature note

Retro note: it describes `tools/usage-analytics.html` as the code stands on 2026-12-22. This repo is public: no staff
names, no client names or addresses, no figures from licensed or client data.

## 1. What it is

The owner's dashboard of how staff use the hub: people and engaged hours per day, a weekday-by-hour heatmap, a tool
leaderboard, a people table, report regions opened, browsers and screen widths, first tool of the day, who is online
now, and an errors card fed by `client_errors` where a bug can be marked fixed. Ranges are Today, 7, 30, 90 days and
All; an "Include internal" switch (on by default) adds the owner, test and PDF-renderer accounts. Export CSV.

- Entry points: the dev-only pulse button beside the View-As switcher on the hub desktop (`openUsageAnalytics` in
  `index.html`) opens a modal that frames the page with `?chrome=0` (app bar hidden); the hub search entry
  `usage-analytics` (`devOnly`) opens the same modal; "Open in tab" opens the page on its own.
- `?demo=1` draws a fixed sample data set (`demoBlob`, `demoErrors`, `demoLive`, seeded `mulberry` PRNG) behind a
  "DEMO DATA" chip. It makes no RPC calls and the Fixed buttons write nothing. It still sits behind the dev gate.

## 2. Why

From the owner's notes: see unique visitors per day, which tools are used and engaged hours, with the owner's own use
separable. The errors card exists because `client_errors` had no reader; marking fixed (migration 096) stops a
fixed bug sitting in the card until it ages out of the range. The modal launcher, not a Vault card, was the owner's
choice.

## 3. Data

- Collector (every signed-in page): `shared/pp-telemetry.js` calls `pp_track_usage`, one row per tab session, tool and
  AEST day in `pp_usage`. Engaged = tab visible and input in the last 60 s (5 min while fullscreen). Silent in any
  iframe and with `exportMode=1` or `embed=1`, so this page sends nothing when framed in the hub modal.
- Reads: `pp_usage_dashboard(p_from, p_to)` (current and previous window, for deltas), `pp_usage_live()` every 45 s,
  and `client_errors` directly (last 400 rows in range). The whole range reloads every 5 minutes while visible.
- Writes: `pp_resolve_errors(p_tool, p_message)` and `pp_unresolve_errors` (per tool and message family). Nothing
  writes on load.
- Who may read and write: `pp_usage` has policy `pp_usage_dev_read` (`current_tier() = 'dev'`) and no write policies;
  the only write path is the definer RPC `pp_track_usage`, which clamps seconds and views. The dashboard, live and
  resolve RPCs raise "not authorized" unless `current_tier() = 'dev'`. `client_errors`: insert own rows
  ("users insert own errors"), select for writers ("writers read errors", `is_writer()`).
- People appear by email local part only (the RPC splits it); the page's direct `client_errors` read returns full
  emails and shows only the local part.
- Migrations: `031_client_errors.sql`, `094_usage_telemetry.sql`, `095_usage_telemetry_v2.sql`,
  `096_client_errors_resolve.sql`. `shared/error-reporter.js` fills `client_errors` (10 reports per page load).

## 4. Access

- Registry key `usage-analytics`, section `vault`, `devOnly: true`: in no group and not in `DEFAULT_BASELINE`, so
  `auth-gate.js` bounces company staff and assigned admins, and the Groups panel offers no tick for it.
- Page gate `uaBoot`: `tier = sessionStorage 'pp_auth_level'` (the real tier, not view-as); if not `'dev'`, it awaits
  `sbCurrentProfile()`. Anything but `tier === 'dev'` adds `body.ua-denied`: a lock card "This area is for the
  developer", then `location.replace('../')` after 2.6 s, but only when not framed.
- The hub button and search entry use `_realDev()` (real tier). The server re-checks in RLS and in every RPC.

## 5. The check

- `node scripts/check-static.mjs` and `node scripts/smoke-pages.mjs tools/usage-analytics.html`.
- `scripts/smoke-staging.mjs` lists this page in `DEV_ONLY` and reports it as SKIP: its test account is company tier.
- No page-specific script or workflow exists.

## 6. What the OS port must copy

- Dev-only in three layers: table RLS, the role check inside each RPC, and the page gate. A port must keep all three.
- Use the sync real-tier mirror first; `sbCurrentProfile()` is async (comment above `uaBoot`). Never navigate an
  embedding frame; the cover alone is the answer there.
- The AEST day boundary: `aestToday` uses Australia/Sydney to match the server's day bucket.
- Internal accounts (`isInternal`: tier dev, `test`, `pdf-renderer*`) filter client-side so the switch is instant.
- Pseudo tool keys `present:<tool>` and `export:<tool>` ride the same rows; split them out of the leaderboard and
  engaged-time figures.
- Resolve works per (tool, message) family; later occurrences arrive unresolved, so a regression re-lights the card.
- CSV grain is person (local part), team, day, tool, kind, engaged seconds, opens (`exportCsv`).

## 7. Changelog

- 2026-07-31: first version (collector, `pp_usage`, dashboard RPCs, migration 094).
- 2026-07-31: launcher moved to a dev-only button beside View-As that opens the page in a modal.
- 2026-07-31: v2 (migration 095): errors card, adoption strip, first tool of the day, drill-downs, CSV, load times,
  present and export counters.
- 2026-07-31: internal traffic included by default; hidden from the Groups panel; errors can be marked fixed (096).
- 2026-12-19: the page loads `shared/error-reporter.js`.
- 2026-12-22: note written from the code as it stands; no behaviour change.
- 2026-12-22: the `?demo=1` sample accounts and two comments use made-up names instead of staff names, because the
  repo is public. The demo figures are unchanged.
