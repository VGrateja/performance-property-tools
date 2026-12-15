# IR chain — distance band, cashflow disclaimer, cashflow slide (pp-os port note)

This note records three additions the hub's Investment Report (IR) chain received on 2026-09-29. pp-os has already ported the
IR chain and should mirror them. They came from the 2026-09-29 research meeting (Saskia, relayed by Van):

1. **Distance from CBD under the address.** IR page 1 prints the file's "Distance From CBD" grade as a distance band, so the
   team no longer pastes in a map.
2. **A disclaimer below the cashflow.** The text is verbatim and sits wherever the IR cashflow page renders.
3. **The cashflow as a second slide.** Adding a property from the Presentation Builder's IR Library now inserts two slides:
   the existing case-study slide, then a cashflow slide.

Scope: the change covers every IR already in the hub. The band and the disclaimer are derived at render time, so nothing was
backfilled and no migration was needed. New master-file imports come later.

Source of truth in the hub repo:

| What | Path |
|---|---|
| IR Samples mini-deck (page 1 band, page 2 disclaimer, PDF) | `tools/ir-samples.html` (`CBD_BANDS`, `cbdBand()`, `CF_DISCLAIMER`, `FOOTER_DISCLAIMER()`) |
| IR Builder client report (cover band, cashflow-page disclaimer; also the Vault's published PDF) | `tools/ir-builder.html` (`CBD_BANDS`, `cbdBand()`, `CF_DISCLAIMER`, `buildReportPages()`) |
| Presentation Builder IR Library (case-study band, the new cashflow slide) | `tools/presentation.html` (`IR_CBD_BANDS`, `_irCbdBand()`, `IR_CF_DISCLAIMER`, `_irCfCalc()`, `_irCashflowSlideOverlays()`, `_irInsert()`) |
| Grade rubric (read-only here) | `public.ir_grading_rubric`, created in `supabase/migrations/104_ir_builder.sql` |

**LOCKSTEP.** The band table and the disclaimer text are copied into all three hub files. The presentation's cashflow model
is a copy of `calcCashflow()` in `ir-samples.html`. Change one, change all three, and change pp-os too.

---

## 1. Distance from CBD

### 1.1 Data source

- **The grade.** It is `ir_files.grading.items["Distance From CBD"]`, the value the inspector picks on the IR Builder's
  grading step (the master file's "5d - IR Grading" tab, block "Location Attributes"). The key is matched
  case-insensitively and whitespace-tolerantly (`/^\s*distance\s+from\s+cbd\s*$/i`). The value is trimmed and lower-cased
  before the lookup.
- **The thresholds.** They come from `public.ir_grading_rubric`, the rows with `item = 'Distance From CBD'` (sort 112–116).
  Staff cannot read the rubric table: its RLS is `ir_can_write()`, and only `ir_files` reads were widened by mig 109. So the
  derived table is a constant in page code, not a runtime read.
- **The derivation rule** (Saskia): "average is more than 5 km but below average is more than 25 km, so it must be between
  5-25". Each grade's own rubric note gives one bound and the neighbouring grade's note the other:
  - For the "More than" grades, the next lower grade gives the upper bound.
  - For the "Within" grades, the next higher grade gives the lower bound.
  - The two extremes stay open.
- **Nothing is stored.** The band is derived on every render. A file with no grade, or a grade outside the table, prints
  **nothing**: no placeholder, and the original layout is kept.

### 1.2 The band table

| Grade | Rubric note (`ir_grading_rubric.comment`) | Printed band |
|---|---|---|
| Excellent | Within 2.5km of the CBD | `Within 2.5 KM of the CBD` |
| Above Average | Within 5km of the CBD | `Between 2.5 - 5 KM from the CBD` |
| Average | More than 5km from the CBD | `Between 5 - 25 KM from the CBD` |
| Below Average | More than 25km from the CBD | `Between 25 - 50 KM from the CBD` |
| Poor | More than 50km to the CBD | `More than 50 KM from the CBD` |

The format follows Saskia's example verbatim: "Between 5 - 25 KM from the CBD" (spaced hyphen, upper-case KM).

### 1.3 The numeric cross-check (report only)

`ir_files.suburb_stats.cl.distCbd` is Cotality's `forge_cl_suburbs.metrics.dist`. It is a **suburb-level** distance and it
is measured to the **state capital's** CBD. A Townsville suburb therefore reads ≈1,110 km, the distance to Brisbane, so
it cannot be compared with a grade given against the market's own CBD. It is a cross-check only; **the graded band always
wins**. Do not render the numeric distance on client pages.

### 1.4 Where it renders

**IR Samples page 1** (`slideOverview`), on the dark address panel at the bottom left of the photo:
- With a band, the panel and the address block grow upward by one 22px line, so the block's last line ends where the
  locality line always did (y≈678). Nothing moves lower.

| | No band (unchanged) | With band |
|---|---|---|
| Dark panel `.band` | top 600, height 120 | top 578, height 142 |
| Address | (28, 622), 404 wide, 24px bold white, nowrap | (28, 600) |
| Locality line | (28, 658), 14px `#D9D9D6` | (28, 636) |
| Band line | — | (28, 658), 404 wide, 14px `#D9D9D6`, nowrap — the locality line's style |

**Presentation IR Library: the case-study slide** (`_irCaseStudyOverlays`). This applies to new inserts only; existing decks
are untouched. The geometry matches IR Samples:
- Dark panel: a `rectSharp` shape at (0, 578, 460, 142) with `#171B24`.
- Address: text (28, 600, 404, h32), 24px bold white.
- Locality: text (28, 636, 404, h20), 14px `#D9D9D6`.
- Band line: text (28, 658, 404, h20), 14px `#D9D9D6`.
- With no grade, the old 600 / 622 / 658 geometry is kept.

**IR Builder client report cover** (A4):
- A centred line (`.pg .cbd`: 12px, weight 600, `#555`, margin −6px 0 6px) sits directly under the teal address band and
  above the bed/bath/car line.
- It is in the live preview, the print, and the PDF that "Publish as example IR" uploads to the Vault.

---

## 2. The cashflow disclaimer

### 2.1 Text (verbatim, two paragraphs)

> The above cashflow is an indicative example considering many variables and assumptions.
>
> It does not include any tax impacts that may be applicable, including benefits such as depreciation and negative gearing. Where negative gearing is not available, the annual loss may still be carried forward and applied to the final capital gains outcome. Tax outcomes are individual and must be discussed with an accountant or financial planner, and are therefore not factored into the cashflow.

### 2.2 Where it renders

**IR Samples page 2** (`slideCashflow` → `FOOTER_DISCLAIMER()`), on screen and in the PDF:
- **Placement.** The disclaimer takes page 2's footer zone. The running footer line was "Prepared from the Performance
  Property Investment Report · <month> · before tax and depreciation". The disclaimer now states its "before tax and
  depreciation" tail in full, so on page 2 the footer line is replaced. Pages 1, 3 and 4 keep their footer line.
- **Geometry.** The same hairline at y572 as every page (72→1208). Then the block `.irs-disc` at (72, 580), 940 wide: the
  running footer's measure, so it stays left of the logo column. Two `<p>` with a 3px gap.
- **Type.** 11px Montserrat 400, line-height 1.45, `#63666A` (the running footer's muted ink).
- **Clearance.** 1 + 3 lines end at y≈647. The logo box is x1024–1244 × y661–696.
- **Cashflow unchanged.** The three columns still fill y150–562 on the approved grid; no row lost height.
- **No cashflow, no disclaimer.** A file with no cashflow (no purchase price or budget) keeps the plain footer.

**IR Builder client report, cashflow page** (`buildReportPages()`, page "Cashflow"):
- **Placement.** `<div class="cfdisc">` directly under the cashflow table: two `<p>` at 9.5px, line-height 1.5, `#666`,
  margin-top 10px.
- **Existing note kept.** The page's `normalised_note` (config text above the table that explains the normalised rate) is
  not a disclaimer, so it stays.
- **A4 fit.** The disclaimer needs ~71px. A standard file (41 table rows) leaves ~104px of A4 free, and each extra fee line
  costs ~19px. So the table tightens a step by its own row count: `cfN = cfRows.match(/<tr/g).length`. From 43 rows it
  becomes `.cfb.dense` (td padding 1.5px 6px); from 48 rows, `.cfb.denser` (padding 1px 6px, 10px type).
- **Why it matters.** The publish path squeezes every `.pg` into one A4 image, so a page taller than 1122px would distort.
  Measured on all 94 files: 0 pages over A4 (82 normal, 12 dense), with the content bottom ≤ 1061 of 1078.

**Presentation IR Library: the cashflow slide.** See §3.

**Vault example IRs** (`tools/investment-reports.html`):
- The Vault page renders no IR pages itself. Its "IR report (PDF)" button opens the PDF that the Builder's "Publish as
  example IR" rendered from `buildReportPages()` at publish time.
- New and re-published files carry the band and the disclaimer. PDFs stored before 2026-09-29 do not until they are
  re-published (see Changelog / open items).

---

## 3. The cashflow slide (Presentation Builder IR Library)

### 3.1 Behaviour

- **Curated only (2026-09-30).** The picker lists exactly the IR Samples curation — `reports_state.region = 'ir-samples-picks'`,
  `payload.picks[].fileId` (at most two per market, written by IR Samples' Curate dialog) — intersected with the published gate
  (`compliance.published` not null). A published file that is not curated is not offered. No picks → empty picker with the
  message "No curated samples yet — curate up to two per market in IR Samples (the Vault) and they appear here."

- **Property grade (2026-10-08).** The row's meta line prints the derived property grade as "X Grade" (`_irPropGradeOf`, a verbatim port of the IR Builder's `propGradeOf`: house A, unit or townhouse B, a BA override only when `grading.propertyGradeScale` is `A-D`), and omits it when there is none. Legacy stored grades without that marker are never printed and never rewritten.
- `+ Add` on an IR Library row appends **two** slides, the case study then its cashflow, both on a `#ffffff` slide
  background.
- Every await (photo copy, rates, fonts) runs **before** the first append. So a property's two slides always land together,
  even when "Add all" fires several inserts at once.
- One `pushHistory()` covers both slides, so a single undo removes the pair.
- `renderSlide(first)` selects the case-study slide. Thumbnails rebuild, and the deck saves through the normal path
  (`saveOverlays` / `saveSlideBgs` / `saveActiveDeckIfCustom`).
- The toast reads "<address> — added as slides N–N+1".
- **No purchase figure → no cashflow slide.** A file with no purchase figure (no `compliance.published.price_paid` and no
  `cashflow.budget`) gets only the case study, and the toast says why.
- **Figures** follow the IR Samples opening assumptions (which were also its fixed PDF basis until 2026-12-15):
  - interest only, at the normalised rate (`rdp_runway_config` key `rates` → `forecast.rate`, cached for 10 minutes, fallback
    0.0494);
  - **100% LVR** (Van 2026-09-30; until then the file's own LVR, `0 < lvr ≤ 1.5`, else 0.9), applied to the **total property + acquisition cost**;
  - a 30-year loan;
  - price = what was paid, else the file's modelled budget;
  - rent = the adopted weekly rent the case study slide shows (`pricing.adopted.rent`), else the rent in the file's cashflow section (2026-12-15).

  The numbers are fixed at insert time, and the basis line on the slide names the rate used.
- **Model.** `_irCfCalc()` is `calcCashflow()` from `ir-samples.html` verbatim, with the rates passed in. The slide must
  never disagree with IR Samples page 2.
- **Pool line.** The IR list query adds `ir_pool:inspection->>pool` (the inspection's "Pool or outdoor spa" answer) for
  IR Samples' `poolOf()` rule. It fetches that one field instead of the whole inspection jsonb.
- **Existing decks are never touched.**

### 3.2 Layout (1280×720, 47 overlays)

"Ink" means where the glyphs start. Text overlays pad 10px / 6px inside their box, so each box is ink − (10, 6), sized to
hold its lines exactly. Table overlays render 6px inside their box, so each box is ink − (6, 6).

| Element | Type | Ink / box | Font / style |
|---|---|---|---|
| Eyebrow: property line (address · suburb state postcode · market), upper-case | text | ink (73, 30), 1134 wide | 12px bold `#00A0B4`, letter-spacing 0.2em; steps down in 0.5px (min 9px) to fit one line |
| Title "Cashflow" | text | ink (73, 50) | 30px bold `#171B24`, lh 1.1 |
| Accent rule | shape `line` | (73, 92, 48×4) | `#00A0B4`, stroke 2 |
| Basis line: "Interest only · normalised rate R% · L% LVR incl. acquisition costs · 30-year loan" | text | right-aligned, ink ends x1207, y62, 640 wide | 12.5px `#63666A` (fits to 640) |
| Column grid | — | ink x 73 / 459 / 845, each 362 wide; band y118–548 | — |
| Column titles "Summary" · "Cost of property" · "Annual cash flow" | text | y118 | 12.5px bold `#00A0B4`, letter-spacing 1.8px |
| **Summary**: 4 tiles (annual cash flow · weekly cash flow · gross yield · net yield) | shape `rect` radius 10 + 3 texts | 362×94 at y140 / 244 / 348 / 452 | fill `#F2F8F9`, stroke `#D5EBEE` 1px; label at (+16, +12), 11px bold `#4A4F57`, caps, ls .09em; value at (+16, +30), 30px bold (`#E72347` if negative), lh 1.15; note at (+16, +70), 12px 500 `#63666A` |
| Pair tiles (purchase price + total acquisition cost / income + running costs) | shape + 2 texts | 146 + 208 wide × 56, at y140 | label 9.5px, value 20px at (+16, +24); sizes step down to fit |
| Sub-headings "Allowances" · "Acquisition costs" · "Running costs (annual)" · "Income (annual)" | text | under the tiles; the gap between a column's two sections absorbs its leftover height, so every column ends on y548 | 11px bold `#63666A`, letter-spacing 1.4px |
| **The four line-item lists** | `table` ×4, 2 columns (label · figure) | column width 362; figure column = widest figure + 6px | see below |
| Hairline above the disclaimer | shape `line` | (73, 558, 1134×2) | `#E4E7EA`, stroke 1 |
| Disclaimer paragraph 1 | text | ink (73, 568), 1134 wide | 11px `#63666A`, lh 1.45 |
| Disclaimer paragraph 2 | text | ink (73, 587), 1134 wide, 2 lines, ends ≈ y619 | 11px `#63666A`, lh 1.45 |
| Logo | image | (1030, 666, 200×31), `../assets/logos/pp-logo-standard.png`, contain, 100% 50% | the same corner as the case-study slide; nothing on the slide goes below y625 |

**Tables** (real `table` overlays, editable cell by cell):
- **Sizing.** `cellPadding [0,0,0,0]` and `borderWidth 0`.
- **Rows.** Row height `rowH` uses the IR Samples fit rule: 14–20px, shared by the whole slide. Total rows are `rowH + 4`.
- **Rules.**
  - Normal rows: a `borders.b = [1, '#F1F3F5']` hairline.
  - Total rows: a `borders.t = [1.5, '#171B24']` rule.
  - All other sides are `[0, '#ffffff']`.
- **Cells.** Montserrat, `lineHeight 1.2`, `vAlign middle`.
- **Type size.** It follows `rowH` (≥19 → 12.5px, ≥17 → 11.5px, else 10.5px), then steps down 0.5px at a time until every
  label fits beside its figure (measured in the DOM).
  - A label still too long at 9.5px is cut with an ellipsis.
  - On the current 94 files: 79 at 12.5px, the rest at 11.5 / 10.5px. None is clipped.
- **Labels.** `#3F4650` weight 400; totals `#171B24` weight 700.
- **Figures.** Weight 600, tabular-nums; totals weight 800. A negative total is `#E72347`.
- **Tile figures have no tabular-nums.** html2canvas (the deck's PDF export) spaces a tabular "%" off its digits, so the
  single-figure tiles leave it out.

### 3.3 Rows (identical to IR Samples page 2)

- **Allowances.** Maintenance allowance, Cosmetic works allowance, Minimum rental standards (only when set), **Property +
  allowances**.
- **Acquisition costs.**
  - Lines: Stamp duty, Engagement fee, Acquisition fee, Mortgage & title transfer fee, Conveyancing / legal, Building & pest
    inspection, Depreciation schedule, Professional clean.
  - Totals: **Acquisition costs**, **Total property + acquisition cost**.
- **Running costs (annual).**
  - Finance · interest · L% LVR at R%.
  - Finance · principal · interest only.
  - Letting fee & marketing (· N weeks rent).
  - Property management fee (· P%).
  - Every `cashflow.feeLines` entry (label · pct).
  - Repairs & maintenance (· P% of rent).
  - Pool maintenance · <inspection answer> (only when `poolOf()` says so; "not costed" when there is no cost).
  - Strata fees, Council & water rates, Land tax, Insurance estimate.
  - Total: **Running costs incl. finance**.
- **Income (annual).** Rent per week, Income · N weeks let, **Income minus running costs · out of pocket / surplus**.

### 3.4 Left out on the slide (by design)

- **The toggles.** IR Samples page 2's LVR / interest-rate / loan-type toggles are left out. A slide is a static client
  surface, so it is fixed (IR Samples' opening assumptions, except the LVR, which is 100% since 2026-09-30) and the basis line says which.
- **The running footer line.** "Prepared from the Performance Property Investment Report · <month>" is left out; the
  disclaimer takes the footer zone, as on IR Samples page 2.
- **IR Samples page 3.** Pricing & comparable sales was not requested as a slide. (IR Samples' fourth page, Scenarios, was removed on 2026-09-30, and its own Pricing & comparable sales page on 2026-11-16 — the tool is two pages now.)

### 3.5 Verified (hub, 2026-09-29)

- **Dry run, all 94 files.** 0 text overflow, 0 table rows growing past plan; columns end ≤ y546, the disclaimer ≤ y619.
- **Scratch private deck.** Edit → + New Presentation → IR Library → + Add: two slides, the case study selected, 2 rail
  thumbnails.
- **Undo / redo.** Ctrl+Z removes the pair in one step; Ctrl+Y restores it identical.
- **Present mode and PDF.** Present mode steps from the case study to the cashflow. The PDF export gives 2 pages at
  1280×720.
- **Add all.** Three properties at once landed as three intact pairs.
- **Cleanup.** The deck was deleted through the tool, with nothing left behind.

---

## 4. Notes for the port

- **Derive, don't store.** Compute the band from the stored grade at render time; add no column and run no backfill.
- **Rubric changes.** If the rubric notes ever change, re-derive the table from `ir_grading_rubric` and update every copy.
- **Keep the numeric distance off client output.** `distCbd` is capital-city based for regional markets.
- **Keep the verbatim disclaimer** and the two-paragraph split.
- **Keep the model.** The presentation's cashflow slide must use the IR Samples model: the LVR (100% on the slide) on the total property +
  acquisition cost. The IR Builder client report still computes its own cashflow with the LVR on the budget. That is a
  known, pre-existing difference, open for Van, and not introduced here.
- **Photo copy for advisors.** Company-tier advisors cannot upload to `presentation-images` (the INSERT policy is
  `is_writer()`, mig 029). So the case-study slide's photo copy falls back to the dark panel for them. This is pre-existing
  and unchanged here; the cashflow slide has no images.

## Changelog

- 2026-09-29 — Distance-from-CBD band under the address (IR Samples p1, IR Builder cover, Presentation case study); verbatim cashflow disclaimer (IR Samples p2 footer zone, IR Builder cashflow page with row-density fit, Presentation cashflow slide); the Presentation IR Library now inserts the case study + a cashflow slide (IR Samples page 2 as real overlays, 4 table overlays, 47 elements).
- 2026-09-30 — IR Samples: the Scenarios page (page 4, the model across LVR × rate) removed — the tool is three pages (Overview · Cashflow · Pricing & comparable sales), the PDF stack too; `slideScenarios` and the `.irs-sc` grid CSS deleted. Presentation IR Library: the cashflow slide is computed at 100% LVR on the total property + acquisition cost (was the file's own LVR, else 90%), so its basis line reads "100% LVR incl. acquisition costs". IR Samples' own page 2 and PDF are unchanged (file LVR, toggles). Both on Van's word.
- 2026-09-30 — Presentation IR Library: the picker now offers ONLY the IR Samples curation (`reports_state` region `ir-samples-picks`, ≤2 per market) ∩ published; empty-state text points to IR Samples. (Van)
- 2026-09-30 — IR Builder client report redesigned to the 30 Sep team structure (eleven sections; the CBD band stays on the cover under the address, now left-aligned in teal; the cashflow disclaimer stays under the one two-rate cashflow table; Preliminary DD + Insurance Help moved to an Internal pack). This supersedes the IR Builder parts of §1.4 and §2.2 (the normalised note is replaced by an IC-rate line; density is measured, not counted). Full inventory and its own Changelog: `docs/pp-os-migration/ir-builder.md`.
- 2026-10-08 — Presentation IR Library: the picker row's meta line now prints the IR Builder's derived property grade (`_irPropGradeOf`, verbatim port of `propGradeOf`) as "X Grade" instead of the raw stored value; legacy grades without the `propertyGradeScale` marker are never printed or rewritten. (Van)
- 2026-10-27 — IR Samples cashflow (page 2 + PDF): the LVR is now a share of the **purchase price**, default **108%** for every sample (toggles 80 · 90 · 100 · 108%), Van after the 26 Oct review. 100% lends the price and the client contributes the costs (stamp duty, our fees, the other acquisition lines and allowances); the loan is capped at the total cost so the contribution is never negative. The cost column now ends with "Loan amount · 108% of $price" and "Capital contribution · total − loan", as on the IR report. IR Builder and the Presentation cashflow slide keep the total-cost basis (Saskia 2026-10-06), so the two differ by design until told otherwise. pp-os IR Samples mirrored 2026-10-30 (see below).
- 2026-10-30 — pp-os IR Samples now mirrors the 27 Oct change (pp-os PR #733, merged to staging): 108% of the purchase price by default, toggles 80 · 90 · 100 · 108%, the two closing rows; IR Builder and the Presentation cashflow slide unchanged there too. Production gets it with the next staging → main promotion.
- 2026-11-02 — IR Samples cashflow (page 2 + PDF), advisor review: the left Summary column (four big tiles) is gone; the columns are now Cost of property · Annual cash flow (running costs only) · Income + Investment summary. Income is two lines (rent per week, income for the weeks let) — the "Income minus running costs" line is gone. The Investment summary is a tinted box ending on y562: loan amount, required capital, gross yield, net yield, annual and weekly cash flow (red when out of pocket); no expense ratio. The Presentation cashflow slide is unchanged. (Van)
- 2026-11-02 (later) — IR Samples cashflow, spacing pass (Van: "fix the spacing so it'll look neat and clean"): column 3 now follows the same grid as the other two — the income is the column's pair of tiles (Rent per week | Income · 52 weeks let), and the Investment summary is a sub-heading over six tiles in three pairs (Loan amount | Required capital, Gross | Net yield, Annual | Weekly cash flow, red + "out of pocket" when negative) ending on y562.
- 2026-11-02 — IR Samples investment summary: a tile value longer than 9 characters (a seven-figure loan) drops from 24px to 20px so it is never ellipsised; matches pp-os PR #750.
- 2026-11-02 — IR Samples cashflow: the narrow left tile of each column's pair draws a value longer than 9 characters at 16px (was 20px), so a seven-figure purchase price is no longer cut off ("$1,250,0…"). Same rule in pp-os PR #750.
- 2026-11-04 — IR Samples cashflow, advisor feedback: the Cost of property column now ends on "Total property + acquisition cost" (the Loan amount · 108% and Capital contribution lines are gone — both are in the investment summary). The Investment summary is now a table drawn like the IR report's: grey "INVESTMENT SUMMARY" heading band, grey rows Loan Amount · Required Capital · Gross Yield · Net Yield, then Annual Cash Flow and Weekly Cash Flow highlighted cream with bold labels (values red when negative); no expense ratio; it ends on y562. Replaces the six tiles.
- 2026-11-04 — IR Samples: a "View All Samples" button beside Curate lists every published Investment Report (not just the curated picks), grouped by market with the line "All N published Investment Reports across M markets."; any of them opens in the same 3-page mini-deck with Present and PDF; "Curated Samples" switches back. Loaded on first click; a deck opened while it loads keeps its property. The deck back button now reads "← Back to samples". pp-os mirror: investmentReports.allSamples (same gate as samples, deck cut only). (Van)- 2026-11-06 — IR Samples opens on **All Samples** (every published IR); "Curated Samples" switches to the picks and back. If the full list fails to load it falls back to the curated view. A **filter bar** sits above the cards: Market (the landing's own groups, so Perth/Adelaide/Sunshine Coast commercial files sit under Commercial), Amount from/to (the card's purchase price; "750000", "$750,000", "750k", "1.2m" all read), House or unit (house/duplex = House, unit/townhouse = Unit — the IR grade rule; commercial types match neither), Suburb (contains), Asset strategy (Foundation / Trading, from the strategy text the card shows; long-term passive holds match neither). Filters apply to whichever list is showing, read "Showing N of M …", and Clear filters resets them. `?market=` now sets the Market filter (one match still opens straight into its deck). Buttons and text fields only, no `<select>`. (Van)
- 2026-11-06 — IR Samples cashflow, advisor feedback ("the investment summary in the middle column underneath the running costs"; Van chose: the income moves too): **two columns**. Left, Cost of property, unchanged. Right (x656, 552 wide), Annual cash flow: the Rent per week | Income · N weeks let tiles, the running costs, then the Investment summary table anchored to end on y560 — same grey band and cream cash-flow row, now three rows of pairs (Loan Amount | Required Capital, Gross | Net Yield, Annual | Weekly Cash Flow). Tiles are half-column wide, so the 16px seven-figure rule is gone. A running-cost list that will not fit one column at 15px rows (only commercial files with 4–6 fee lines) sets its lines in two halves above the total, at 11px; across all 129 published files nothing overlaps and five commercial fee labels are cut by a few letters. Hub first; pp-os waits for Van's nod.
- 2026-11-06 — IR Samples cashflow, second advisor note ("in the original you had a column on the left with information on it. can you please reintroduce that"): **three columns again**, x72/426/812, widths 330/362/396, 24px gutters. Left: the **Summary** column restored as it was before 2026-11-02 (four standout tiles: Annual cash flow with the loan type and rate, Weekly cash flow, Gross yield, Net yield; subtitle 11px, "principal & interest" shortened to "P&I" so it fits). Middle: Cost of property, unchanged. Right: Annual cash flow as in the two-column version (Rent per week | Income tiles, running costs, Investment summary ending on y560), the summary now 26px band + 24px rows, pair rows at 12.5px with 10px cell padding, and the cream cash-flow row at 12px sized to its figures. Running lists go to two halves only below 14px rows (was 15). All 129 published files, IO and P&I: no overlaps; the four commercial files with 5–6 fee lines keep two halves and some fee labels end in "…". The Investment summary repeats the four Summary figures on purpose (Van: "keep both"). Hub first; pp-os waits for the advisors' nod.
- 2026-11-06 — IR Samples cashflow, advisor reply ("in the order of Cost of property, Annual Cash flow, summary … for annual cashflow … we just need loan amount and required capital, to not repeat info"; Summary reordered Gross Yield, Net Yield, Annual Cashflow, Weekly cashflow): columns now **Cost of property (x72, 362) | Annual cash flow (x458, 396) | Summary (x878, 330)**. The Investment summary under the running costs is just **Loan Amount** and **Required Capital** (26px band + two 22px rows, full width, no pairs; the pair/highlight/red CSS is gone). Summary tiles top to bottom: Gross yield, Net yield, Annual cash flow, Weekly cash flow. With the shorter summary every published file fits its running costs in one list (rows ≥14px); the two-halves fallback stays for longer lists. All 129 files, IO and P&I: no overlaps, nothing cut off.
- 2026-11-11 — IR Samples cashflow, Wholesale tax implications (Mark: the Wholesale IRs now add the tax refund for a tax bracket and an input depreciation figure; "a toggle for selecting different tax brackets the same as … LVR and interest rates"). Files whose `cashflow` carries `depreciationAnnual` (+ `marginalTaxRate`, default 0.47) — today the four Wholesale files — get, in the Summary column: Gross | Net yield and Annual | Weekly **before tax** as tile pairs; a "Tax implications" heading with a marginal-rate switch 47 / 39 / 32 / 17 % (2026-27 resident rates + 2% Medicare; the file's own rate is prepended if it is none of these; default = the file's); rows Depreciation assumption, Taxable rental result (= annual cash flow − depreciation), Tax refund / Tax payable · N% (= −taxable × rate); and Annual | Weekly **after tax** tiles (= annual cash flow + refund) ending y562. Same sum as the report's newer template (checked on the $700K villa example: −$32,394 → refund $22,275 → −$10,119); the older template's normalised page reuses the interest-only page's refund, so its normalised after-tax figure is not comparable. The page-2 disclaimer's second paragraph is swapped, on these files only, for one that states the tax assumptions (`CF_DISCLAIMER_TAX`). PDF prints the file's rate; the switch is hidden in print. Data: the 4 hub Wholesale `ir_files` got `depreciationAnnual` / `marginalTaxRate` from their reports (Rathcown 47% per Mark's Final IR of 9 Sep 2026; Zale Road $10,000). `scripts/import-ir-files.mjs` now reads both from a Wholesale PDF's cashflow page. **pp-os: HELD** (Van: "push this to hub and hold for OS") — port = contracts `IrSampleCashflow` fields + the Summary column + the switch; OS data needs the same two fields (backfill).
- 2026-11-11 — IR Samples Wholesale tax, matched to Mark's sample (Final IR, 87 Rathcown Road, 9 Sep 2026; Van: "fix things that need to be fixed based on what Mark sent"). (1) The taxable result now carries the report's vacancy allowance (`cashflow.vacancyWeeks`, the report's "Income - Annual with vacancy allowance" weeks): taxable = annual cash flow − vacancyWeeks × rent − depreciation; the refund is added to the full-occupancy cash flow the page shows, as the report does. Row reads "Taxable rental result · 44 weeks let". (2) Data: the August import had missed the Wholesale running-cost lines — Advice / Portfolio Management Fee 2.2% of rent (`feeLines`) and Rental Compliance Checks $400 — on all 4 Wholesale files; added, with `vacancyWeeks` (8, 8, 8, 0). `import-ir-files.mjs` reads all of these now. Check at the report's settings (IO 6.50%, file LVR): Rathcown running $87,124 · before −$46,824/−$900 · refund $31,971 · after −$14,852/−$286 · net yield 2.25% — the sample exactly; Zale Road and Whimbrel Street match their reports to the dollar; the $700K villa differs by $230 interest only because IR Samples lends LVR × purchase price (Van 10-27) where that report lent $741,307. The report's Normalised page reuses its interest-only refund (a template bug on Wholesale's side), so its normalised after-tax is not comparable. pp-os still HELD.
- 2026-11-16 — IR Samples, advisor requests relayed by Van (hub first; pp-os follows once approved). (1) **Order**: a new control in the filter bar, "By market" (as before) or "Newest first", which shows one list across the markets by sold date, newest first, undated samples last; every card now prints "Sold Mon YYYY" from `compliance.published.sold_date` (88 of the 129 published files carry one). (2) **LVR**: a typed box beside 80/90/100/108%, 1 to 120% of the purchase price with one decimal, applied on Enter or on leaving the box; the running-cost line prints the typed figure. (3) **Property type** (was "House or unit"): House, Unit, Townhouse, Villa and Apartment are separate choices read from `setup.propertyType` (a townhouse no longer counts as a unit; a duplex still counts as a house). No file is typed Villa or Apartment yet, and nine files typed House have a unit-style address: the data fix waits for the advisors. (4) **Page 3 (Pricing and comparable sales) is removed**: a deck and its PDF are two pages, Overview and Cashflow. Check: `scratch/_irs-1116-verify.mjs`.
- 2026-11-16 (later) — IR Samples order, Van: "Set Newest as default. But they should still be categorize by market." The page opens on **Newest first**, and both orders keep the market headings: "Newest first" sorts each market by sold date (undated samples last), "By address" is the earlier order. The one-list view across markets is gone. Check: `scratch/_irs-1116-verify.mjs`.
- 2026-12-08 — IR Samples PDF waits for the cover photo. `printDeck` printed 60 ms after building the print pages, so a PDF saved before the photo arrived had a blank cover (the EAs reported it on the OS copy). It now waits for every picture on the print pages first (`waitImages`, the same wait `ir-builder.html` uses; a picture that fails or never answers is given up on after 9 s), then prints. Check: `scratch/ir-samples-print-check.mjs` (stand-in data, no sign-in): slow photo FAIL before (print at 65 ms, photo not loaded) and PASS after (print at ~2.4 s, loaded); stuck photo prints at ~9.1 s; photo already showing prints at ~60 ms. **pp-os: done** in PR #1327 (staging; production with the next promotion).
- 2026-12-09 — IR Samples cashflow, a typed interest rate (asked for by the advisory side for the OS copy; Van: "do this in OS and Hub"). The reading between the − and + of the interest-rate row is now a box: click it (the rate selects itself), type a rate, press Enter or leave the box. 0.5 to 15% a year, the ± buttons' own limits, rounded to two decimals; "%" and spaces are ignored; anything else puts back what was there. A typed rate is a custom rate exactly like a stepped one (`deck.rateMode = 'custom'`, `deck.rate`), so ± steps from it and Normalised / Current clear it. Keys typed in the box stay in the box (the arrows turn pages elsewhere). The box wears the typed LVR's look (`.irs-lvrin.irs-ratein`, lit on a custom rate) and is 52px, the width of the reading it replaced, so the row still clears the heading (rate row left edge x712.7 before and after, real font). PDF unchanged (interest-only at the normalised rate, rail hidden). Check: `scratch/ir-samples-rate-check.mjs` (stand-in data, no sign-in): fails on the page before the change, 13 of 13 after. **pp-os: same change**, work item "IR Samples typed rate" (contract helper `irSampleTypedRate` beside `irSampleTypedLvr`).
- 2026-12-09 (later) — IR Samples cashflow, a typed engagement fee (Van, with a picture of the rail: "add an option that we can type in engagement fee in here"; "both OS and hub"). The loan row of the rail now starts with **Engagement fee** and a box holding the fee in use: the report's own (`cashflow.engagementFee`, often $0) until somebody types one. Click it (it selects itself), type, press Enter or leave the box. Whole dollars from $0 to $999,999, read as the amount filter reads (`amount`: "15000", "$15,000", "15k"); an emptied box goes back to the report's own fee; anything else puts back what was there. The box has no character limit on purpose: one that cut "$1,000,000" short at nine characters read it as $100,000 instead of refusing it. Keys typed in the box stay in the box. A typed fee is `deck.fee` (null = the report's own): `runModel` hands it to `calcCashflow` as `engagementFee`, so the Engagement fee line, the acquisition costs, the total, the loan (never above the total), the required capital, the interest and the cash flows all follow, with no change to the maths. The box is lit while a typed fee is in use, and opening another sample starts from that report's own fee. PDF unchanged (the report's own fee, rail hidden). Layout: the box sits left of the Loan buttons, so the third row now starts at x570; the first two rows, the ones beside the address line and the title, have not moved (x720.4 and x712.7, real font) and the rail still ends at y138. Check: `scratch/ir-samples-fee-check.mjs` (stand-in data, no sign-in): fails on the page before the change, 18 of 18 after; `scratch/ir-samples-rate-check.mjs` still 13 of 13. **pp-os: same change**, work item "IR Samples typed engagement fee".
- 2026-12-10 — IR Samples cashflow, a typed acquisition fee (Van: "yesterday its the Engagement fee, now they want the Acquisition fee to have a box where they can type the fee"). A second box, **Acquisition fee**, sits on the loan row right after Engagement fee and before the Loan buttons, holding the fee in use: the report's own (`cashflow.acquisitionFee`) until somebody types one. It behaves exactly like the engagement fee box (same reading, $0 to $999,999, no character limit, emptied = the report's own, anything else puts back what was there, keys stay in the box, lit while typed). A typed fee is `deck.acqFee` (null = the report's own): `runModel` hands it to `calcCashflow` as `acquisitionFee`, so the Acquisition fee line, the acquisition costs, the total, the loan, the required capital, the interest and the cash flows follow. The two typed fees are independent; both reset when another sample opens; the PDF keeps the report's own fees. Code: the two boxes come from one `fee()` helper in `ctlHtml` (the acquisition box is `.irs-feein.irs-acqin`, the same look), and one handler loop in `renderSlide` binds `.irs-feein:not(.irs-acqin)` to `deck.fee` and `.irs-acqin` to `deck.acqFee` (the LVR selector already skips every `.irs-feein`). Layout: the loan row grows left to x350 (was x570), its right edge and the first two rows unmoved (x720.4 and x712.7, real font), rail still ends at y138, clear of the heading. Check: `scratch/ir-samples-acq-fee-check.mjs` (stand-in data, no sign-in; also compares the rail against `git show HEAD:tools/ir-samples.html`): fails on the page before the change, 24 of 24 after; `scratch/ir-samples-fee-check.mjs` 18 of 18 (its F1 now steps over the acquisition box to find the Loan segment); `scratch/ir-samples-rate-check.mjs` 13 of 13. **pp-os: same change**, work item 142 "IR Samples typed acquisition fee" (Van: "Do both OS and Hub").
- 2026-12-10 (later) — IR Samples, the Commercial group is hidden for now (the commercial advisors found the cashflow wrong for commercial property; management asked for the commercial examples to come down until updated; Van: "Hide them both in Hub and OS"). The cashflow page is the residential model (the Builder's `calcCashflow`) with the Wholesale tax add-on, and no commercial version exists yet. `HIDDEN_GROUPS = ['Commercial']` beside `groupOf`: both lists the landing draws (every published example, and the curated picks) leave out a file whose group is in that list, so its cards, its heading, its Market filter choice and its count go with it. Nothing is unpublished or deleted: the files stay published, in the Investment Reports library, in the Presentation tool's IR picker and in the Curate list, where the Commercial heading reads "hidden from the samples for now". The Curate dialog now starts its ticks from the saved picks, not from what the landing shows, so a save keeps the two commercial picks. To show them again, take `'Commercial'` out of `HIDDEN_GROUPS`. Hub on 10 Dec: 129 published examples, 15 of them commercial (8 unit blocks, 4 industrial, 3 medical). Check: `node scratch/ir-samples-hide-commercial-check.mjs` (five made-up files; 7 of 13 fail on the page before, 13 of 13 after). For the port: the OS needs the same rule on its landing lists and on any list that offers the samples to pick from.
- 2026-12-11 — IR Samples, unit blocks are their own group and Commercial and Unit Blocks take three picks each (the commercial team: "remove all of the current commercial and Unit block example IRs from circulation and have some new IRs replace them. Perhaps if we select 3 of each these can be our set examples"; Van: "fix it"). `groupOf` returns **Unit Blocks** for a property type containing "block" and **Commercial** for the rest of the old rule; `groupSort` puts Other, Commercial, Unit Blocks after the markets. `MAX_PER_GROUP = { Commercial: 3, 'Unit Blocks': 3 }` with `maxFor(group)`; every other market keeps `MAX_PER_MARKET = 2`, and the Curate note and each group's `n / max` say so. `HIDDEN_GROUPS` is now `['Commercial', 'Unit Blocks']`, so both stay off the samples and stay in the Curate list. A saved pick's `market` is rewritten on the next Curate save (a unit block pick stored as Commercial becomes Unit Blocks); nothing reads that field. The Presentation tool's property picker follows the same two lists (`_irGroupOf`, `_IR_HIDDEN_GROUPS` in presentation.html). The IR Library and Documents' Example Investment Reports are NOT filtered in code: there the same examples come out of circulation through the library's own **Retired** status (they show only `status = 'current'`), and a publish from the IR Builder sets a row back to current. To bring the groups back: take the name out of `HIDDEN_GROUPS` and `_IR_HIDDEN_GROUPS`. Checks: `scratch/ir-samples-unit-blocks-check.mjs` (13, red 3 of 13 before), `scratch/presentation-ir-picker-hide-check.mjs` (4, red 0 of 4 before; it runs the picker's own code lifted from the page). pp-os: the OS IR Samples needs the same group, limits and hidden list, and the OS Presentations property picker the same filter.
- 2026-12-15 — IR Samples: the PDF prints the cashflow as the screen shows it. Until now the PDF always printed the opening assumptions (interest only, the normalised rate, 108% LVR, the report's own fees and tax rate) whatever the cashflow page's controls said, a rule from the 2026-09-21 meeting; an advisor who had chosen the current rate got a PDF back at the normalised rate, with a better cash flow than the one on screen. Now the PDF uses the same settings as the screen: LVR, interest rate (preset, stepped or typed), loan type, the typed engagement and acquisition fees, and the tax rate on a file with tax implications. The controls themselves still do not print; the page already names the LVR, the rate and the loan type in its own lines ("108% LVR at 6.72%", "interest only, current rate 6.72%"). An untouched sample prints exactly as before, and opening another sample resets the screen and so the PDF. `printAssumptions` is removed; `preparePrint` renders both pages with `deck`. The button's hover text now reads "Print / save as PDF — the cashflow as shown on screen". The Presentation tool's IR cashflow slide is not affected: it stays on its fixed basis. Check: `node scratch/ir-samples-pdf-screen-check.mjs` (made-up files). **pp-os:** the print route `/ir-samples/[fileId]/print` renders `irSampleAssumptions` and receives nothing from the deck, so the port has to carry the deck's settings to that route.
- 2026-12-15 (later) — IR Samples and the Presentation tool's example slides: one rent on both pages. Advisors found a sample whose page 1 gave one gross yield and whose cashflow page gave another, and asked for every cashflow to be checked. The cause is in the files, not the sums: page 1 reads the report's adopted rent (`pricing.adopted.rent`, falling back to the cashflow rent) and the cashflow page read the rent in the report's cashflow section (`cashflow.rent`), and some reports carry two different figures. The cashflow is now worked on the rent page 1 shows: `runModel` hands `weeklyRent(file)` to `calcCashflow`, so the Rent per week tile, the income, the letting fee, the management fee, repairs, both yields and the cash flow all use it, and `taxOf` uses it for the vacancy allowance in the after-tax sum. A file with no adopted rent keeps its cashflow rent, and a file whose two rents agree reads as before. None of the cashflow page's controls (LVR, rate, loan type, the two fees, tax rate) changes the rent or the price, so page 1 never moves. `calcCashflow` itself is unchanged. The Presentation tool's `_irCashflowSlideOverlays` follows the same rule so its two example slides agree; slides already in a deck keep the figures they were inserted with. The source figures in the files are not changed by this: where a report's two rents differ, the report itself wants correcting in the IR Builder. Checks: `node scratch/ir-samples-one-rent-check.mjs` and `node scratch/presentation-ir-one-rent-check.mjs` (made-up files). **pp-os:** the same two fields are read in `packages/contracts/src/ir-samples.ts` (the page 1 figures from the adopted rent, the cashflow from `cashflow.rent`), so the port is the same one-rent rule there.
- 2026-12-15 (later still) — IR Samples page 1 and the Presentation tool's property slide: gross yield to two decimals. Page 1 showed the yield to one decimal (6.6%) and the cashflow page to two (6.55%), so the same figure read differently on the two pages, and a yield just under a half step rounded the other way (6.449% showed as 6.4% beside 6.45%). Page 1 now uses `pct`, the cashflow page's own formatter (the one-decimal `irPct` is removed), and the Presentation tool's `_irPct` writes two decimals, so each pair of pages reads the same text; a whole-number yield reads 6.00%. Slides already in a deck keep the text they were inserted with. Rent, price and the sums are unchanged. Check: `node scratch/ir-samples-yield-2dp-check.mjs` (made-up files). **pp-os:** `packages/contracts/src/ir-samples.ts` passes one decimal to `irPct` for page 1's Gross yield and `presentationIrPercent` in `web/src/lib/presentations/ir-slide.ts` writes one decimal; both go to two.
