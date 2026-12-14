# Buying/Selling Slides — feature note for the pp-os port

This note records B/S Slides changes that the pp-os port must copy. It is not a full description of the tool.

Source of truth in the hub repo: `tools/buying-selling-slides.html` (`SLIDE_DEFS` = the Full Report, `SUMMARY_ORDER` = the
Summary deck that viewers see; the Full Report needs editor rights). Each deck's authored overlays live in `reports_state`
rows `bss-<slug>-<sell|buy>`, keyed by slide key.

## Stock on Market v ADOM back in the Demand section (2026-10-13)

The chart that slide `f11` carried before the 2026-07-21 restructure is back, now in the Demand section of both decks, right
after Total Dwellings:

- Full Report: `SLIDE_DEFS` entry `{ key:'f11', render: chartSlideBare(56), mount: mountStockDom }` after `stub_dwellings`.
- Summary: `'f11'` in `SUMMARY_ORDER` between `stub_dwellings` and `vr_proj`.

The key `f11` is reused on purpose: the content is the same chart, and all 73 sell/buy decks still hold its authored chrome
(title "STOCK ON MARKET v. ADOM", disclaimer, rule, logo). No data write was needed.

The chart (`getSomDom` / `renderStockDomChart`) reads `rdp_raw_series` directly: `sqm som_h` and `som_u` for the House and Unit
bars, and `corelogic adom_h` for the House Days-on-Market line, one point per year. Unlike the Online Reports chart, it does
not clip days on market to 2017.

Data caveat: the stock bars up to 2025 are SQM's stock on market. 2026 is Cotality's "# listings (1 month)", written under the
same `sqm` tag on each PUBLISH (`scripts/sync-cotality-medians-to-rdp.mjs`). The jump into 2026 can be the change of source
rather than the market.

A deck with a saved custom order (`payload.order`) shows a new key at the end of its order until someone moves it.

## Quarter points (2026-11-30)

Median Price, House v Unit and Year on Year Price Movement: the RBA cash rate line gets the quarter-end rates between the
years (`getCashRateQ`, `freq='M'`). Consumer Confidence: the National CCI line gets the mean of the 12 months to each
quarter end (the year point is the calendar-year mean, so the December quarter equals it); its right axis range takes the
quarter values into the same whole-5s rule. Bars stay yearly. Seen on zoom; off in the `embed=1` frames the Presentation
B/S Library captures. See `chart-quarters.md`.

## Changelog

- 2026-12-14 — Yield v Variable Rate: the current-year yield uses the current rent again. The chart reads `corelogic / rent_h|_u` first (18 of 36 markets carry it), which only the old Data Dump ever wrote, so its current-year point used an older rent than the At a Glance yield on the same deck and the two disagreed in the second decimal. The monthly sync (`scripts/sync-cotality-medians-to-rdp.mjs`) now writes that row from the same rent as the `sqm`-tagged row, for the markets that already carry the series. Earlier years are untouched. A port needs nothing beyond the copied rows.
- 2026-12-14 — Yield v Variable Rate: the rate line and its legend entry read **Variable Interest Rate** (was "Interest Rate"). The series is `rba / bank_rate`, the variable mortgage rate, and readers were taking it for the cash rate. Label only; no data change.
- 2026-12-11 — Overview slides ("Should I buy / sell a house / unit in X?"): the **House / Unit vacancy rate** card is current again. It reads `corelogic / vacancy_rate_h|_u` (18 of 36 markets carry it), which only the old Data Dump ever wrote, so its 2026 figure had stopped moving while the At-a-glance and Vacancy Rate Projection slides on the same deck followed the monthly Cotality drop (16 of 18 markets were 0.25pt or more low, 0.8pt on average: Rockhampton 1.56% v 3.90%, Perth 0.98% v 1.90%). The house series equals the reports' `vacancy_rate` series exactly for every earlier year, so `scripts/sync-cotality-medians-to-rdp.mjs` (PUBLISH step 2) now writes both per-type rows each month from the drop's `vacHouse` / `vacUnit`, for the markets that already carry the series. No page code changed. OS: no code needed; the rows arrive with `sync-from-hub`.
- 2026-11-30 — Quarter points on the cash-rate lines (Median Price, House v Unit, YoY) and the National CCI line.
- 2026-11-11 — At-a-glance **Job Creation Index** card reads the live JSA `job_creation_index` first and falls back to the Data Dump `jci` per region (the rule `enrich-marts.mjs` already used). The `jci` copy stopped at Apr 2026 and carried three wrong IVI regions: Tamworth showed Gosford & Central Coast, Ipswich showed Toowoomba & South West QLD, Rockingham showed South West WA. Found by a leak scan of every chart source (all other shared series were national/state by design). pp-os: same change in `api/src/bss/rules.ts` (`read('jci')`).
- 2026-10-13: Stock on Market v ADOM (`f11`) restored to the Demand section of the Full Report and the Summary deck.
- 2026-11-04 — Vacancy Rate Projection slide: the People cell now draws the VR Projection tool's breakdown from payload.demand.v1 — Year 1 and Year 2 each list NI / IM (base interstate) / OM, plus a separate WF line in the 8 infrastructure-workforce markets. Before, the slide showed IM with the workforce folded in (e.g. Darwin IM −858 = −1,677 + 819) and no Year 2 lines. Totals and vacancy rates were already equal; all 37 markets checked to sum. pp-os mirror owed: bss-page-tables.tsx still shows the old cell. (Van)