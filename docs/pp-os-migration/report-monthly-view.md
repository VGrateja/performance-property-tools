# "Last 12 months" monthly view on report charts — feature note for the pp-os port

Request (2026-12-14): advisors want to read the recent trend in price, rent, stock on market and days on market, and
the yearly report charts cannot show it. Three charts in the regional research reports (`tools/online-reports.html`)
get a "Last 12 months" button that swaps the chart to a monthly view of the most recent 12 months the hub holds;
"All years" brings the yearly chart back.

## What it does

- **Charts:** p3 Median Price, p5 Stock vs DoM, p10 Vacancy v Rent. Every report region (36) has all three pages.
- **Button:** a small pill at the top-right of the chart panel (same look as the drag-zoom "Reset zoom" pill:
  Montserrat 700 11px, dark pill, teal on hover). It sits clear of the legend and of the Reset-zoom spot at
  bottom-centre; on p3 it sits left of the "Interest rate" axis name. Text "Last 12 months"; "All years" while the
  monthly view is on.
- **Loading:** data is read on the first click only and cached for the tab (a tab shows one region for its whole
  life; the region picker navigates). While loading the pill is disabled and reads "Loading…". If the market cannot
  be resolved or fewer than 6 months come back, the pill is disabled with the tooltip "No monthly data for this
  market". A failed read leaves the yearly chart as it is and the pill can be clicked again.
- **Monthly view:** x axis = the 12 calendar months ending at the newest month held for that market ("Oct 25" …
  "Sep 26"). Same series names, colours, chart types and axis names as the yearly chart. Line axes fit the data; bar
  axes keep zero. No growth/correction bands, crisis lines or quarter points. The tooltip names the month ("Oct 2025")
  and uses the yearly chart's value formats. A one-line caption under the plot, e.g. "Monthly, Oct 2025 to Sep 2026.
  Median price is the 3-month median."
- **Drag zoom** is off in the monthly view (`ppZoom: false`): 12 points need no zoom. If the yearly chart was zoomed,
  it comes back unzoomed.
- **Back to yearly:** the monthly chart is drawn as its own chart in a layer laid over the yearly chart, which is only
  hidden, never redrawn or disposed. "All years" removes the layer, so the yearly chart is exactly what it was.

## Data sources and measures

| Chart | Series | Source | Measure |
|---|---|---|---|
| p3 | Median House Price / Median Unit Price | `forge_cl_suburbs` (H / U row) | `metrics.med3`, median sales price over the last 3 months |
| p3 | RBA cash rate | `rdp_raw_series` rba `cash_rate` freq M (`australia`) | month value × 100 |
| p5 | House / Unit bars | `forge_cl_suburbs` (H / U row) | `metrics.listings1`, listings in the month |
| p5 | Days on Market | `forge_cl_suburbs` (H row) | `metrics.dom`, median days on market (the yearly line is the house series) |
| p10 | Rent House / Rent Unit | `forge_cotality` id `cot_rentvacancy_history`, `data.regions[slug][YYYY-MM].h / .u` | `rent`, median asking rent |
| p10 | Vacancy Rate | same, `.h` | `vr`, house vacancy rate stored as a percent (the yearly line is the house rate) |

- `forge_cl_suburbs` level `capital` for the eight capitals, `lga` for the regional markets, filtered by the region's
  state. The Cotality name is matched to the report slug with the same `slug(name)` + `ALIAS` mapping as
  `scripts/sync-cotality-medians-to-rdp.mjs` (copied into the module; keep the two in step).
- These are the same columns that script writes as the yearly charts' current-year point ("Median 3m",
  "#listings 1m", "DOM 12m", and the rent/vacancy drop), so the last monthly point equals the yearly current-year
  point. The check script confirms this for every region.
- Reads: one small names read for the market's level and state, one 12-month read for the matched name (three
  metrics only), one JSON-path read of the region's rent/vacancy history (`data->regions->"<slug>"`, not the whole
  row), and one 12-month cash rate read shared by all charts.

## Guards

- **PDF renderer and presentation embeds** (`exportMode=1`, `embed=1`, including `exportMode=1&page=pX`): the module
  does nothing at all, so no pill exists and the chart options are identical to before (checked against the
  committed page). Because the pill is never created there, it does not need a place in the `render-reports.mjs`
  chrome-strip list.
- **Print** (`@media print`): pill and monthly layer hidden, yearly chart visible; a `beforeprint` handler also
  switches every chart back to yearly.
- **Report editor** (`body.edit-mode`): pill and layer hidden by CSS, and any monthly view is switched off when the
  editor opens, so edits, undo snapshots and saves only ever see the yearly charts.

## How (hub)

One new file, `assets/Reports/charts/chart-monthly-view.js`, loaded only by `tools/online-reports.html` after the
other chart scripts. No change to the page's renderers or to `shared/`: the module finds the three chart elements by
selector, adds the pill to each chart panel on page load, and handles clicks with one delegated listener. It reads the
page's chart style constants (`CHART_FONT`, `AXIS_FONT`, `LEGEND_FONT`, `baseGrid`, the cash-rate axis and series
helpers, `PpaCharts.theme`) at click time so the monthly charts match the yearly ones.

Check script (gitignored, read-only): `scratch/_monthly/verify.mjs`.

## For the port (OS, repo pp-os)

- The OS has no ECharts; its report charts are hand-written SVG engines. Port the behaviour, not the module: each of
  the three chart engines needs a monthly mode that takes 12 month labels and the same series (lines and bars with the
  yearly colours and names), fits line axes to the data, keeps bar axes at zero, drops bands and markers, and shows
  the caption line.
- The OS needs an API read of the monthly series: per market, the last 12 months of `med3`, `listings1` and `dom`
  (H and U) from `forge_cl_suburbs` (capital level for capitals, LGA level for regional markets, matched with the
  sync script's name to slug mapping), the region's rent/vacancy months from `cot_rentvacancy_history`, and the
  monthly RBA cash rate. Serve only the 12 months asked for.
- Keep the same guards: no button and no monthly mode in PDF/print renders, embeds or edit mode.
- Keep the same check: the last monthly point must equal the yearly chart's current-year point for every market.

## Changelog

- 2026-12-14 — "Last 12 months" monthly view on p3 Median Price, p5 Stock vs DoM and p10 Vacancy v Rent (new
  `assets/Reports/charts/chart-monthly-view.js`, one script tag in `tools/online-reports.html`).
