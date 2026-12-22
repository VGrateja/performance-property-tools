# Median Prices — feature note

Retro note: written on 2026-12-22 from the code as it stands. Source page: `tools/median-prices.html`.
This repo is public: no staff names, no client names or addresses, no figures from licensed data.

## 1. What it is

A read-only table of the monthly 3-month median house and unit price for every market, laid out like the workbook the
research team used to read: months down (newest first), markets across. Staff pick Capitals, Regionals or All; House,
Unit or Both; and 12, 24, 36 or all months. Below the table a growth panel gives each market's start and end median,
total growth and CAGR over a chosen period. Both tables copy as tab-separated text and download as one XLSX file.

- Opened from the Vault card "Median Prices" in `index.html` (chip "Test") and the hub search.
- No URL parameters.

## 2. Why

The research lead used to read the monthly house and unit medians off the Demand Score Google Sheet, and the hub only
showed them in charts or one market at a time (head comment and first commit). The growth panel was a second ask: total
growth and CAGR for a chosen period.

## 3. Data

- Reads `forge_monthly_price`, row `id = 'latest'`: `data.regions[<slug>] = { months[], h[], u[] }`. It is a Data Forge
  store: seeded once from the online-report cluster sheets, then appended each month by the Cotality "Market Trends" drop
  in Data Forge (the export's 3-month median column). See `docs/DATA_FORGE_PIPELINE.md`.
- Reads `rdp_regions` (`slug, name, cluster, state`) for market names and the regional grouping.
- Writes nothing. No database function, no Storage.
- Who may write the store: migration `059_forge_monthly_price.sql`, policy `forge_monthly_price_read` (any signed-in user)
  and `forge_monthly_price_write` (`is_writer()`, dev or admin). This page never writes it.

## 4. Access

- Registry key `median-prices`, section `vault` (added 2026-11-18; before that the card had no key and showed to anyone who
  could open the Vault). From then on it is hidden from every group until the owner ticks it.
- No tier gate in the page. `auth-gate.js` handles sign-in and the group bounce. Not `linkOpen` or `embedOpen`.

## 5. The check

- `node scripts/check-static.mjs`.
- `node scripts/smoke-pages.mjs tools/median-prices.html`.
- No tool-specific script in `scripts/`. Local, untracked scratch checks were used at build time
  (`scratch/median-prices-verify.mjs`, `scratch/median-prices-growth-verify.mjs`); read one before running it.

## 6. What the OS port must copy

- Markets only: the `australia` row and the state rows (`st-nsw` and so on) are skipped.
- Grouping: the eight capitals by a fixed slug list, then regionals by `rdp_regions.cluster` in the order NSW, QLD,
  VIC/WA/TAS/SA, other. Within a group, by name.
- Cell tint: green when the value is up on the month before, red when down, none when equal or either month is missing.
  The hover gives the 1-, 3- and 12-month change, counted on the full month axis (not the visible slice).
- A missing figure shows a dash, never a neighbour's value.
- Growth (`growthFor`): total = end ÷ start − 1; CAGR = (end ÷ start)^(12 ÷ months between) − 1. A dash when either
  month is missing, start is not positive, or From is not before To.
- Presets 1, 3, 5, 10 and 20 years count back from the latest month; default is 10 years. A preset older than the history
  starts at the first month held.
- XLSX (xlsx-js-style): sheet "Median prices" with dollar format, plus sheet "Growth <from> to <to>" with two-decimal
  percentages. Header row bold.
- Note on the page: the source's data month runs about three months behind the export date, so the latest month trails
  the calendar. Keep that note.

## 7. Changelog

- 2026-09-23: first version (raw table as a desktop dock widget, staging only).
- 2026-09-23: moved to a Vault card; growth and CAGR panel added.
- 2026-11-18: registry key `median-prices`, so groups can be given or denied the tool.
- 2026-12-19: page errors are reported to `client_errors` (error reporter loaded).
- 2026-12-22: note written from the code as it stands; no behaviour change.
