# Quarter points inside yearly charts — feature note for the pp-os port

Request (Van, 2026-11-30): charts in the reporting tools that only have yearly points (1990, 1991 …) should carry the
quarters in between where the data has them, so a drag-zoom (`shared/chart-zoom.js`) shows the detail inside each year.
List the charts that cannot have quarters and why.

## The rule

- **Same measure, finer steps.** A quarter point is the year point's measure taken at that quarter end: the
  quarter-end level where the year point is a December level (cash rate), the mean of the 12 months / four quarters to
  that quarter where the year point is a calendar-year mean (iron ore, consumer confidence, building price index), the
  quarter's own value where the year point is the December quarter (engineering work done). The December quarter of
  every map equals the year point; that is checked for every built chart.
- **The default view does not move.** Same first year, same year labels (staircases included), same y-axis bounds,
  decimals and legend; every year point keeps its value and its pixel x. Quarters only sit between the years; no
  quarter before the first year or after the last.
- **Bars stay yearly** (four times the bars reads as clutter). Lines with no quarter data keep their year points only
  and stay joined.
- **Tooltip** names the quarter: "Jun qtr 2021"; at a quarter it lists only the series that have a value there.
- **The axis shows the quarters are there** (Van, 2026-11-30: "add a indicator, there's none so it's not obvious
  that there's quarter data"; he chose axis marks over a corner badge): a tall tick at every year and a short tick at
  every quarter, always. Zoomed in to 8 years or fewer, the quarters are labelled (Mar, Jun, Sep, between the years)
  and every point of a quarter series gets a dot; zoomed back out, labels and dots go. Year-only lines get no dots, so
  the dots also show which lines have quarters. On bar charts the year ticks move from the band edges to the years.
- **PDFs stay yearly**: off with `exportMode=1` / `embed=1` (a printed chart cannot zoom), so the monthly report PDFs and
  the B/S Library capture frames are unchanged.

## How (hub)

`shared/chart-quarters.js` (loaded right after `chart-zoom.js` in the five tools) wraps `echarts.init`. A chart opts in
with `option.ppQuarters = { series: { '<series name>': { 'YYYY-Qn': value } }, yearEnd: 4 }`. It rewrites the yearly
category axis into years + three quarter categories between them (a band axis becomes a line axis padded with two blank
categories at each end, which keeps every year on its old pixel x), turns the series into `[index, value]` pairs, moves
bars to a hidden value x axis over the same index range (so they keep their width and zoom with the lines), keeps
year-string marklines/bands working, and wraps the tooltip formatter so the page's own formatter still receives one
param per series with its original value. `chart-zoom.js` snaps a drag on a padded bar axis to whole-year bands so the
edge bars keep their half-band of room. Helpers: `PPQuarters.fromMonthly(rows, 'end'|'mean'|'sum'|'yoy')`,
`PPQuarters.fromQuarterly(rows, …)`.

## Built

| Tool | Chart | Quarter points | Data |
|---|---|---|---|
| Online Reports | p3 Median Price — RBA cash rate line | quarter-end rate | `rdp_raw_series` rba `cash_rate` M (page read, ≈450 rows) |
| Online Reports | Yield v Cash Rate House / Unit — Cash Rate line | quarter-end rate | same |
| Online Reports | p32 Iron Ore v Median Price (Perth) — Iron Ore line | 12-month mean to each quarter end | imf `iron_ore_price` M (Perth only) |
| National | p2/p3/p4 RBA cash rate overlay; p22 and p27 Cash Rate | quarter-end rate | rdp `australia` M rows the page already reads (`data.quarters.cashRate`) |
| National | p23 Engineering Work Done (private, public) | each quarter × 1000 (the year point is the Oct-Dec quarter) | `forge_national_only.workDone` (quarterly) |
| Commercial | p6 Building Price Indices (Adelaide, Brisbane, Hobart; Canberra/Darwin from 2026) | mean of the four quarters to each quarter × 10,000 | rdp `building_price_index` Q (abs; rawlinsons for CAN/DWN) |
| B/S slides | Median Price, House v Unit, Year on Year Price Movement — RBA cash rate line | quarter-end rate | rba `cash_rate` M (`getCashRateQ`) |
| B/S slides | Consumer Confidence — National CCI line | 12-month mean to each quarter end | oecd `consumer_confidence` M (already read) |

## Not built (summary — full list in the hub run notes)

- **Prices** (median house/unit, YoY, house v unit, dwelling sales, P2I, CIV): the year point is Cotality's December
  12-month median; monthly 12-month medians exist only in `forge_cl_suburbs` from 2018-07, `forge_monthly_price` holds
  the 3-month median (a different measure) and the 2025/2026 year points are already 3-month medians. Possible with a
  mart change once the year points are on one basis.
- **Rents / vacancy** (Cotality calendar-year means): monthly in `forge_cotality/cot_rentvacancy_history` only from
  2019-01. Possible with a loader change.
- **ABS series stored yearly but published monthly/quarterly** (approvals, commencements, unemployment, retail, FHB,
  business investment, state population, NOM/NIM): possible with small ingest changes (each ingest already downloads
  the months/quarters and collapses them).
- **Not possible**: anything divided by median income (AWE is half-yearly; affordability, price to income, income to
  rent), LGA/GCCSA population (ABS annual only), Census, Budget, IMF, Oxford, CAV bonds, hand-entered commercial tabs.
- **Bars**: kept yearly everywhere by decision.

## For the port

pp-os charts are React/ECharts components; port the rule, not the wrapper: give the yearly x axis the quarter
categories, plot quarter points only for the series listed above, keep bars yearly, keep year label positions, tick
every year tall and every quarter short, label the quarters and dot the quarter series when zoomed in to 8 years or
fewer, and skip it in print/PDF renders. The quarter maps are cheap to build from the same raw rows (cash rate M, iron ore M,
CCI M, BPI Q, workDone Q).

## Changelog

- 2026-11-30 — Quarter points added to the yearly charts listed under Built (hub 2f77156). New
  `shared/chart-quarters.js`; `chart-zoom.js` snaps a drag on a padded bar axis to whole years.
- 2026-11-30 — Quarter marks on the axis: tall year ticks, short quarter ticks (a second, line-less category axis,
  id `pp-q-ticks`, at the year axis's position); zoomed to 8 years or fewer, quarter labels and dots on the quarter
  series (`syncFine`, a partial setOption on each zoom).
