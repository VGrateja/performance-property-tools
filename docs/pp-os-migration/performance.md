# Performance — feature note

Retro note: it describes `tools/performance.html` as the code stands on 2026-12-22. This repo is public: no staff names,
no client names or addresses, no figures from licensed or client data.

## 1. What it is

A track-record page open to every staff member. Its home shows two cards. "Rolling positions" frames an independent
portfolio audit (an external page on the company's docs site, annual valuations of properties clients still hold).
"Exited positions" draws one exit report per city (Adelaide and Brisbane, side by side on a wide screen) from the
published client returns data, with buttons per city for its worksheet, the IRR Calculator and the full client page.

- Entry points: the dock tile `data-tool="performance"` in `index.html` (`DOCK_TOOL_RUN['performance']`) and the hub
  search entry with key `performance`.
- Views ride the URL hash: `#rolling`, `#exited`, and the older `#exited/adelaide` / `#exited/brisbane`, which open
  `#exited` and scroll to that city once every report has settled (`settleScroll`). No query parameters.

## 2. Why

Recorded in the head comment and the first commit: the exit report repeats slides 3 and 4 of a company deck (headline
figures, initial capital, what the same deposit grew to, return a year), drawn from the same data and maths as the
client returns pages so all three always agree. The requester asked for "everything the slide shows" and for both
cities on one page. No simpler option is recorded.

## 3. Data

- Reads: `client_pages`, keys `adelaide-returns-2026` and `brisbane-returns-2026`, column `payload`, one
  `maybeSingle()` per city (`loadReport`). Only the published `pp` block is used, never `draftPp`.
- Writes: none. Does not write on load. No database functions, no storage.
- Who may read: policy "client pages read" lets `anon` and `authenticated` select every row (published content).
  Writers (`is_writer()`) insert and update through other pages; nothing here writes.
- Migrations: `127_client_pages.sql` (table, trigger, RLS), `134_brisbane_returns_page.sql` (Brisbane seed row),
  `138_performance_company_baseline.sql` (adds `performance` to the `company_baseline` group).
- Maths: `client/adelaide-returns-math.js` (`ADLMath.compute(payload, IRRBreakdown)`) and
  `tools/irr-breakdown-engine.js`. ECharts 5.5.0 for the deposit chart.
- The worksheet buttons link to two private Google Sheets; Drive decides who can open them.

## 4. Access

- Registry key `performance`, section `analytics`; in `DEFAULT_BASELINE` and, by migration 138, in the live
  `company_baseline` group, so every staff member sees the tile.
- The page has no gate of its own: no tier check, no `getAccessLevel()`. `shared/auth-gate.js` bounces signed-out
  visitors and anyone whose allowed set lacks `performance`.
- The data is anon-readable on the server, so nothing on this page is protected by its sign-in.
- The IRR Calculator button is shown to everyone; `auth-gate.js` on the calculator bounces visitors without
  `irr-calculator`. The head comment and migration 138 say the button shows only to them; the code does not hide it.

## 5. The check

- `node scripts/check-static.mjs` (`npm run check`).
- `node scripts/smoke-pages.mjs tools/performance.html`.
- No page-specific script or workflow exists.

## 6. What the OS port must copy

- Read the same published payload and run the same maths as the client pages, or the figures drift from them.
- A row that is missing, unreadable or fails `validReport` (needs `pp`, `benchmarks[]`, `window`) shows "could not be
  loaded" for that city; never fall back to built-in numbers. A blank figure prints "—" (`ok`, `money`, `pct1`).
- `renderReport`: tiles are median entry price, exit price, total growth, IRR and hold. Initial capital = deposit at
  `1 - lvr` (lvr defaults to 0.9) plus costs (`R.deposit - deposit`), then total upfront cash and the loan.
- The rates strip lists the client CAGR first, then each benchmark sorted by end value; a geared row
  (`r.leveraged`) shows IRR and CAGR, others "% p.a.". Benchmark colours follow `PALETTE` in benchmark order.
- `depositChart`: horizontal bars with the client first in teal and a dashed "Upfront Cash" marker whose label sits
  level above the plot (`markLine.label.position: 'start'`). Ink comes from the theme tokens (`shadeInk`), and the
  dark-teal series swaps to the second ink so it shows in dark mode. Redraw on resize and on a `data-shade` change.
- The audit iframe loads only when Rolling is opened; its address is the `AUDIT_URL` constant, swapped yearly.

## 7. Changelog

- 2026-12-10: first version (home, rolling, exited for both cities; registry key; migration 138).
- 2026-12-22: note written from the code as it stands; no behaviour change.
