# Vacancy Rate Projection: rental growth column (feature note for the pp-os port)

Source of truth in the hub repo: `tools/vr-projection.html`. Registry key `vr-projection` (sec `vault`). This note records
only what the pp-os port must copy for the rental growth column. It is not a full description of the tool.

## What it shows

The projection table (Current, Year 1, Year 2) has a **Rental growth** column straight after **Vacancy rate**. Each cell is
read off the vacancy rate shown in the same row, as a yearly rate with one decimal and a sign (`+5.1%`, `−0.5%`), with the
sub-label "a year". It follows whatever vacancy rate the row shows, so the vacancy source and the infrastructure
workforce toggle carry through with no extra logic.

## The rule (Saskia, team meeting 2026-12-03)

A balanced market (about 2.5% vacancy, `BALANCED = 0.025` — lowered from 3% on 2026-12-15) grows rents with inflation, **2.5% a year**.
Every point of vacancy below 2.5% adds 2.5 points, and every point above takes 2.5 off:

| Vacancy rate | Rental growth |
|---|---|
| 0% | 8.75% |
| 0.5% | 7.5% |
| 1.5% | 5% |
| 2.5% (balanced) | 2.5% |
| 3.5% | 0% |
| 4.5% | −2.5% |
| 5.5% | −5% |

In code: `rentGrowth(v) = 0.025 + 2.5 × (BALANCED − v)`, with `v` as a fraction (that is, 8.75% − 2.5 × the vacancy rate).
The line is not capped. On 2026-12-03 every market's shown vacancy rate was inside 0.1% to 5.95%, so nothing falls
outside the range Saskia gave.

The Method & assumptions card carries one note stating the rule in words.

## History

- The earlier rent forecast (rent + workbook slope × VR change) was removed on 2026-08-10 because its calculation was
  judged wrong. Its rent fields are still in the `rdp_vr_forecast` payload and are not used by this column.
- Two readings were assumed and are to be confirmed with Saskia: "balanced" means 3%, and 6% gives −5% (she said "5%").
  Both are one-line changes.
- 2026-12-15: the balanced benchmark was lowered to 2.5% across the hub (this tool, the Buying/Selling vacancy slide,
  the National report's vacancy chart, Academy). The slope is unchanged, so every rental-growth figure fell 1.25 points.

## Check

`scratch/_verify-vr-rent-growth.mjs` (hub, local `:8123`, test account):
- every market in the Region list, every row: the cell equals the rule applied to the shown vacancy rate;
- the header order;
- the Method note;
- the workforce toggle on a WF market;
- no page-wide scroll at 1100px;
- no page errors.

## Changelog

- 2026-12-03 — Rental growth column added after Vacancy rate, from Saskia's vacancy-to-rent rule; Method note added. Hub
  build, not yet in pp-os.
