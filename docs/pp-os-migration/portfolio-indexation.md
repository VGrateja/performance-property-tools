# Portfolio Indexation — feature note for the pp-os port

The hub's Portfolio Indexation (`tools/portfolio-indexation.html`, Vault section, built 2026-12-08) re-values every client
property for the January portfolio reviews. Someone uploads the HubSpot export. The page indexes each property from its purchase
price (or a later manual appraisal) by the move in its council's Cotality 12-month median sale price since then. It shows how
every figure was worked out and writes a CSV, keyed on Record ID, for import back into HubSpot.

Why it exists. Van, 2026-12-08: the hub does the indexation; HubSpot supplies the list and receives the results. Indexing a
value month by month from the previous month's figure loses or doubles growth when a month is skipped or re-run, compounds
rounding (growth under $500 a month vanishes), applies market moves from before the purchase, and leaves no way to show how a
value was reached. This page works each value out from its base in one step and shows the working.

| What | Path |
|---|---|
| The tool (all client code, one file) | `tools/portfolio-indexation.html` |
| Market data | `public.forge_cl_suburbs` (migration `083_forge_cl_suburbs.sql`), read only |
| Registers it cross-checks | `public.sold_check_properties` (mig 126), `public.irr_book` (mig 131 / 136), read only |
| Registry / hub entries | `shared/tool-registry.js` key `portfolio-indexation` (sec `vault`); `index.html` Vault card + search entry |
| QA scripts (gitignored) | `scratch/portfolio-indexation/` (`page-check.mjs`, `check-numbers.mjs`, `synthetic.mjs`, `build-fixture.mjs`) |

No migration, no table, no write. The page only reads.

## Method

**Indexed value = base value × med12(council, type, latest month) ÷ med12(council, type, base month)**, rounded once to the
nearest $1,000. It is worked out again from the base on every run, with no chaining.

- **med12** = Cotality's 12-month median sale price (`metrics->med12`), council level (`level = 'lga'`), houses (`ptype 'H'`)
  or units (`'U'`).
- **Latest month** = the newest council month in the Forge (`max(month)` where `level = 'lga'`). Every value is labelled "as at
  <Mon YYYY> market data", and the CSV carries the month-end date (`Market Data As At`, e.g. `2026-08-31`).
- **Base** = the purchase price at the contract-date month. When there is no contract date, the unconditional date is used. If
  the row has a manual appraisal value and date after the purchase date, the appraisal at its month is the base instead. An
  appraisal older than the purchase is ignored, with a note. An appraisal with no readable date is ignored, with a note. When
  there is no usable purchase but a dated appraisal exists, the appraisal is the base.
- **Bought in or after the latest month**: not indexed. The value is the base, flagged "bought after the latest market data".
- **Before 2018-07** (the Forge's first council month), with no later appraisal: not indexed, flagged "no market data for the
  purchase month — needs a manual appraisal". The Forge has no monthly council history before July 2018. The CoreLogic
  CSTDAT4294 extract (1980–2018) was only ever stored as the first median per place (`forge_cotality/cl_start_medians`), the
  8 capitals (`cl_capital_history`) and about 200 composite regions (`cl_region_history`), so none of it gives a council's median
  in a given month. Its raw council file (`CSTDAT4294-LGA_1980-2018.csv`) sits only on Van's machine. A one-off build of a
  monthly council history row from that file would let pre-2018 purchases be indexed. Not done.

### Which council, and the renames

The council is the export's own `LGA` cell when the row has one and Cotality lists a council of that name in the row's state
(checked against every council row of the latest month). Otherwise it is the suburb's council (`lga` on the suburb row) in the
latest month. An `LGA` cell that Cotality does not list falls back to the suburb's council and is flagged "Check council"; so is
a row where the two disagree, and there the export's council is the one used. An address with no state or postcode takes its
state from the `LGA` cell when only one state has a council of that name. The council's series in any month is the council row
of that month, same state and type, whose name normalises to the same key:

- `canonLga()` is the repo rule from `build-cl-start-medians.mjs` and `data-extractor.html`. It drops "(C)" / "(DC)" / "(R)",
  "The", "And", and a trailing Shire / Regional / City.
- `LGA_ALIAS` comes from `build-cl-region-history.mjs`. It maps respellings: Break ODay → Break O Day, Nambucca → Nambucca
  Valley, Western Plains → Dubbo, Mallala → Adelaide Plains, Port Pirie City and Dists → Port Pirie, and two more.

Checked 2026-12-08 over all 98 Forge months (2018-07 … 2026-08): 502 of 586 council keys have every month. Of the rest:

- 19 lack only 2018-07. That month's file still used pre-2016 boundaries.
- 56 exist only in 2018-07 (pre-amalgamation councils).
- 3 exist only from 2023-07: Bayside NSW, Cootamundra-Gundagai and Darwin Waterfront Precinct.
- 6 are abolished or remote councils with gaps.

In the four months sampled (2018-07, 2020-06, 2023-07, 2026-08), every suburb row's `lga` matched a council row of the same
month by exact name, apart from 12 cross-border or remote oddities.

The page does not use the base month's suburb row. Suburb rows have month gaps (Moulden NT has none in 2020-03), and a council
changed between the two months would put two different councils into one ratio. When the latest council has no row at the base
month, the row falls back (next section).

### Thin data and the fallback

A council figure is usable when it has a median and **at least 20 sales** behind it (`sales12`). This is the repo's existing
`MIN_SALES` rule from `build-cl-region-history.mjs`. At 2026-08, 82 of 526 council house series and 255 of 518 unit series fall
below it or have no median, nearly all remote councils.

When the council figure is missing or thin at either month, the **state's capital-city series** (`level = 'capital'`, same type,
both months) is used and the row is flagged. `level = 'capital'` holds only the 8 capital cities. There is no rest-of-state
series, so a thin regional council falls back to its capital. That is a rough proxy, which is why every fallback row goes on the
desktop-valuation list.

### Flags (a row can carry several)

| Flag | When |
|---|---|
| Sold | the export's `Sold Date` is filled: not indexed |
| Register: sold | the Sold Check or IRR register says sold, but the export does not (still indexed, to be checked) |
| No price / No date | no readable purchase price / no contract or unconditional date |
| Suburb not matched | no Cotality suburb by that name in that postcode (or by name in that state when there is no postcode), and no usable `LGA` cell either |
| Check council | the export's `LGA` differs from the suburb's council, or is not a council Cotality lists in that state |
| No house/unit type | the export has a `Property Type` column and this row's cell is blank or not a house or unit: not indexed until the type is set on the page |
| Same address twice | the same number, street and suburb is on another row of the export |
| Council not found | the suburb's council has no council row in the latest month, or neither council nor capital series is usable |
| Capital fallback | thin or missing council data; the capital-city series was used |
| After latest data | the base month is not before the latest month; the value is the base |
| Before 2018-07 | no market data for the base month |
| Large move | change of ±20% or more at ±25% a year or faster, or any fall of 5% or more |
| Type inferred | house or unit came from the address, not from the export's `Property Type` column or a register |
| Register mismatch | register purchase price differs (to the dollar), or its purchase date is more than 90 days from both export dates |

**Needs a desktop valuation** = every row that could not be indexed (sold rows aside) plus every row indexed on the capital-city
fallback. Large moves, inferred types, repeated addresses, council differences and register differences are review flags, not
valuation triggers. "Flagged" in the summary
counts rows with any flag except "Type inferred".

### House or unit

The order of preference:

1. The export's `Property Type` column, when it has one: "H" / "U", or a word the IRR Calculator's `ptypeFromLabel` reads as a
   house or a unit. With that column present, a row whose cell is blank or anything else (commercial, industrial, acreage, a
   development site) is **not indexed**: the residential series does not fit it, so it goes on the desktop-valuation list. A row
   kept at its base (appraised or bought after the latest month) needs no type and is unaffected.
2. A matched register's type: IRR `ptype` H/U/D, or Sold Check `property_type` mapped by the IRR Calculator's `ptypeFromLabel`.
   A development site is read on the unit series, which is the IRR Calculator's rule.
3. Otherwise the address, by the IRR Calculator's `ptypeFromName`: "12/34 …", "U12, …", or a Unit / Apt / Apartment / Flat /
   Villa / Townhouse prefix means unit; anything else means house.

The user can flip any row in the page, and set a type on a row that has none (not set → house → unit → not set). Neither is saved.

## Two valuations, the gap and the value to publish

The research team's monthly review (set out 2026-12-08) puts two valuations on every property, ranks the properties by the
gap between them, has a person appraise by hand from the biggest gap down, and at month end publishes the manual appraisal
where there is one and the average of the two valuations everywhere else. On this page:

- **Indexed value** is the first valuation (everything above). A row bought in or after the latest market month keeps its
  purchase price, and that price is its first valuation.
- **A manual appraisal that stands** (`row.stand`: dated in or after the latest market month) is what gets published. With
  AI values in use it is no longer the base of the first valuation: kept at the appraisal the row would only be compared
  with itself, and the first appraisal log held the very figures HubSpot's manual field already had. So `compute` indexes
  such a row from its purchase (`row.pur`), and the gap is against that. When the purchase cannot be indexed (before the
  Forge's first month, no suburb, no type, no series) the row stays at the appraisal (`row.purFail`), as it does without AI
  values. Such a row is never on the desktop-valuation list. Without AI values nothing changes: the row is kept at its
  appraisal. `loadSeries` reads the purchase month of these rows on every run, so adding the AI file needs no new query.
- **AI value** is the second: an AI appraisal made outside the hub. The page runs no appraisal (the hub has no AI); it reads
  the figures from a file added with "Add AI values", or from an `AI Appraisal Value` column in the export itself. The file is
  a CSV or XLSX with a value column and a Record ID and/or address column, picked in a column step that is always shown
  (`AI_FIELDS` holds the header names it guesses from). A row is matched to the export by Record ID, else by the registers'
  address key (`addrKey`). When the file lists a property more than once, the figure with the newest date is used (the
  optional `Date of the value` column); with no date column, the first. Repeats are counted. A file figure wins over the
  export's column. The meta line says how many properties matched, how many figures are for a property not in the export,
  how many repeats were ignored and how many rows had no value; a row with no property and no value (a sheet's unused,
  pre-filled rows) is not counted. The guessed headings cover an appraisal log's own words: `Property`, `Appraised Price`,
  `Date`. Only the first sheet of a workbook is read.
- **Gap** = AI value − indexed value, in dollars and as a share of the indexed value.
- **Order** (`ranked`): once any row has an AI value the list runs from the biggest gap down, by percent (default) or by
  dollars, with "File order" as the third choice. Rows whose manual appraisal already stands come after the other gaps; rows
  with no gap keep the file's order at the end. "Download results (Excel)" follows the order on screen, so it is the review
  list.
- **Value to publish** (`publish`, labels in `PUB`):
  1. a manual appraisal dated in or after the latest market month stands as it is (`row.stand`);
  2. otherwise the average of the indexed value and the AI value, rounded to the nearest $1,000;
  3. with only one of the two, that one (an AI-only value is rounded to $1,000, and the row stays on the desktop-valuation list);
  4. a sold row, or a row with neither, has none.

  An older manual appraisal is the base of the indexed value and is averaged like any other row.
- The manual appraisal is the export's own (`Current Appraisal Value (Manual)` + `Appraisal Date (Manual)`), so it is typed
  into HubSpot and the export run again. The page takes no typed values: the upload is never saved, so a typed figure would
  be lost on reload.
- A row with no AI value, once AI values are in use, carries the chip "No AI value". It does not count as flagged.
- **The Two valuations view** (`S.view`, the View choice above the tiles, shown once any row has an AI value; the page
  stays on the indexation table until it is used). It lists only the properties that have both valuations, in the gap
  order, with the columns `Property`, `Base`, `Indexed value`, `AI value` (and its month), `Gap`, `Manual appraisal` (and
  its month) and `To publish`. A row carries a chip when a register says it is sold or its address is on the export twice.
  Its tiles (`twoStats`): both valuations, still to appraise, manual appraisal done, median gap, AI value higher, AI value
  lower. Under them, the gap in four bands (under 5%, 5% to 10%, 10% to 20%, 20% or more) and the to-publish totals. Its
  Show choice: both valuations, still to appraise, manual appraisal done. The downloads are the same in both views.

## Input

HubSpot export, CSV or XLSX (first sheet, SheetJS 0.18.5 from the CDN, as in Sold Check). Columns are matched by header name.
The ones used are `Record ID`, `Name` (the address), `Actual Purchase / Sale Price $`, `Contract Date`, `Unconditional Date`,
`Current Appraisal Value (Manual)`, `Appraisal Date (Manual)`, `LGA`, `Property Type`, `Current Appraisal Value` (shown as
"HubSpot now"), `AI Appraisal Value` (the second valuation, when the export carries it), `Sold Date` and `Advisor`. Only the first four are required; `LGA` and `Property Type` are used when present. If a needed column is not found, a mapping step lets the user pick it. The client account, rent and variance
columns are not read.

Addresses are read as `<street>, <Suburb>, <STATE or state name>, <postcode>` in any of its forms: "WA 6169", "Victoria",
"Western Australia", "6169 WA", or no commas at all. With no commas, the longest Cotality suburb in that postcode that the
address ends with is taken. The state can come from the postcode. NT postcodes are held in the Forge without the leading zero.
Dates are Australian day-first or ISO, optionally with a time.

## Registers

The registers are read with the signed-in user's own session; RLS decides what comes back:

- `sold_check_properties`: any signed-in user.
- `irr_book`: dev/admin or the `irr-calculator` group (mig 136).

An empty or refused register is said on screen ("nothing readable with your sign-in" or "could not be read") and the rows are
not checked against it. Addresses are matched with a loose key: unit/number, street name and suburb, with street types, states,
postcodes and punctuation dropped.

## Privacy

The uploaded file, and the AI values file, live in the tab's memory only. Nothing from them is saved to Supabase, localStorage, sessionStorage, telemetry
or logs, and a reload clears it. The page writes nothing to the database. Its only filters are postcodes, or a suburb name when
an address has no postcode, used to read market data. The council list for the `LGA` column is read whole (by level and month),
so no council name from the file is sent. QA asserts all of this: storage writes, console and every query were
checked for file content. The desktop-valuation workbook is built in the browser too: the only request it adds is the ExcelJS
script itself (no referrer, nothing from the file).

## Output

- **Download CSV for HubSpot** (`portfolio-indexation-hubspot-as-at-YYYY-MM.csv`, every row, always in the file's order).
  Columns: `Record ID`, `Name`, `Value To Publish` (the column to import; blank for a sold row or a row with no value),
  `Value Source` (`Manual appraisal`, `Average of the indexed value and the AI value`, `Indexed value (no AI value)` or
  `AI value (not indexed)`), `Indexed Value` (blank when not indexed), `AI Value`, `Gap`, `Gap %`, `Result`, `Market Data As At`, `Base Value`, `Base Source`, `Base Date`,
  `Base Month`, `Property Type`, `Type Source`, `Council`, `Council Source`, `Series Used`, `Median At Base Month`, `Median At Latest Month`,
  `Index Ratio`, `Change %`, `Previous HubSpot Value`, `Needs Desktop Valuation`, `Flags`, `Advisor`. Dates are ISO. The file
  is UTF-8 with a BOM, and text cells starting with `= + - @` are prefixed with `'`.
- **Download desktop valuations** (`portfolio-indexation-desktop-valuations-as-at-YYYY-MM.xlsx`, only the rows that need
  one). A person reads this list, so it is a formatted workbook, not a CSV: a CSV opened in a spreadsheet showed cut-off
  columns, bare numbers and long record IDs in scientific notation. One sheet, built in the browser with ExcelJS 4.4.0 (the
  Data Extractor's loader, hash-pinned, fetched on the first download):
  - logo, title, and one line with the row count, the market-data month and the download date; then the table;
  - columns `Record ID`, `Property`, `Council`, `Type`, `Why it needs a valuation`, `Base value`, `Base from`, `Base date`,
    `Indexed value (capital-city series)`, `Change`, `HubSpot value now`, `Notes`, `Advisor`. A column no listed row fills
    (all but the first two, `Type`, the reason and the three base columns) is left out;
  - money is a number shown as `$#,##0`, the change as `+0.0%`, the base date a real date shown as `d mmm yyyy`. A record ID
    of plain digits is a whole number shown in full (its column widens to fit the longest), any other ID stays text;
  - `Type` is House or Unit, or for a row with no house/unit type the export's own word (blank = "Not set"). `Notes` is the
    row's flags one a line, less the ones that only say the reason again (type inferred, no house/unit type, before 2018-07);
  - Arial, a Dark Teal heading row, Light Gray rules, no gridlines; the heading row and first two columns frozen; text
    columns wrap and each row's height is measured from its text, so nothing is cut off; prints landscape, one page wide.

  Left out against the CSV: `Market Data As At` (in the title line), `Base Month`, `Type Source`, `Council Source`,
  `Series Used` (in the reason), both medians, `Index Ratio` and `Needs Desktop Valuation` (always yes on this list). The
  HubSpot CSV still carries all of them.
- **Download results (Excel)** (`portfolio-indexation-results-as-at-YYYY-MM.xlsx`, every row): the same workbook look for
  the whole run, for reading and checking before the import. Its title line carries the on-screen totals (properties,
  indexed, kept at base, sold, not indexed). Columns as the desktop list, with `Result` (the CSV's `Result` text) in place of
  the reason and `Indexed value` (bold) in place of the capital-city one; `Notes` also drops the flag that only repeats
  "after the latest data". It is not the import file: HubSpot's import wants one sheet with the headings in row 1, and this
  sheet opens with a logo and title. The CSV stays the file to import. Once any row has an AI value it gains `AI value`,
  `Gap`, `Value to publish` (bold) and `Value source` after `Change`, its rows follow the Order on screen, and its footnote
  states the gap and publish rules. The desktop-valuation list gains `AI value` where a listed row has one.

## What pp-os needs to port it

- A read of `forge_cl_suburbs` with the same narrow queries:
  - suburb rows at the latest month by state + postcode list (or name);
  - council names and states at the latest month (only when the export has an `LGA` column);
  - council rows by state + month list + `name ilike` on the council's longest word, with only `metrics->med12` and
    `metrics->sales12` selected, normalised locally;
  - capital rows by state + month list.

  Never select whole `metrics` for many rows; a big-JSON-per-row query filled the DB disk once.
- Read access to the two registers under the user's own RLS, or the same "could not be read" handling.
- `canonLga` + `LGA_ALIAS` kept identical to the hub copies (data-extractor, build scripts). `ptypeFromName` / `ptypeFromLabel`
  kept identical to the IRR Calculator.
- In-browser file parsing (CSV + XLSX) with no upload, no storage and no logging of rows.
- The second valuation: `AI_FIELDS`, `readAiFile` / `buildAi` / `attachAi` (the file, its column step, matching by Record ID
  then address key, the newest dated figure), `compute` (the purchase base of a row whose manual appraisal stands),
  `publish` + `PUB` (the value to publish and its source), `ranked` (the gap order) and the Two valuations view (`twoStats`,
  `twoHtml`). In the OS the manual appraisal and the AI value could be stored fields instead of an upload; the rules stay
  the same.
- The two workbooks: `XC` and `XL` (headings, widths, formats, which columns are optional, title and footnote of each),
  `listWorkbook` and `dvLines` (row height from measured text). Use the workbook writer of the pp-os Data Extractor port if it has one.
- The constants: `MIN_SALES = 20`, `BIG_MOVE = 0.20`, `BIG_MOVE_PA = 0.25`, `BIG_FALL = 0.05`, `DATE_SLACK_DAYS = 90`,
  `FIRST_MONTH = '2018-07'`.
- A registry entry in the Vault (Advisory) section; access by group tick.

## Checks (hub, in `scratch/portfolio-indexation/`)

- `build-fixture.mjs`: Forge market rows for the test postcodes saved to `fixture.json` (read-only SELECTs).
- `page-check.mjs` drives the real page headlessly with a stand-in `window.sb` over the fixture and synthetic registers. It
  covers upload (CSV, then XLSX with a renamed column through the mapping step), the table, the explain drawer, a type flip,
  filters, both downloads, an unreadable register, privacy assertions, reload, screenshots (dark and light, 1440 and 400 wide)
  and page errors. A third run uploads an export with `LGA` and `Property Type` columns: council from the column, state from
  the council, a misspelt and a disagreeing `LGA`, a blank and a non-residential type, setting a type by hand, repeated addresses.
  The desktop-valuation workbook is opened by two libraries (SheetJS for values and number formats, ExcelJS for fonts, fills,
  widths and the frozen heading) in runs 1 and 3, and in a fourth run of awkward cells: 12- and 14-digit record IDs, IDs with
  letters or a leading zero, long and all-capitals addresses, a long type, a name that starts with `=`. The all-rows workbook
  is compared with the HubSpot CSV cell by cell on every row (indexed value, base value, result, base date, HubSpot value,
  change). A fifth run adds a synthetic AI values file: the column step, matching by Record ID and by address, a repeat, a
  figure for a property not in the export, a row with no value, the average and its rounding, a standing manual appraisal,
  AI-only and indexed-only rows, a sold row, the three Orders, the results workbook in the order on screen, the explain
  drawer, privacy, a second export keeping the AI values and Clear dropping them. Its expected figures are worked out in
  the check from the CSV's `Indexed Value` and the AI file, not from the page's publish code. A sixth run reads the AI value
  from a column of the export (dark 1440 and light 400), then adds the file to show the file wins. A seventh run adds a
  synthetic workbook laid out like an appraisal log (no Record ID, `Appraised Price`, real date cells, a property listed
  twice, unused rows, a second sheet): the column step, the newest figure, a standing manual appraisal that holds the
  log's own figure (first valuation from the purchase, worked out in the check from the fixture), one whose purchase
  cannot be indexed, and the Two valuations view (columns, order, tiles and bands counted from the CSV, its Show choice,
  the explain drawer, privacy, back to the indexation table, Clear; dark 1440 and light 400).
- `real-run.mjs <export> --ai <file>` adds a real AI values file on top and prints the same kind of totals for it: matched
  and unmatched counts, the tiles and bands of the Two valuations view, how many standing appraisals were indexed from the
  purchase, and the spread of the gap. Totals only, in memory.
- `render-dv.mjs <file.xlsx> <out.png>` draws a workbook from the widths, heights, fonts and formats the file stores and
  reports every cell whose text does not fit its box. No spreadsheet program is installed on the build machine, so this is
  the stand-in for opening the file.
- `check-numbers.mjs` is the independent calculation, straight from the database. It resolves the council another way (the
  suburb row's own council each month), shares no code with the page, and compares every synthetic row with the page's CSV.
- `real-fixture.mjs` + `real-run.mjs` run the real page on a real export held on the machine, with market data for every
  state, and print totals only (no row, address, record ID or single value); the client registers are not read. The run ends
  with an independent recalculation of every row from the export's own columns.

## Changelog

- 2026-12-08 — built (Van's decision of the same day: the hub indexes, HubSpot supplies the list and takes the results). Vault
  card + search entry + registry key `portfolio-indexation` (Van ticks it into groups). QA on synthetic rows only: 28 page checks
  pass, and the independent check matches 24/24. Among them: a Darwin house bought Jan 2026 gets +12.7% to Aug 2026, and a
  Palmerston base in "Palmerston (C)" Mar 2020 is matched to "Palmerston" in Aug 2026.
- 2026-12-08 — adjusted after the first real list was run through it. The list carries its own `LGA` and `Property Type`
  columns, about one address in twenty has no commas or no postcode, and some rows are not houses or units at all. So: the
  council now comes from the `LGA` column first; the type from the `Property Type` column first, and a row with no house/unit
  type there is no longer indexed on a residential series; a repeated address is flagged; "Large move" moved from 15% to 25% a
  year (it had flagged most rows in a rising market) and falls are flagged from 5%; the CSV gained `Council Source`. QA: 53
  page checks pass, the independent check matches 37/37, and on the real list an independent recalculation gave the page's
  answer on every row.
- 2026-12-08 — "Download desktop valuations" now gives a formatted workbook instead of a CSV (Van: the CSV looked rough when
  opened, and its numbers were not formatted). Money, dates and record IDs are real numbers with formats, columns are sized
  and wrap, and the columns a valuer does not need are left out (see Output). The HubSpot CSV is unchanged. QA: 80 page
  checks pass, the independent check still matches 37/37, the drawing check finds no cut-off cell in three synthetic
  workbooks, and on the real list (totals only, in memory) every listed ID, dollar value and date is stored as a number with
  its format and no cell is cut off.
- 2026-12-08 — added "Download results (Excel)": every row in the same formatted workbook (Van asked for the HubSpot
  download to look the same). It is a third download, not a replacement: the import needs the headings in row 1 of a plain
  file, so the CSV is unchanged. QA: 90 page checks pass (the workbook equals the CSV on every row), the independent check
  still matches 37/37, no cut-off cell in six synthetic workbooks, and on the real list (totals only, in memory) the
  workbook's indexed value is the page's on every row.
- 2026-12-09 — the research team's monthly review, set out the day before: two valuations a property, ranked by the gap, a
  manual appraisal from the top down, and the manual appraisal or else the average published. The page now reads the AI
  appraisal's figures (a file added with "Add AI values", or an `AI Appraisal Value` column in the export; it runs no
  appraisal itself), shows `AI value`, `Gap` and `To publish` beside the indexed value, orders the list from the biggest gap
  down, and writes `Value To Publish` and `Value Source` first in the HubSpot CSV. A manual appraisal dated in or after the
  latest market month stands as it is. See "Two valuations, the gap and the value to publish". QA: the new checks failed on
  the page as it was (7 failures), then 128 page checks pass; the independent check still matches 37/37; on the real list
  (totals only, in memory; it has no AI values) the independent recalculation still gives the page's answer on every row.
- 2026-12-09 — fitted to the first appraisal log, and a view for the review. The log has no Record ID, its value sits
  under `Appraised Price`, it lists a property more than once, most of its rows are unused, and its figures were already
  in HubSpot's manual field. So: `Appraised Price` and `Date` are guessed in the column step; the newest dated figure is
  used; unused rows are not counted; and with AI values in use a manual appraisal that stands is still what is published,
  but the first valuation is indexed from the purchase, so the gap compares two separate figures. New "Two valuations"
  view: the properties that have both, biggest gap first, with the manual appraisal and the value to publish, tiles and
  gap bands. QA: 5 checks failed on the page as it was, then 153 page checks pass; the independent check still matches
  37/37; on the real list the recalculation without AI values is unchanged on every row, and a real log was run through
  the page in memory (totals only).
