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

The council is the suburb's council (`lga` on the suburb row) in the latest month. Its series in any month is the council row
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
| Suburb not matched | no Cotality suburb by that name in that postcode (or by name in that state when there is no postcode) |
| Council not found | the suburb's council has no council row in the latest month, or neither council nor capital series is usable |
| Capital fallback | thin or missing council data; the capital-city series was used |
| After latest data | the base month is not before the latest month; the value is the base |
| Before 2018-07 | no market data for the base month |
| Large move | change of ±20% or more at ±15% a year or faster, or any fall of 10% or more |
| Type inferred | house or unit came from the address, not from a register |
| Register mismatch | register purchase price differs (to the dollar), or its purchase date is more than 90 days from both export dates |

**Needs a desktop valuation** = every row that could not be indexed (sold rows aside) plus every row indexed on the capital-city
fallback. Large moves, inferred types and register differences are review flags, not valuation triggers. "Flagged" in the summary
counts rows with any flag except "Type inferred".

### House or unit

There is no type column in the export. The order of preference:

1. A matched register's type: IRR `ptype` H/U/D, or Sold Check `property_type` mapped by the IRR Calculator's `ptypeFromLabel`.
   A development site is read on the unit series, which is the IRR Calculator's rule.
2. Otherwise the address, by the IRR Calculator's `ptypeFromName`: "12/34 …", "U12, …", or a Unit / Apt / Apartment / Flat /
   Villa / Townhouse prefix means unit; anything else means house.

The user can flip any row in the page. The flip is not saved.

## Input

HubSpot export, CSV or XLSX (first sheet, SheetJS 0.18.5 from the CDN, as in Sold Check). Columns are matched by header name.
The ones used are `Record ID`, `Name` (the address), `Actual Purchase / Sale Price $`, `Contract Date`, `Unconditional Date`,
`Current Appraisal Value (Manual)`, `Appraisal Date (Manual)`, `Current Appraisal Value` (shown as "HubSpot now"), `Sold Date`
and `Advisor`. If a needed column is not found, a mapping step lets the user pick it. The client account, rent and variance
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

The uploaded file lives in the tab's memory only. Nothing from it is saved to Supabase, localStorage, sessionStorage, telemetry
or logs, and a reload clears it. The page writes nothing to the database. Its only filters are postcodes, or a suburb name when
an address has no postcode, used to read market data. QA asserts all of this: storage writes, console and every query were
checked for file content.

## Output

- **Download CSV for HubSpot** (`portfolio-indexation-hubspot-as-at-YYYY-MM.csv`, every row). Columns: `Record ID`, `Name`,
  `Indexed Value` (blank when not indexed), `Result`, `Market Data As At`, `Base Value`, `Base Source`, `Base Date`,
  `Base Month`, `Property Type`, `Type Source`, `Council`, `Series Used`, `Median At Base Month`, `Median At Latest Month`,
  `Index Ratio`, `Change %`, `Previous HubSpot Value`, `Needs Desktop Valuation`, `Flags`, `Advisor`. Dates are ISO. The file
  is UTF-8 with a BOM, and text cells starting with `= + - @` are prefixed with `'`.
- **Download desktop valuations**: the same columns, only the rows that need one.

## What pp-os needs to port it

- A read of `forge_cl_suburbs` with the same narrow queries:
  - suburb rows at the latest month by state + postcode list (or name);
  - council rows by state + month list + `name ilike` on the council's longest word, with only `metrics->med12` and
    `metrics->sales12` selected, normalised locally;
  - capital rows by state + month list.

  Never select whole `metrics` for many rows; a big-JSON-per-row query filled the DB disk once.
- Read access to the two registers under the user's own RLS, or the same "could not be read" handling.
- `canonLga` + `LGA_ALIAS` kept identical to the hub copies (data-extractor, build scripts). `ptypeFromName` / `ptypeFromLabel`
  kept identical to the IRR Calculator.
- In-browser file parsing (CSV + XLSX) with no upload, no storage and no logging of rows.
- The constants: `MIN_SALES = 20`, `BIG_MOVE = 0.20`, `BIG_MOVE_PA = 0.15`, `BIG_FALL = 0.10`, `DATE_SLACK_DAYS = 90`,
  `FIRST_MONTH = '2018-07'`.
- A registry entry in the Vault (Advisory) section; access by group tick.

## Checks (hub, in `scratch/portfolio-indexation/`)

- `build-fixture.mjs`: Forge market rows for the test postcodes saved to `fixture.json` (read-only SELECTs).
- `page-check.mjs` drives the real page headlessly with a stand-in `window.sb` over the fixture and synthetic registers. It
  covers upload (CSV, then XLSX with a renamed column through the mapping step), the table, the explain drawer, a type flip,
  filters, both downloads, an unreadable register, privacy assertions, reload, screenshots (dark and light, 1440 and 400 wide)
  and page errors.
- `check-numbers.mjs` is the independent calculation, straight from the database. It resolves the council another way (the
  suburb row's own council each month), shares no code with the page, and compares every synthetic row with the page's CSV.

## Changelog

- 2026-12-08 — built (Van's decision of the same day: the hub indexes, HubSpot supplies the list and takes the results). Vault
  card + search entry + registry key `portfolio-indexation` (Van ticks it into groups). QA on synthetic rows only: 28 page checks
  pass, and the independent check matches 24/24. Among them: a Darwin house bought Jan 2026 gets +12.7% to Aug 2026, and a
  Palmerston base in "Palmerston (C)" Mar 2020 is matched to "Palmerston" in Aug 2026.
