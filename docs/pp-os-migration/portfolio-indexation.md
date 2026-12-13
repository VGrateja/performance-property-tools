# Portfolio Indexation — feature note for the pp-os port

The hub's Portfolio Indexation (`tools/portfolio-indexation.html`, Vault section, built 2026-12-08) re-values every client
property for the January portfolio reviews. Someone uploads the HubSpot export. The page indexes each property from its purchase
price by the move in its council's Cotality 12-month median sale price since then. With AI appraisal figures it puts each one
through two checks (the Annual Vals meeting of 9 December 2026) and works out the value to publish. It shows how every figure
was worked out and writes a CSV, keyed on Record ID, for import back into HubSpot.

Why it exists. Van, 2026-12-08: the hub does the indexation; HubSpot supplies the list and receives the results. Indexing a
value month by month from the previous month's figure loses or doubles growth when a month is skipped or re-run, compounds
rounding (growth under $500 a month vanishes), applies market moves from before the purchase, and leaves no way to show how a
value was reached. This page works each value out from its base in one step and shows the working.

| What | Path |
|---|---|
| The tool (all client code, one file) | `tools/portfolio-indexation.html` |
| Market data | `public.forge_cl_suburbs` (migration `083_forge_cl_suburbs.sql`), read only |
| Council history before July 2018 | `public.forge_cotality`, row `id = 'cl_lga_history'` (one row, loaded outside this repo), read only |
| Registers it cross-checks | `public.sold_check_properties` (mig 126), `public.irr_book` (mig 131 / 136), read only |
| Registry / hub entries | `shared/tool-registry.js` key `portfolio-indexation` (sec `vault`); `index.html` Vault card + search entry |
| QA scripts (gitignored) | `scratch/portfolio-indexation/` (`page-check.mjs`, `check-numbers.mjs`, `synthetic.mjs`, `build-fixture.mjs`, `real-run.mjs`) |

No migration, no table, no write. The page only reads.

## Method

**Indexed value = base value × med12(council, type, latest month) ÷ med12(council, type, base month)**, rounded once to the
nearest $1,000. It is worked out again from the base on every run, with no chaining.

- **med12** = Cotality's 12-month median sale price (`metrics->med12`), council level (`level = 'lga'`), houses (`ptype 'H'`)
  or units (`'U'`).
- **Latest month** = the newest council month in the Forge (`max(month)` where `level = 'lga'`). Every value is labelled "as at
  <Mon YYYY> market data", and the CSV carries the month-end date (`Market Data As At`, e.g. `2026-08-31`).
- **Base** = the purchase price at the contract-date month. When there is no contract date, the unconditional date is used. It
  is the only base (9 December 2026): a manual appraisal or valuation is never indexed. A row with no usable purchase price or
  date is not indexed ("no purchase price" / "no purchase date").
- **Bought in or after the latest month**: not indexed. The value is the purchase price, flagged "bought after the latest market
  data".
- **Before 2018-07** (the Forge's first council month): the base month's median comes from the council history (next section).
  The latest month's median is still the Forge's, with its 20-sales rule.

### Before July 2018: the council history

The Forge has no council data before July 2018. One row holds a monthly council history for January 2010 to June 2018, built
outside this repo from the CoreLogic CSTDAT4294 council file (the data is licensed and this repo is public, so none of it is
committed, and the synthetic test row is made up):

```
forge_cotality  id = 'cl_lga_history'  data =
{ "built": "2026-12-10", "source": "CoreLogic CSTDAT4294 council history", "first": "2010-01", "last": "2018-06",
  "minSales": 20, "link": "2018-08",
  "states": { "QLD": [ { "n": "Brisbane", "t": "H", "from": "2010-01", "k": 1.012, "m": [541000, 540000, null, …] }, … ], … } }
```

`n` is the council as the history spells it, `t` house or unit, `m[i]` the 12-month median for month `from` + i. The history
keeps only medians resting on `minSales` (20) or more sales and stores null for the rest; it carries no sales counts. Each
series is scaled by `k` so that it meets the Forge's series at `link` (August 2018): the two sources do not count the same
sales, so growth before the join comes from the history and growth after it from the Forge. `m` is already scaled: the page
uses it as stored and never multiplies by `k` again; `k` is shown only to say what was done. A council with no June 2018
history median or no August 2018 Forge median has no linked history, so it is not in the row.

How the page reads it (`loadHistory`): lazily, once per run, only when some row that is not sold has a purchase month before
July 2018, and only the states those rows need, with a json path select and aliases, never the whole `data` value:

```
sb.from('forge_cotality').select('first:data->first,last:data->last,minSales:data->minSales,link:data->link,VIC:data->states->VIC')
  .eq('id', 'cl_lga_history').maybeSingle()
```

Each series is mapped to the page's own `councilKey(state, n)` and the needed months go into the same lookup the Forge rows use
(`S.forge.lga`), marked `hist` with its `k`. A history median is usable when it is above zero. There is **no capital-city
fallback before July 2018**: no usable history median means "not indexed: no market series". A purchase month before the
history's `first` is not indexed ("bought before Jan 2010, where the council history starts"); a history that could not be read
or is not loaded leaves the row not indexed with a flag that says which. A row indexed this way carries the chip "Pre-2018
history" (info, not counted as flagged), whose sentence names the base month's median, the history, its 20-sales rule and the
`k` scaling at August 2018; the meta line shows the history's span, and the explain drawer's series table shows the history row
for the base month.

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
| After latest data | the base month is not before the latest month; the value is the purchase price |
| Before 2018-07 | bought before July 2018 and the council history is not loaded, could not be read, or starts after the purchase month |
| Pre-2018 history | the base month's median is from the council history (info; does not count as flagged) |
| Large move | change of ±20% or more at ±25% a year or faster, or any fall of 5% or more |
| Type inferred | house or unit came from the address, not from the export's `Property Type` column or a register |
| Register mismatch | register purchase price differs (to the dollar), or its purchase date is more than 90 days from both export dates |
| Stage 1 / Stage 2 / Cannot be checked / No AI value | the review's result, with a sentence that states the figures (see below); none counts as flagged |

**Needs a desktop valuation** = every row that could not be indexed (sold rows aside) plus every row indexed on the capital-city
fallback, less the rows whose manual valuation is done. Large moves, inferred types, repeated addresses, council differences and
register differences are review flags, not valuation triggers. "Flagged" in the summary counts rows with any flag except "Type
inferred", "Pre-2018 history" and the review's own results.

### House or unit

The order of preference:

1. The export's `Property Type` column, when it has one: "H" / "U", or a word the IRR Calculator's `ptypeFromLabel` reads as a
   house or a unit. With that column present, a row whose cell is blank or anything else (commercial, industrial, acreage, a
   development site) is **not indexed**: the residential series does not fit it, so it goes on the desktop-valuation list.
2. A matched register's type: IRR `ptype` H/U/D, or Sold Check `property_type` mapped by the IRR Calculator's `ptypeFromLabel`.
   A development site is read on the unit series, which is the IRR Calculator's rule.
3. Otherwise the address, by the IRR Calculator's `ptypeFromName`: "12/34 …", "U12, …", or a Unit / Apt / Apartment / Flat /
   Villa / Townhouse prefix means unit; anything else means house.

The user can flip any row in the page, and set a type on a row that has none (not set → house → unit → not set). Neither is saved.

## The two checks and the value to publish

The Annual Vals meeting of 9 December 2026 replaced the earlier rule (publish a standing manual appraisal, else the average of the
indexed value and the AI value). On this page:

- **Indexed value** (everything above), always from the purchase. A row bought in or after the latest market month keeps its
  purchase price, and that is its indexed value.
- **AI value**: an AI appraisal made outside the hub. The page runs no appraisal (the hub has no AI); it reads figures made
  elsewhere, first that applies: a file added on the AI valuations card; the export's `AI Appraisal Value` column; HubSpot's
  manual appraisal column (`Current Appraisal Value (Manual)` + `Appraisal Date (Manual)`), which the meeting established
  holds AI figures. Its date is optional there.
- **HubSpot's manual appraisal column** (`S.rules.manIs`): a two-button control "HubSpot's manual appraisal column holds" →
  "AI figures" (default) | "Manual valuations", shown whenever any export row has a figure in that column. Read as manual
  valuations, a figure counts only when it is current: a readable date in or after the latest market month (`S.latest`). An
  older or undated one is not used, and the row's notes say so.
- **Manual valuations file** (added on the Manual valuations card): read by the same loader, column step and matching as the AI file
  (`readValFile(file, kind)`, `valFields(kind)`, `buildVals`, `attachVals`): Record ID, else address key; the newest dated
  figure when a property is listed twice. A file figure counts when it is undated or current, and wins over the export's
  column. The meta line counts matched, current, dated before the latest month (not used), not in the export, repeats.
  A current manual valuation is `row.man = { value, date, by }`.
- **Gap** = AI value − indexed value (`gap`), and as a share of the indexed value (`gapPct`).
- **The review** (`review(row)`, after `indexRow` in `compute`), for every row that is not sold:
  - Stage 1 (needs an AI value and a price): AI value ÷ price (`aiPct`) must be from `S.rules.s1lo` (80%) to `s1hi`
    (200%). Exactly on an edge passes.
  - Stage 2 (needs an AI value and an indexed value): |gapPct| must be at most `S.rules.s2` (5%). Exactly 5% passes. (The page
    compares with a 1e-9 allowance so that floating point never fails an exact edge.)
  - Status `res.rev`, first that applies (labels in `REV`):
    1. `man` "Manual valuation done": a current manual valuation; published as it is (source "Manual valuation").
    2. `noai` "No AI value": the indexed value is published, if any (source "Indexed value (no AI value)").
    3. `s1` "Stage 1: outside the price range": nothing published.
    4. `nocheck` "Cannot be checked": an AI value but no price or no indexed value; nothing published.
    5. `s2` "Stage 2: over the gap to the index": nothing published.
    6. `pass` "Passed both checks": published by `S.rules.pass`: `ai` (default) the AI value rounded to the nearest
       $1,000; `avg` the average of the two, rounded to $1,000; `idx` the indexed value. The source names the choice and
       "(passed both checks)" (`PUB`).
  - `s1`, `s2` and `nocheck` mean "needs a manual valuation". Each carries a flag whose sentence states the figures, e.g.
    "AI value $497,000 is 39.76% of the $1,250,000 paid: outside 80% to 200%".
  - With no AI value anywhere (`S.aiOn` false) the page only indexes: no review columns, the indexed value is published (a
    current manual valuation is still published as it is).
- **Controls** (shown once there are AI values): three number boxes written as a sentence ("Stage 1: AI value from [80]% to
  [200]% of the price paid · Stage 2: within [5]% of the indexed value") and a select "When both pass, publish" → "AI value" |
  "Average of the two" | "Indexed value". Every change recounts at once from memory (`recount`), with no read and no reload.
  Nonsense (low outside 1–100, high outside 100–1000, gap outside 0–100, not a number) restores the box and shows a toast.
- **Order** (`ranked`): the biggest gap first, by percent (default) or dollars, or "File order". Rows whose manual valuation is
  done come after the other gaps; rows with no gap keep the file's order at the end.
- **Indexation view** with AI values: `AI value`, `Gap` and `To publish` columns, the status chip under the publish cell, and
  two lines under the tiles counting each status and each publish source.
- **Checks view** (`S.view = 'chk'`, the View choice): every row with an AI value that is not sold (a stage 1 failure may have
  no indexed value). Columns `Property`, `Price paid` (and the purchase month), `Indexed value`, `AI value`, `AI ÷ price`,
  `Gap to the index`, `Manual valuation`, `Check`, `To publish`. Tiles (`chkStats`): AI values, Stage 1, Stage 2, Cannot be
  checked (only when not zero), Passed both checks, Manual valuation done, Median gap, As at market data; the gap in four bands
  and the to-publish line under them. Its Show choice (`S.chk`): All, Stage 1 (with the rows that cannot be checked), Stage 2,
  Passed both, Manual valuation done.
- The page takes no typed values: the upload is never saved, so a typed figure would be lost on reload. Manual valuations
  come from the export or the manual valuations file.

## Input

HubSpot export, CSV or XLSX (first sheet, SheetJS 0.18.5 from the CDN, as in Sold Check). Columns are matched by header name.
The ones used are `Record ID`, `Name` (the address), `Actual Purchase / Sale Price $`, `Contract Date`, `Unconditional Date`,
`Current Appraisal Value (Manual)`, `Appraisal Date (Manual)`, `LGA`, `Property Type`, `Current Appraisal Value` (shown as
"HubSpot now"), `AI Appraisal Value` (an AI value, when the export carries it), `Sold Date` and `Advisor`. Only the first four are required; `LGA` and `Property Type` are used when present. If a needed column is not found, a mapping step lets the user pick it. The client account, rent and variance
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

The uploaded file, the AI values file and the manual valuations file live in the tab's memory only. Nothing from them is saved to Supabase, localStorage, sessionStorage, telemetry
or logs, and a reload clears it. The page writes nothing to the database. Its only filters are postcodes, or a suburb name when
an address has no postcode, used to read market data. The council list for the `LGA` column is read whole (by level and month),
so no council name from the file is sent. QA asserts all of this: storage writes, console and every query were
checked for file content. The desktop-valuation workbook is built in the browser too: the only request it adds is the ExcelJS
script itself (no referrer, nothing from the file).

## Output

- **Download CSV for HubSpot** (`portfolio-indexation-hubspot-as-at-YYYY-MM.csv`, every row, always in the file's order).
  Columns: `Record ID`, `Name`, `Value To Publish` (the column to import; blank for a sold row or a row with no value),
  `Value Source` (`Manual valuation`, `AI value (passed both checks)`, `Average of the indexed value and the AI value (passed
  both checks)`, `Indexed value (passed both checks)` or `Indexed value (no AI value)`; blank, with a blank value, on a row
  that fails a check or cannot be checked), `Indexed Value` (blank when not indexed), `AI Value`, `Gap`, `Gap %`, `Check`
  (the status label), `AI Value % Of Price`, `Result`, `Market Data As At`, `Base Value`, `Base Source`, `Base Date`,
  `Base Month`, `Property Type`, `Type Source`, `Council`, `Council Source`, `Series Used`, `Median At Base Month`, `Median At Latest Month`,
  `Index Ratio`, `Change %`, `Previous HubSpot Value`, `Needs Desktop Valuation`, `Flags`, `Advisor`. Dates are ISO. The file
  is UTF-8 with a BOM, and text cells starting with `= + - @` are prefixed with `'`.
- **Needs a desktop valuation → Download list** (`portfolio-indexation-desktop-valuations-as-at-YYYY-MM.xlsx`, only the rows that need
  one, less those whose manual valuation is done). A person reads this list, so it is a formatted workbook, not a CSV: a CSV opened in a spreadsheet showed cut-off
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
- **Download everything (Excel)** (`portfolio-indexation-results-as-at-YYYY-MM.xlsx`, every row): the same workbook look for
  the whole run, for reading and checking before the import. Its title line carries the on-screen totals (properties,
  indexed, kept at base, sold, not indexed). Columns as the desktop list, with `Result` (the CSV's `Result` text) in place of
  the reason and `Indexed value` (bold) in place of the capital-city one; `Notes` also drops the flag that only repeats
  "after the latest data". It is not the import file: HubSpot's import wants one sheet with the headings in row 1, and this
  sheet opens with a logo and title. The CSV stays the file to import. Once any row has an AI value it gains `AI value`,
  `Gap`, `Check`, `Value to publish` (bold) and `Value source` after `Change`, its rows follow the Order on screen, and its
  footnote states the two checks with the thresholds in use and the publish choice. The desktop-valuation list gains
  `AI value` where a listed row has one.
- **Needs a manual valuation → Download list** (`portfolio-indexation-manual-valuations-as-at-YYYY-MM.xlsx`, shown once there are AI
  values): the rows with status `s1`, `s2` or `nocheck`, stage 1 failures first, then by the size of the gap (rows with no
  gap after), then the file's order (`mvOrder`). Columns `Record ID`, `Property`, `Council`, `Type`, `Check`, `Why` (the flag
  sentence), `Price paid`, `Purchase date`, `AI value`, `AI ÷ price` (`0.0%`), `Indexed value`, `Gap`, `HubSpot value now`,
  `Notes`, `Advisor`; optional columns no row fills are left out; the same look as the desktop list (`listWorkbook`, `XC`).

## The screen (redesign, 2026-12-13)

Screen only: nothing calculated or exported changed. Top to bottom:

- **Header** of one sentence, then a strip of small pills for the market data month, the council history, the Sold Check
  register and the IRR register (`#piMeta`, `renderMeta`).
- **Three step cards** (`#piSteps`, `renderSteps` / `renderValStep`), always on screen, each a drop target, each with a
  `data-state` of `empty`, `locked`, `export`, `busy` or `loaded`: 1 HubSpot export (needed; the drop zone, then the file
  name, "N properties · N indexed · N could not be indexed", Replace file / Columns / Clear); 2 AI valuations and 3 Manual
  valuations (optional; locked until the export is in; then "Add file", or the file name, "N of M properties in the file
  matched the export", what did not apply, which columns were read, and Change columns / Replace / Remove). With no AI file
  the AI card says how many figures were read from the export's own columns, and holds the switch for HubSpot's manual
  appraisal column ("These figures are: AI figures | Manual valuations").
- **A value file is used at once** when exactly one of its columns is named like the value (`VAL_KIND[kind].alt`) and a
  Record ID or address column is found; otherwise the column step opens ("Which column holds the AI value?", with Cancel).
  After a file is used (`applyVals`) the table switches to the Checks tab when any row has an AI value, and a banner
  (`#piDone`, `showDone`) says in words how many of the file's properties matched and what became of them, or, when none
  matched, explains matching and offers Change columns. Remove (`removeVals`) drops the file and recounts.
- **What to do next** (`#piNext`, `renderNext`): Ready for HubSpot (`pub != null`; Download CSV for HubSpot), Needs a manual
  valuation (`rev` in `NEEDS_MAN`, only once AI values are in use; Download list), Needs a desktop valuation (`needsDv`;
  Download list), Flagged for a look (`REVIEW`; Show). Not a partition. Clicking a card shows exactly its rows (new filters:
  Indexation "Ready to publish", Checks "Needs a manual valuation").
- **Rules** folded into one panel (`#piRules`) whose summary is a sentence built from the boxes; then the Indexation / Checks
  tabs, a quieter Breakdown (the tiles and totals lines), one toolbar (Show, Order, Search, Download everything (Excel)),
  the table, and "How the values are worked out" as a folded definition list (`#piNote`).

pp-os: port the layout as is; the ids the checks use are listed in `scratch/portfolio-indexation/page-check.mjs` (search
"redesign"). Pictures: `scratch/portfolio-indexation/redesign/` (gitignored).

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
- The value files and the review: `VAL_KIND`, `valFields`, `readValFile` / `buildVals` / `attachVals` (both files, their column
  step, matching by Record ID then address key, the newest dated figure, the manual column read by `S.rules.manIs`), `review`
  + `REV` + `PUB` (the two checks, the status and the value to publish), `S.rules` and `recount`, `ranked` (the gap order)
  and the Checks view (`chkStats`, `chkHtml`). In the OS the manual valuation and the AI value could be stored fields instead
  of uploads; the rules stay the same.
- The council history read (`loadHistory`: path select with aliases, only the states needed, `maybeSingle`) and the
  `hist` handling in `indexRow` and `usable`.
- The three workbooks: `XC` and `XL` (headings, widths, formats, which columns are optional, title and footnote of each),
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
  change). Runs 1, 3, 5 and 7 switch HubSpot's manual appraisal column to "Manual valuations" after the default reading is
  checked, so they keep testing indexation alone and the AI file on its own. A fifth run adds a synthetic AI values file: the column step, matching by Record ID and by address, a repeat, a
  figure for a property not in the export, a row with no value, the checks and the publish choice, a current manual valuation,
  rows that cannot be checked, indexed-only rows, a sold row, the three Orders, the results workbook in the order on screen, the explain
  drawer, privacy, a second export keeping the AI values and Clear dropping them. Its expected figures are worked out in
  the check from the CSV's `Indexed Value` and the AI file, not from the page's publish code. A sixth run reads the AI value
  from a column of the export (dark 1440 and light 400), then adds the file to show the file wins. A seventh run adds a
  synthetic workbook laid out like an appraisal log (no Record ID, `Appraised Price`, real date cells, a property listed
  twice, unused rows, a second sheet): the column step, the newest figure, a current manual valuation that holds the
  log's own figure (indexed value from the purchase, worked out in the check from the fixture), one whose purchase
  cannot be indexed, and the Checks view (columns, order, tiles and bands counted from the CSV, its Show choice,
  the explain drawer, privacy, back to the indexation table, Clear; dark 1440 and light 400). An eighth run covers the
  two checks on made-up rows: stage 1 low and high, exactly 80% and 200%, stage 2 at exactly ±5% and at 5.01%, no price,
  no indexed value, each status and its value under each publish choice (worked out in the check in whole-number
  arithmetic), the thresholds changed in the boxes and nonsense refused, the manual column read both ways, the manual
  valuations file (by Record ID and by address, the newest of two, an older one not used), the Checks view, the three
  downloads and the manual valuation workbook's rows and order. A ninth run adds a synthetic `cl_lga_history` row (with
  `k` and `link`) to the stand-in: a 2016 purchase indexed from it (and `k` not applied twice), the path select of only the
  states needed, a purchase before the history's first month, a month with no history median (no capital fallback), the
  chip, the meta line and the drawer's history row; a further run has the history unreadable.
- `real-run.mjs <export> [--ai <file>] [--history <file.json>]` runs a real export (and optionally a real AI file and the
  real history row, held outside the repo) and prints totals only: rows by check status and by publish source, stage 1
  low/high counts, rows indexed from the history, and count plus median change by purchase year (a median only where 5 or
  more rows are indexed).
- `render-dv.mjs <file.xlsx> <out.png>` draws a workbook from the widths, heights, fonts and formats the file stores and
  reports every cell whose text does not fit its box. No spreadsheet program is installed on the build machine, so this is
  the stand-in for opening the file.
- `check-numbers.mjs` is the independent calculation, from `fixture.json` (the Forge rows the stand-in serves; no database,
  no CLI) and the synthetic history row. It resolves the council its own way, shares no code with the page, and compares
  every synthetic row with the page's CSV, the history rows (the stored median used as is), and set 8's checks worked out
  in whole numbers.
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
- 2026-12-10 — the Annual Vals meeting of 9 December 2026 replaced the earlier rule (a standing manual appraisal, else the
  average of the two valuations). HubSpot's manual appraisal column holds AI figures unless switched; the purchase is the only
  base; two checks (AI value 80% to 200% of the price paid, then within 5% of the indexed value) decide what is published,
  and a row that fails either needs a manual valuation; new "Add manual valuations" file, Checks view, live thresholds and
  publish choice, "Download manual valuation list"; purchases before July 2018 are indexed from the council history row.
  QA: 64 new checks failed on the page as it was, then 231 page checks pass; the independent check matches 62/62.
- 2026-12-13 — the screen redesigned (staff found the second file confusing): three step cards, a value file used at once
  when its columns are clear, a result banner, the switch to the Checks tab, "What to do next" cards, rules folded into one
  sentence. See "The screen". No calculation or export changed. QA: 28 new checks failed on the page as it was, then 258
  page checks pass; the independent check still matches 62/62.
