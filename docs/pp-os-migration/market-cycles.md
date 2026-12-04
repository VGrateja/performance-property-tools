# Market cycles — feature note for the pp-os port

Hub page: `tools/market-cycles.html`. Built 2026-11-17 for the client presentation Saskia and David are giving
(first version, under review; not ported).

## Why it exists

The presentation opens on the state of the market. Saskia asked for two charts as its second and third pages:

1. **The biggest falls.** A chart in the style of one going around from Coolabah Capital: the five biggest falls in
   capital city home values since 1980, each from its own peak, with the 2026 fall on top. The point is hopeful:
   it looks bad, and every earlier fall was followed by a recovery.
2. **The fastest-growing capital.** David wants the familiar "race" of capital cities overtaking each other, but on
   long-term growth rate instead of dollar value, to show that the leading capital keeps changing. Saskia asked for
   two versions to choose between: long term, and rolling 10 years.

## What it shows

- `?view=falls`: one line per fall, months since the peak across, peak = 100 up. Each line stops when values are
  back at the peak, or at 30 months. The current fall is the thick amber line. Right: the legend, with each fall's
  depth, months to the low and months back to the peak. Below: three figures, then the last 3 months as a yearly
  rate for each of the five capitals and the five together. The title, the amber line under it and the figures are
  all worked out from the data; when values are at a peak the page says so and draws no current fall.
- `?view=growth`: eight bars that re-sort as the years run (press play, or drag the slider), Melbourne in teal and
  Darwin in amber because those are the markets the presentation is about. Under it, a strip naming the leader of
  each year. A switch picks "Rolling 10 years" (default) or "Long term".
- `?view=regions` ("Regional growth", 2026-11-27): the same race over up to 200 regions, with filters. See
  "Regional growth" below.
- `?embed=1` draws one view at exactly 1280 x 720 with no app bar. `?theme=light|dark` picks the ground (an embed
  is dark by default; the page on its own follows the OS shade). `?mode=long` and `?play=1` set the growth view's
  switch and start it playing.

## Data it reads (live, read-only)

| Source | What |
|---|---|
| `forge_cotality` row `cl_capital_history` | The eight capitals, houses and units, monthly January 1980 to June 2018: `data.cities[<City>][H|U] = { avm, n, med12 }`, one array entry per month from `data.from` |
| `forge_cl_suburbs` level `capital` | The same three figures from July 2018 (`metrics.avm`, `metrics.props`, `metrics.med12`) |
| `forge_cotality` row `cl_region_history` | Regional growth only, read when that tab opens: the regions, the two lists, population, market type and two price series per region (below) |

The history row was written once by `node scripts/build-cl-capital-history.mjs --write` from
`CSTDAT4294-CapitalCities_1980-2018.csv` (shared drive, "CoreLogic files / Historic"; kept outside the repo in
`~/Downloads/corelogic-history`). The history is closed, so there is no monthly step: a new Cotality month arrives
in `forge_cl_suburbs` and the page picks it up.

## Rules worth keeping

- **The falls are measured on our own series, not Cotality's hedonic index.** The series is the median estimated
  value (AVM) of all dwellings in Sydney, Melbourne, Brisbane, Adelaide and Perth, houses and units, chained month
  to month with each leg weighted by its value times its dwelling count the month before. It tracks the published
  index closely on the two biggest falls (2017-19: ours -9.1% over 19 months, Cotality's -8.6% over 19; 2022-23:
  ours -9.9% over 9 months, Cotality's -8.1% over 9) and less well on the early ones, because estimated values
  start in 1980 for Sydney, Melbourne and Brisbane only, 1983 for Perth and 1993 for Adelaide. The footnote says so.
- **It ends where our data ends.** Coolabah's chart used Cotality's daily index to 12 November 2026 and called 2026
  the worst fall on record (-8.8%). Our monthly files run to August 2026, where the fall is -4.6%, four months in.
  The page does not claim "worst ever"; it says what the data shows. The headline changes by itself as months arrive.
- **July 2018 is bridged.** It is the first month of the Forge's own files and its estimated values sit well off
  the months either side (Sydney houses 986k, 1,098k, 974k). Left alone it reads as a false peak.
- **A zero is a blank.** The history file writes 0 for the months before a capital's valuations begin.
- **1980 is not a peak.** A fall whose "peak" is in 1980 is the start of the series and is left out.
- **Growth uses the 12-month median sale price of houses**, the measure behind the Data Extractor's long-term
  growth rate. Rolling: the 10 years to each December. Long term: from the capital's first median on record, shown
  once there are 8 years of it (the Suburb Scoring rule). A capital appears when it has enough history, so the
  early years have fewer bars.
- A near tie (a quarter of a point) is described as a tie, not a ranking.

## Regional growth (`?view=regions`, 2026-11-27)

**Two designs from 2026-12-02: the Bar race and the Swarm.** Van, of the six samples: "keep the bar and swarm samples
and remove the others". State panels, Map, Rank lines and Heatmap are gone from the page, with everything only they
used: the growth colour scale (`rScale`, `rScaleKey`, its nine tokens a ground and `--land`), `rNote`, the style
rules `.cy-rnote`, `.cy-states.pick` and `.cy-syear`, the registry options `showNote`, `year` and `states`, a
frame's returned count, `assets/geo/au-regions.json` and `scripts/build-region-map.mjs`. A link that still says
`design=states|map|ranks|heat` opens the Bar race. What is written below about those four is the record of what was
tried; git has the code (`f3f1ec1` is the last commit with all six).

Asked by Saskia via Van for Davie: the "which capital is ahead" race with the top 100 regions by population,
filterable by population, smooth v workforce and capital v regional. Saskia: urban areas (SUA) for the bigger
regions, then the biggest councils not inside the SUAs already included. Hub first; OS later.

**On the slide.** The capitals view's controls (House/Unit, 7.5 / 9 / 10 years, Long term, Custom, Yearly/Total, Play
from 2007, speed, the year row, "Who led each year") plus six dropdowns:

| Dropdown | Options | URL |
|---|---|---|
| Regions | Top 100 urban areas · Urban areas 50k+, then councils · All urban areas, then councils (200) | `list=top\|mixed\|all` |
| Price | Councils it covers · Suburbs inside it | `price=councils\|suburbs` |
| Market | All · Smooth · Workforce · Not typed | `market=smooth\|workforce\|untyped` |
| Area | All · Capitals · Regional | `area=capitals\|regional` |
| People | All sizes · 1M+ · 250k–1M · 100k–250k · 50k–100k · 25k–50k · Under 25k | `pop=1m\|250k\|100k\|50k\|25k\|small` |
| Show | Top 10 · Top 20 · Top 50 · All (default from 2026-12-02; Top 10 until then) | `show=10\|20\|50\|all` |
| Design (right of the first row) | Bar race (default) · State panels · Swarm · Map · Rank lines · Heatmap | `design=bars\|states\|swarm\|map\|ranks\|heat` |

`mode`, `years`, `growth`, `type`, `speed`, `play`, `theme` and `embed` work as on the capitals view. Every region
wears its **state's** colour at full strength, a capital and a country town alike (below); the name is always beside
the bar or in the tooltip, so colour never works alone. The x-axis fits the bars on screen each year, because one
mining-boom town would otherwise flatten every other year. Present from this tab shows it alone; the arrows still
switch only falls and growth.

### State colours, pacing, Top 50 / All and the designs (2026-11-30)

Saskia's asks from the 29 Nov research meeting, ahead of her client presentation on Thursday 3 Dec; Van: "make them
look good, pleasing to eyes and something eye catching".

**State colours** ("aligned with what people intuitively think of when they think of the states"; "Melbourne and
Victoria need to be a different color … matching with the New South Wales coloring too much"; "make Tasmania like
orange"). The eight tokens `--syd … --cbr` on `.cy` are now one colour per state, worn by its capital and by every
region in it. They are page-wide, so **Rolling capital growth follows** (its bars and its "Who led each year" strip
read the same tokens); the falls view uses `--c1 … --c5` and is unchanged.

| State (token) | Dark ground `#171B24`: old → new | Light ground `#FFFFFF`: old → new |
|---|---|---|
| NSW (`--syd`) | `#98C6EB` blue (unchanged, celestial blue 300) | `#318DD8` (unchanged, 600) |
| VIC (`--mel`) | `#00A3CC` → `#AB36AB` purple (purple 600) | `#00627A` → `#AB36AB` |
| QLD (`--bne`) | `#CA1637` maroon (unchanged, red 600) | `#810E23` (unchanged, red 800) |
| SA (`--adl`) | `#AB36AB` → `#3E7967` eucalyptus (500) | `#AB36AB` → `#5DAC96` (300) |
| WA (`--per`) | `#88C072` green (unchanged, green 400) | `#4D7F39` (unchanged, 700) |
| TAS (`--hba`) | `#3E7967` → `#F59700` orange (yellow 600) | `#5DAC96` → `#E08A00` (yellow 700) |
| NT (`--drw`) | `#F59700` → `#00A3CC` bright blue (600) | `#E08A00` → `#00627A` (800) |
| ACT (`--cbr`) | `#5A6BED` cobalt (unchanged, cobalt 400) | `#233AE7` (unchanged, 500) |

They are the **same eight steps of the brand's tone ramps** the page used before (a chart colour must be a ramp step,
`.claude/skills/performance-property-brand`), handed to different states: Victoria takes the purple Adelaide had,
Tasmania the orange Darwin had, South Australia Hobart's eucalyptus, and the Northern Territory (four regions) the
bright blue nearest Sydney's. Over all 28 pairs the dataviz palette validator gives colour-blind separation 8.4 and
normal vision 15.5 on the dark ground, 8.0 and 15.6 on the light (where SA's and TAS's steps are 2.7:1 against white,
as Hobart's and Darwin's were: every bar carries a name). A first build used eight hexes from outside the ramps
(better all-pairs figures, off brand); it was replaced before it shipped. A region no longer fades to
half strength (`rCol`; `mixHex` is gone): the half tint halved the separation between states. A **state key** sits at
the right of the title: eight chips with the state codes (`#rStates`, static markup that reads the tokens), shared by
every design, with one line under it from the design (`#rKey`).

**Pacing** ("have it move really fast but then pause so you can actually see … pause when they're at their actual
answer"). Regional growth only; the capitals race keeps `SPEEDS` and its linear glide. `R_PACE` (move / hold, ms):
slow 900 / 1600, normal 600 / 1000, fast 350 / 600; easing `cubicOut`. `rPlay` is a timeout chain: show the next
year (the design moves for `move`), wait `move + hold`, again. The last year holds too before the button turns back
to Play. Pressed on a year already on screen, the first move starts at once; sent back to 2007 from the end, 2007 is
held first. A new speed mid-run carries on from the year showing after one hold at the new speed. The slider and the
year labels stay instant. `?speed=` is unchanged.

**The bar race ("Design 1").** The page now ranks the regions itself each year and hands every bar its row (a place
axis 1, 2, 3 …, each bar's data item keyed by region id, so ECharts moves a bar straight to its new row). Before
this the order was left to ECharts' `realtimeSort`, which ranks by the length of the bar drawn: **a region with a
fall sat among the rises of the same size, and a region with no figure could take a row** (visible on the 200 list
in every year with falls; the check now tests the order in all 37 years). The rows are fixed for a draw at the most
bars any year shows:

| Bars | Layout |
|---|---|
| up to 26 (Top 10, Top 20) | one column, every name; bars 24px at most |
| 27 to 52 (Top 50) | two columns of names, "Places 1 to 25" / "Places 26 to 50" above them, 9.5px names |
| 53 to 110 (All on a 100 list) | one column of thin bars: 2px with a 1px gap at 100, place numbers 1 / 25 / 50 / 75 / 100 on the left |
| over 110 (All on the 200 list) | two columns of 100 thin bars, the same scale in both |

A capital is marked by an ink dot and a heavier name in ink; the leader by a heavier, slightly larger figure. On thin
bars only the leader and the capitals are named, at the bar's end, where they fit (ECharts hides a label that would
sit over another); the key line says so. Every row answers to the pointer, not just the bar: the tooltip names the
region, its state, whether it is a capital, the figure, what the figure is and its place. Figures are in ink, never
in a state colour; bar ends are rounded 4px at the data end; a hairline marks zero when there are falls. The one
name too long for its room (St Georges Basin–Sanctuary Point) is set whole and a little smaller instead of cut
short. The year is a single large, faint readout behind the plot (`#rYear`, restyled; "Aug" small above "2026") and
steps up as it turns. The count ("Top 10 of 100 regions with figures") moved from the chart's top right corner to the
right of "Who led each year", clear of the leader's label.

**The Design dropdown and its registry.** `#rDesign` (`?design=`; anything unknown is the bar race) picks how the
chart area is drawn. `drawRegions()` works out the regions, the years and the colours once and hands them to the
design; `rShowFrame()` keeps the shared chrome (the year, the play line, the strip, the count) and calls the design
for the year. Switching disposes the old design and keeps the year on screen.

```js
R_DESIGNS[key] = { label, needsShow, showNote, key, year, states, init(host, ctx), frame(ctx, quick), dispose() }
ctx = { ids, frames, at, fills, total, tokens, pacing, show, regions, figure, measure }
```

`needsShow: false` switches the Show dropdown off with a title saying why; `key` (optional) is the line under the
state key; `year: false` (optional) hides the large year, for a design with its own time axis. `init` runs on every `drawRegions()` (a
control, the ground or Present changed), never per year; `frame(ctx, quick)` draws year `ctx.at`, at once when
`quick`, otherwise over `ctx.pacing.move` ms with `cubicOut`; `dispose` empties the host. An ECharts design keeps its
instance in `rChart` (the page resizes it and closes its tooltips). The full contract is the comment above
`R_DESIGNS` in the page. Each design lives between `/* ── design: <key> ── */` and `/* ── end design: <key> ── */`;
all six are built: `bars` in phase 1, `states` and `swarm` in phase 2, `map`, `ranks` and `heat` in phase 3 (both below).
`showNote` and `states: false` (optional) came with phase 3: the first is what Show's title says for a design that does
not take every choice as given, the second hides the state key where a mark's colour is not its state. While designs
were still to come a stand-in showed their name and "Coming next" (`rComingNext`, `soon: true`, `?designs=all`); it
went with the last placeholder, and `?design=<anything unknown>` is the bar race.

**Data: `forge_cotality` / `cl_region_history`**, built by `node scripts/build-cl-region-history.mjs` (dry run writes
`scratch/_mc-regions/cl_region_history.json`; `--write` stores it). `data.lists.top|mixed|all` (ids), `data.regions[id] =
{ name, kind: capital|sua|lga, st, pop, type, city?, v? }`, `data.months`, `data.minSales`, `data.pop`, `data.match`.
`v.lga|sub.H|U = { s, d }`: values in $100 on `data.months` from index `s`, null where blank. Capitals carry no `v`.
About 560 KB. Unlike the capital history it **needs a re-run after each Cotality month** (the page cannot read 30,000
suburb rows live); until then the race stops at the row's `to` month. The script reads the Forge through the Supabase
CLI (`supabase db query --linked`, read-only SELECTs, one stored month at a time) and caches each source under
`scratch/_mc-regions/cache` (`--fresh` re-reads the Forge months).

**Rules (decided 2026-11-27):**
- **Lists.** *Top 100 urban areas*: the 100 most populous of the 103 ABS Significant Urban Areas (ASGS Ed. 3), by
  2025 ERP (sum of SA2s). *Urban areas 50k+, then councils*: every SUA of 50,000 people or more (31), then councils
  (ABS LGA 2025, ERP 2025) from the most populous down, until 100. A council is **inside** an included SUA when at
  least half of its people (Census 2021 mesh-block counts) live in it, and is then left out; councils mostly inside
  a smaller SUA, and unincorporated areas excluded, are eligible. *All urban areas, then councils (200)* (added
  2026-11-30, Van: "follow her rule, add an option for 200"): Saskia's rule as she wrote it. Every SUA with people
  (102), then councils from the most populous down, until 200, leaving out a council when most of its people (Census
  2021) live in SUAs, counting all of them together. The 98 councils run from Mid-Coast (99k) down to Glen Innes Severn
  (9k). At 100 this rule leaves no room for councils, because the SUAs alone are 102. 21 of the councils hold 25–49% of
  their people in a listed SUA, so a town and its council can both appear (Gympie and Gympie (council)).
  A council's name says which one it is where it would otherwise be read as another region: its ABS name with the state
  where another council in the row shares the name (Central Coast (Tas.), Latrobe (Vic.) / Latrobe (Tas.)), and
  "(council)" where an urban area of the same name sits in one of its lists (Gympie (council)). The year-row codes
  leave the bracket out.
- **Capitals** use the capital series of Rolling capital growth (`cl_capital_history` + `forge_cl_suburbs` level
  capital) under both measures, so they match that chart figure for figure. Canberra is the "Canberra - Queanbeyan" SUA.
- **Councils it covers**: the Cotality 12-month median of each council a region covers, chained as a weighted geometric
  mean of each council's growth, weighted by the region's people in that council (Census 2021). A council region is its
  own council's median. Cotality council names are matched to ABS 2025 names with the `canonLga` rule plus seven renames
  (Moreland → Merri-bek, Nambucca → Nambucca Valley, Western Plains → Dubbo, Mallala → Adelaide Plains, Port Pirie City
  and Dists → Port Pirie, Lower Eyre Peninsula → Lower Eyre, Break ODay → Break O'Day); three old names stay unmatched
  (Botany Bay, Rockdale, Gundagai).
- **Suburbs inside it**: the Cotality suburbs whose ABS suburb (SAL 2021) has most of its people inside the region,
  chained as a weighted geometric mean of each suburb's growth, **weighted by sales** (the mean of its 12-month sales at
  the two ends of each step). Cotality suburbs are matched to ABS suburbs by state and name; a name used twice in a
  state is settled by postcode. Match: 9,077 of 9,111 Cotality suburbs with a median (99.6%), 100% of the latest
  month's sales.
- Both measures chain only places with a median at both ends of a step, so a place joining or leaving does not move
  the line; where two stored months share no place, the line restarts and the earlier figures are dropped.
- **Too few sales = blank, never zero.** A region's figure for a month is blank when the places behind it have fewer
  than 20 sales in the 12 months, or (councils) when the councils with a median hold less than half its people. A
  frame needs a figure at both ends of the window.
- **Months stored**: every June and December from 1980, plus the latest month and the month six from it for the 30
  years before it (all a window from a December or the latest month can reach). So **a custom period rounds to the half
  year** here (8.3 → 8.5), unlike the capitals view.
- **The join** is the capital history's: CoreLogic history to June 2018, the Forge from July 2018, no rescaling. The
  step across it (June to August 2018, against the months around it) is about 1% for the typical region; a handful of
  small places step much more (`node scratch/_mc-regions/tools/validate.mjs` lists them).
- **Smooth v workforce**: the 36 Runway v Demand markets, read from `tools/runway-demand.html` (`RAW`) at build time.
  A capital takes its own type; each regional market is one council (the codes `scripts/ingest-abs-population.mjs`
  uses) and types the council region, and the SUA holding at least half of its people. Albury and Wodonga share one
  SUA; Ipswich falls in Brisbane, Rockingham and Mandurah in Perth (no disagreements). 32 regions typed in each list;
  the rest are "Not typed".
- **Population bands** from the real spread: under 50k holds 69 of the top 100 urban areas, so it is split at 25k.

**Method check** (`scratch/_mc-regions/tools/validate.mjs`): both measures built for the eight capital SUAs land within
about half a point a year of Cotality's own capital-city median on 10-year rates (councils 0.45, suburbs 0.59 points on
average over 104 comparisons). Darwin's suburbs measure runs well above the capital in the 10 years to 2010 and 2015,
when the NT history is short.

### The capitals race's order, State panels and Swarm (2026-11-30, phase 2)

_State panels was removed on 2026-12-02; the capitals race's order and the Swarm stand._

Phase 2 of three, for the same Thursday; Van: "you don't need to use a bar", and his own idea, "two or three [races]
based on region or states". Hub only, not committed.

**Rolling capital growth ranks its own bars.** The capitals race had the fault the regional bar race had before
phase 1: ECharts' `realtimeSort` ranks by the length of the bar drawn, so a capital with a fall sat above capitals
with a smaller rise (houses over 9 years: 2019; units over 9 years: seven of the years 2018 to 2024; more with a
short custom period). `showFrame()` now sorts the eight by the figure and gives each bar its row on a place axis
(1 to 8; every data item is keyed by its capital, so ECharts slides a bar to its new row). A second, unseen bar
series on an unseen 0 to 1 axis carries the names, so each name rides its own bar's row at the left edge. A capital
with no figure yet keeps its name, below the ranked ones, with no bar. The look, `SPEEDS`, the linear glide (0.72 of
a year's time) and the URL parameters are as they were. Two things differ: a bar changes row over the whole glide
(the old axis re-ordered in 0.8 of it), and a fall's rounded end is now its data end, the left one. `barsFor()` still
answers in the `CITIES` order (older checks read it so).

**State panels (`design=states`).** One small race per state, the panels set out as a tile map of Australia: four
columns of one width (292px on the 1192 x 335 chart area, 8px apart) and three rows holding 4, 6 and 5 lines.

| | col 1 | col 2 | col 3 | col 4 |
|---|---|---|---|---|
| row 1 | WA | NT | QLD | QLD |
| row 2 | WA | SA | NSW | NSW above, **ACT** set into the corner |
| row 3 | the year | SA | VIC | TAS |

- **A tile**: a chip in the state's colour and the state's name; then its regions in the order of the year's
  figures, as many as it has rows for (WA 12, NT 4, SA 13, QLD 8 in two columns of four, NSW 8: six, then two above
  the ACT, ACT 1, VIC 5, TAS 5; 56 at most), and "+n more" at the right of its heading for the rest. The tile's ground
  is a wash of the state's colour (the token at 10%).
- **A row**: the name (right-aligned in a 120px column, 10.5px; a name too long is set smaller, whole, down to 8.5px,
  and the one still too long takes two lines), the bar in the state's colour (9px on a 15px row, rounded at the data
  end only), the figure at its end in ink. A capital: an ink dot and a heavier name, as in the bar race. The leader
  of the whole field: a heavier, larger figure.
- **One scale for every tile**, so bars compare by length across states: the largest number of px per unit at which
  every bar on screen, with its figure, fits the 152px beside the names. Like the bar race's it follows the year.
- **Falls**: a tile with a fall on screen moves its own zero line right to make the room and shows it as a hairline;
  the scale is still the one. A fall runs left from that line, its figure sits right of the line.
- **A broken bar**: a figure far above the rest (a mining council in a boom) would flatten every bar in every tile.
  With n = one sixteenth of the bars on screen (rounded down), any of the n largest whose figure is more than twice
  the next one down (the n+1th) runs the whole room with a slanted break near its end; the rest set the scale; its
  figure is still its true figure; every whole bar is at least 14px shorter. The key line adds "a broken bar runs
  past the scale" when the run has one. It never happens on the 100 list for houses; it does on the 200 list in the
  mining-boom years.
- **Empty**: a state with no region under the filters keeps its tile, quiet (the plain tile token, a faint chip, a
  muted name, "No regions in this view"); one whose regions have no figure yet says "No figures for 1991".
- **The year**: the tiles cover the corner where the page's large year sits, so this design sets `year: false` and
  draws the year itself in the cell under Western Australia (`.cy-syear`, the same words and the same step as the
  page's, through `rYearInto`).
- **Movement**: a row glides to its new place and length over the move, its figure counting; a row coming in grows
  where it lands and fades up; one going out fades where it was.
- **Tooltip** on the whole row: region · state (· capital city), the figure and what it measures, "Place 2 of 20 in
  VIC · 14 of 98 overall".
- `needsShow: false`: a tile shows the rows it has room for, so Top 10 / 20 / 50 / All has nothing to set. `frame()`
  returns how many regions are on screen and the count reads "47 of the 100 regions with figures".

**Swarm (`design=swarm`).** No bars: one lane per state in the order of the state key, one growth scale along the
bottom, every region a dot at its figure.

- **A dot**: the state's colour inside a 1.5px ring of the ground; its area follows its people (radius 16px for the
  most populous region in view, the rest by the square root of their people, none under 3.5px). So the capitals read
  as the large dots and most towns sit at the smallest size. The dots are smaller only when some year has more swarm
  than chart (see "No two dots overlap" below); on the lists as they open they are full size.
- **The scale is fixed for the whole run**, so a dot moves only when its figure does. It is wide enough that in no
  year more than 3 dots in 100 are off either end, in round steps, zero included; an extreme no more than one step
  past an end stretches the scale to take it in. Figures further off wait in a shaded margin at that end, labelled
  "over" or "under" the last step, and keep their true figure in the tooltip and in the leader's name. So a mining
  town cannot flatten the rest.
- **Where a dot stands**: the largest first (a capital holds its state's line), then the list's order; each takes
  the free spot nearest its state's line, clear of the others ring to ring. The same figures always give the same
  picture. A dot is always at its figure: none is moved sideways.
- **No two dots overlap (2026-11-30, Van: "fix the swarm overlap").** Before, a dot whose lane had no free spot left
  at its figure stood on its neighbours rather than leave the lane: 180 pairs over the years of the 100 list, 1,156
  over the 200 list. A lane is now where a state's cloud is centred, not a wall. A state's dots fill its own lane
  first; a dot with no free spot left there takes the free spot nearest its state's line **beyond the lane**, clear
  of every dot already placed whatever its state, and inside the chart. So in a year when a state's regions bunch at
  one figure its cloud stands taller than its lane, in room its neighbours are not using, and the colours keep the
  states apart. About 1 dot in 20 stands beyond its lane over the years of the 100 list, 1 in 10 on the 200 list.
  With room to spare (a filter that leaves few dots) nothing changes.
  Should some dot in some year have no free spot anywhere in the chart at its figure, the dots are drawn smaller
  until every one has: first the towns, which are the crowd (the smallest dot comes down from 3.5px towards 2, the
  cities keeping their size), then every dot by the same share; each is found by halving, six times. That happens
  under filters that leave many dots of one size (People: under 25k on the 200 list draws every dot at about 0.4 of
  full size), not on the lists as they open. Tried first and dropped: only making the dots smaller (the towns came
  down to 1.6px on the 200 list and the swarm was lost), and moving a crowded dot sideways (too little room gained).
- **Lanes**: a lane is two halves, above and below its line. A half wants what the swarm stands off the line in its
  tallest year (and 1px), never under half the lane's least (22px, or its largest dot plus 6). Height left over is
  shared equally (a filter that leaves a few dots gives even lanes). When there is not enough (the full lists), the
  halves share the height in proportion to their needs, none under its least and none over its want; **the outer
  halves of the top and bottom lanes count for 1.5 of their need**, because a cloud there has no neighbour to stand
  in (without it the top lane's cloud is flat against the top of the chart and hangs in a string below its line). A
  lane with no region under the filters is kept, its name faint.
- **Blanks**: a region with no figure that year fades out where it was, and fades back in where it returns.
- **Named**: the leader and the laggard of the whole field with their figures (the leader heavier and larger), and
  the capitals. Each name goes right of its dot, left, above or below, whichever covers the fewest dots, never over
  another name or off the chart; ink on a halo of the ground.
- **The median** of all regions with a figure: a vertical line with "Median 42%" at its top, which counts as it moves.
- **Tooltip**: the nearest dot within 8px answers (most dots are 7px across; among dots the pointer is inside, the
  smallest): region · state, the figure and what it measures, "21,000 people · Place 70 of 199".
- `needsShow: false` (every region is drawn); the page's large year stays behind the plot.

Both are drawn by the page itself in SVG, so they are sharp at any Present or embed scale and need no resize. Both
move with `rGlide` (one animation frame loop, `cubicOut` over `ctx.pacing.move`); the slider and the year labels
paint at once.

**Added to the registry contract** (the comment above `R_DESIGNS`): `frame()` may return how many regions it has on
screen when that is not all of them, for the count under the chart; and the kit a design the page draws itself can
use: `rSvg`, `rGlide`, `rTip` and `rTipHtml` (a tooltip dressed as the bar race's, `.cy-rtip`), `rFig`, `rWide`,
`rNice`, and `rYearInto` (the large-year code moved out of `rShowFrame` so a design can set a year of its own).

**Drawn again when the chart area changes, or a font lands (`rAgain`, every design).** A design is built for the
chart area as it is at that moment, with the text widths it measures then. Found by the phase 2 check: about one
page load in 24, the first draw came before the footnote's font, so the footnote stood on two lines, the chart area
was a line taller (350px for 335), and the design, the bar race included, stayed built for the wrong height once the
footnote wrapped. A `ResizeObserver` on the chart area and the fonts' `loadingdone` event now call `drawRegions()`
again (open tooltips are closed first); the year on screen is kept, and Play carries on. `rWide` measures on its own
canvas each time, because a width kept from before the font arrived is the fallback font's. The capitals and falls
charts have no such redraw (their footnotes are a line or two and were not seen to shift).

### Map, Rank lines and Heatmap (2026-11-30, phase 3)

_All three were removed on 2026-12-02. This section is history._

Van: "you don't need to use a bar, look online and see if there's other way to visualize this"; "make them look
good, pleasing to eyes and something eye catching". Three more designs, so the dropdown now offers six and nothing is
"to come". All three are drawn by the page itself with the phase 2 kit and move with `rGlide` (`cubicOut` over
`ctx.pacing.move`, still for the hold).

**Growth as a colour (`rScale`, shared by the Map and the Heatmap).** On a map a dot's place already says which state
it is in, and a heatmap's rows are grouped by state, so in these two designs colour is free to show growth, and the
state key steps aside for the scale's own legend (`states: false`). The scale is diverging and classed, nine classes:

| | falls, mild → deep | reads 0% | rises, mild → strong |
|---|---|---|---|
| token | `--dn1` `--dn2` `--dn3` `--dn4` | `--flat` | `--up1` `--up2` `--up3` `--up4` |
| reads as | amber, orange, red, deep red | grey | green, cyan, indigo, purple |
| dark ground | yellow 200, yellow 600, red 400, red 600: `#FFD899` `#F59700` `#ED5A75` `#CA1637` | brand Dark Gray `#63666A` | green 400, bright blue 400, cobalt 400, purple 600: `#88C072` `#47DAFF` `#5A6BED` `#AB36AB` |
| light ground | yellow 400, yellow 700, red 500, red 700: `#FFB947` `#E08A00` `#E72347` `#A5122D` | brand Light Gray `#D9D9D6` | green 500, bright blue 500, cobalt 400, purple 600: `#71B357` `#00C4F5` `#5A6BED` `#AB36AB` |

**Every class has a colour of its own (2026-12-01).** Until then each arm was one hue in four shades (red for falls,
bright blue for rises), and Van found the shades "hard to differentiate": the nearest two sat 6.4 apart on the dark
ground and 8.1 on the light (the dataviz validator's measure, OKLab distance × 100). Now a fall runs warm as it
deepens (amber, orange, red, deep red) and a rise runs cool as it strengthens (green, cyan, indigo, purple), so warm
or cool still says fall or rise and the colour itself says which class. Every colour is a step of the brand's tone
ramps (the two greys are the brand's secondary greys). A map and a heatmap put any two classes side by side, so the
sets were searched over all 36 pairs, not only neighbours (`node scratch/_mc-regions/scale-search.mjs`, a set scored
by `node scratch/_mc-regions/scale-eval.mjs`, candidates photographed on the real page by `node
scratch/_mc-regions/scale-try.mjs`): the nearest pair is now 13.3 on the dark ground (the two reds) and 12.7 on the
light (amber and orange), both in the falls, which are few; the four rises, most of every picture, are 18 or more
from each other. For red-green colour blindness the nearest pair is 7.0 and 6.1 (the validator's floor is 6 where
something besides colour carries the figure: here the legend, the tooltip and the named leader and laggard). What
was given up: an arm no longer runs light to dark in order, so the order of the classes is read from the legend.
Tried and dropped: green, teal, cyan, indigo for the rises with purple for the deepest fall (the brand's eucalyptus
sits too near its green and its grey, and three of the four read as blue); a rise arm that brightens from indigo to a
pale mint (7.7 from the mild fall's amber); an ochre for the second fall on the light ground (muddy beside the
orange); a lighter purple (400) for the strongest rise on the dark ground (13.9 from the red of a fall, where the
600 is 18 or more from every fall). `--land` is the map's states (a wash of the ink).

The stops are **fixed for the whole run** (worked out again only when a control changes the regions, the measure or
the period), so a boom year looks like a boom year. Each arm has its own step, because falls are fewer and shallower
than rises and one step for both would put every fall in a single class: the step is a third of the figure that four
in five of the run's rises (or falls) stay under, taken to the nearest of 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8 × a power of
ten. The classes of rises are then under 1 step, 1 to 2, 2 to 3, and 3 or more; falls likewise. With fewer than one
fall to a hundred rises (Long term; the capitals alone) there is nothing to take a step from and the falls take the
rises' step, 25 at most (a price cannot fall by more than 100%, and the deepest class must be one a figure can
reach). A figure that reads 0% at the precision shown (0 decimals for total growth, 1 for a yearly rate) is the grey.
`rScaleKey` draws the legend: what the colour measures, nine swatches (the grey a sliver between the arms) and the
stop under each join.

**Design: Map (`design=map`).** Every region is a dot where it is, on the eight states as soft shapes with a hairline
of the ground between them.

- **Two maps.** Three in four of the regions sit in the south-east, a few pixels apart at the scale of the whole
  country. So that corner (137–154°E, 24.6–39.4°S: Whyalla to Byron Bay, Bundaberg to Wilsons Promontory) is drawn
  again beside the map 2.2 times larger, in a framed panel, its extent boxed on the whole map and joined to the panel
  by two hairlines. The dots keep their size in both, so only the distances grow. A region in the corner is on both
  maps and both answer to the pointer.
- **Projection.** Flat, with east–west drawn at the cosine of the middle latitude of the states' bounding box (27°S):
  `x = x0 + (lng − west) · cos · k`, `y = y0 + (north − lat) · k`, `k` set so the country (or the corner) is as tall
  as the chart area less 8px. The bounding box is read from the asset's shapes, so nothing about the country is
  written into the page except the corner's four numbers and where each state's name sits.
- **Dots.** Colour is the growth class. Area follows people (the most populous region 12px in radius, none under
  3.5), the largest drawn first, each inside a 1.5px ring of the ground. A region with no figure that year is a faint
  hollow ring. On the dark ground a dot in the strongest class of either arm wears a soft halo of its colour, so a
  boom year lights up; on the light ground, where that class is already the darkest mark, there is none (it read as
  a pale ring round every dot). When the years play a dot's colour glides to its new class over the move, with a small swell when its class changes
  (a dot whose class stays is not touched); a dot losing its figure keeps its colour while it fades to hollow.
- **Names.** The capitals, each once: in the corner's panel when it is there, else on the whole map. The leader and
  the laggard of the year, with their figures, and an ink ring on their dots. A name takes the seat beside its dot
  that covers the fewest dots (right, left, above, below, then the four corners), never over another name, and off
  the states' names when it has the choice; where every seat is taken it stands a line or two off, joined to its dot
  by a hairline. A name in the panel may run out over the panel's right edge, across the sea, as far as the legend.
- **Legend**, top right over the page's large year: the scale, then what a dot's size means (a round number of
  people for the largest size, "under n" for the smallest) and a hollow dot.
- **Tooltip**: the nearest dot within 8px on either map (among dots the pointer is inside, the smallest; of two as
  small, the nearer centre): region · state, the figure and what it measures, "n people · Place p of N". Its chip is
  the dot's own colour, the growth class (`rTipHtml` takes it as a fifth argument).
- `key` reads "Dot area: people · colour: growth", and adds **"a council's dot is at the middle of its area, not on
  its town"** when the list has councils: that is the known limit of the asset's points for a large council.
- `needsShow: false`, `states: false`; the page's large year stays.

**The map asset: `assets/geo/au-regions.json`** (49 KB; fetched only when the Map is first picked, then kept in
memory; `?v=` is the day it was built, a constant in the design that must change with the file).
`{ source, built, states: <GeoJSON FeatureCollection, 8 features, properties.name = 'NSW' … 'ACT', MultiPolygon, lng/lat>,
points: { '<region id>': [lng, lat] } }`. It holds a point for every urban area and every council (648), so a new
list needs no rebuild. An urban area's point is the middle of its largest part; a capital's is its city centre; a
council's is the middle of its area. Rebuild with `node scripts/build-region-map.mjs` (`--check` reports and writes
nothing): it reads the ABS map service (`geo.abs.gov.au`: ASGS 2021 states and Significant Urban Areas, ASGS 2025
Local Government Areas, generalised), drops island specks and the island territories, and refuses to write if the
states or the points look wrong. **Source and licence:** Australian Bureau of Statistics, Australian Statistical
Geography Standard (ASGS) Edition 3, CC BY 4.0; the slide's footnote already credits the ABS. No Cotality figure is in
the file. While it loads the chart area says "Loading the map…"; if it cannot be had it says so quietly, the rest of
the slide keeps working, and picking another design and then Map tries again (a redraw does not, so a failure cannot
loop).

**Design: Rank lines (`design=ranks`).** A bump chart: the years across, a region's place among all regions with a
figure that year down, 1 at the top.

- Only the regions in **the top N of the year on screen** are drawn (N from Show: Top 10 or Top 20; **Top 50 and All
  draw the top 20**, and Show's title says so through `showNote`), each as one smooth line in its state's colour,
  traced back through every year it has a figure: "this year's leaders, and how they got here". A year with no figure
  breaks the line.
- The rows are the places 1 to N, evenly spaced. Every lower place shares a thin band under them (marked at 50 and
  100, or 100 and 200), where a line is drawn fainter, so a climb from deep in the field is seen without the rows
  stretching to place 200.
- **The past steps back (2026-11-30, Van: "fix the rank lines tangle").** Twenty lines traced through 37 years in
  full strength were a tangle. A line is now whole for the 2 years before the year on screen, fades over the 4 before
  those, and before them is drawn at 0.14 of its strength (`KEEP`, `FADE`, `PAST`): the eye gets "who leads now and
  how they came up", with the older history as a quiet ground behind. It is one mask over the lines (`rRanksPast`,
  filled by the gradient `rRanksTail`, whose two ends follow the year shown), so nothing is redrawn as the years
  play. **Pointing at a line draws that one whole**, at any year, over the rest (a second path, `data-lit`, outside
  the mask). When every region has a row (Area: Capitals, or a short list) the lines are few and stay whole, with no
  mask. The key under the title says which: "each traced back, fainter with the years · point at a line for its
  whole path", or "each traced back · heavier name: a capital city".
- The lines are drawn **only as far as the year on screen** (a clip): a dot rides each line's end, and beside it the
  place, the name and the figure (a capital's name heavier, the leader's figure heavier). Played, the end runs along
  the line to the next year over the move; lines of regions that leave the top N fade as the newcomers' fade in.
  A jump or a scrub redraws at once. The years stop short of the right edge by exactly what the widest name needs.
- The years are named along the foot (every fifth, and the one on screen), so `year: false`.
- **A chip of the state key picks out that state's lines** and the rest step back; the same chip again clears it. It
  holds through years, play and control changes, and is gone when another design is picked. This is the one design
  that listens outside the chart area: the listener, the pointer on the chips and their faded look are put on in
  `init` and taken away in `dispose`.
- **Tooltip**: the year nearest the pointer of those drawn, then the line nearest it in that year: region · state,
  its figure and "Place p of N" in **that** year.
- `needsShow: true`; `frame()` returns how many lines are drawn, and the count reads "Top 20 of 100 regions with
  figures".

**Design: Heatmap (`design=heat`).** Every region in every year at once: a row is a region, a column a year, a cell
that region's growth to that year on the Map's scale and legend. A year with no figure is left as the ground.

- Rows are grouped by state in the state key's order, each group with the state's chip and name; inside a group, in
  the order of the latest figures, strongest first. A hundred rows are about 3px each and two hundred half that: a
  texture read a state at a time, with the pointer for the detail. A group is never under 12px (so the ACT's one row
  and the Territory's few can be seen and pointed at) and a row never over 22px. Cells are a pixel apart across, and
  down where a row is 5px or more. A capital's row carries an ink dot.
- **The cells are painted on a canvas** (2x at least), the names, years and outlines in SVG over it. As SVG rects,
  rows a pixel or two tall left hairline seams of the ground wherever a row's edge fell inside a pixel; on the canvas
  every edge is on a whole pixel and two rows share the edge between them.
- The years are named along the top (every fifth, and the one on screen); that year's column is outlined, and the
  outline glides to the next year over the move.
- **Tooltip**: the cell under the pointer, whatever its year: region · state, the figure, "Place p of N that year";
  the cell is outlined.
- `needsShow: false`, `states: false`; the large year stays, clear of the grid.

**Added to the registry contract and the kit.** `showNote` (what Show's title says for a design that does not take
every choice as given), `states: false` (hide the state key), and the count's wording for a design that takes Show
and returns a count ("Top 20 of 100"). Kit: `rScale`, `rScaleKey`, `rNote` (a design's own quiet message, `.cy-rnote`),
and `rTipHtml`'s optional chip colour. Removed with the last placeholders: `rComingNext`, `soon`, `.cy-rsoon` and
`?designs=all`.

**Polish across the six (same pass).** Axis-like text (years, places, the legend's stops) is 11px in the muted ink
in every design; names are ink on a halo of the ground; every tooltip is the one box (`.cy-rtip`, or the bar race's
ECharts tooltip dressed the same). A fall that rounds to nothing now reads "0%" in every tooltip, as it already did
beside the marks (`ctx.figure` follows `rFig`). Not changed: the Swarm's fixed scale still leaves its left end empty
in years with no falls; State panels still shows few rows for the eastern states. (The Swarm's overlaps and the Rank
lines' tangle, left open here, were fixed the same day: see "No two dots overlap" and "The past steps back".)

## In the presentation builder

`tools/presentation.html` lists both under Add embed ("Biggest falls since 1980", "Fastest-growing capital"). They
go in at the full slide (`EMBED_KINDS` entries with `full: true`, 1280 x 720).

## What the port needs

- A home for the 1980 to 2018 capital history (one store key; copy the hub row, 139 KB).
- The capital-level rows of `forge_cl_suburbs` (pp-os already keeps them).
- The page's arithmetic as a contracts module with tests: the chained index, the falls, the two growth rates.
- Regional growth (when OS gets it): the `cl_region_history` row as one store key (copy from the hub, re-copied after
  each monthly rebuild, hub first) and the region frames (`rFramesFor`), with the half-year rounding of custom periods.
- From 2026-11-30: the eight state colours (two sets, one per ground, as tokens; the capitals view takes them too), the
  regional pacing (`R_PACE`, move then hold, `cubicOut`), the page's own ranking of the bars (do not port
  `realtimeSort`: it misplaces falls), Top 50 / All, and the design registry with its `?design=` values
  (`bars`, `swarm`).
- From phase 2 (2026-11-30): the capitals race's own ranking (the same rule as the bar race: sort by the figure, a
  place axis, items keyed by the capital, the names on a second series); the **Swarm** as one block plus its kit
  (`rSvg`, `rGlide`, `rTip`, `rTipHtml`, `rFig`, `rWide`, `rNice`, `rYearInto`) and the style rule `.cy-rtip`.
  It needs no chart library: plain SVG the size of the chart area, moved by one animation-frame loop. In React it
  ports most simply as one component that owns an SVG ref and keeps the hub's imperative `init` / `frame` /
  `dispose` (the per-frame work sets attributes on about 200 dots; re-rendering them through state every animation
  frame would be slower and would change the easing). Rules worth tests in a contracts module, with no DOM: the fixed
  scale with its margins, the placing of dots in a lane, and the lane heights. Text widths come from a canvas
  `measureText`. (State panels, which shared this kit, was removed on 2026-12-02.)
- Phase 3 (Map, Rank lines, Heatmap) is not ported: all three were removed on 2026-12-02, with the growth colour
  scale and the map file.

## Checks (hub, in `scratch/`)

`_mc-check.mjs` drives both views as slide embeds in both grounds and compares every figure with
`_pres-charts/analyse.mjs`, which joins the history file and the Forge by itself. `_pres-embed-check.mjs` confirms
the builder lists the two embeds and loads without an error.
`_mc-regions/check-regions.mjs` drives Regional growth: the `cl_region_history` read is answered from the dry-run JSON by
request interception, everything else is live; expected figures are worked out from that JSON and the analysis join.
`_mc-regions/check-phase1.mjs` (2026-11-30, same harness in `p1-harness.mjs`) checks the state colours in both grounds,
that no region is tinted, the state key, Top 50 and All on the 100 and 200 lists (the order of the bars in every year,
the names, the tooltip for every row), the five `?design=` values and switching between them, the measured move and
hold at each speed, the easing, Present, `?embed=1` and the OS shade. `_mc-regions/shots-phase1.mjs` and
`shots-extra.mjs` take the pictures to judge by eye (`_mc-regions/shots-phase1/`).
`_mc-regions/check-phase2.mjs` (2026-11-30, the same harness; sections `a` to `e` can be run alone) reads what is on
screen from the chart's own elements and the designs' SVG and compares it with what each year's figures call for.
Capitals race: the drawn order in every year of nine settings, each name on its bar's row, falls left of zero, the
look, the glide and `SPEEDS`. State panels and Swarm, each for the 100 and the 200 list, houses and units, total and
yearly, every year: each tile's leaders in order with the right "+n more", one scale, the broken-bar rule, zero
lines, nothing over anything or outside its tile; one dot per region with a figure, at its figure on the scale, in
its state's colour, sized by its people, clear of every other dot and inside the chart, beyond its lane only when the lane is full at its figure, the margins,
the median, the names. Also: both grounds, six filters each, blanks fading out and back, the dropdown as a person
gets it, switching designs, the measured move and hold at each speed and the easing, a tooltip tried on every mark,
Present at 1920 x 1080 and the OS shade. `_mc-regions/probe-capitals-order.mjs` lists the years the capitals race
draws out of order (none now; `--old` runs the same reader on the committed page). `_mc-regions/shots-phase2.mjs`
takes the pictures (`_mc-regions/shots-phase2/`).
`_mc-regions/check-phase3.mjs` (2026-11-30, the same harness; sections `a` to `f` can be run alone) works every rule
out again, apart from the page's code, and compares it with what is on screen. `a`: the dropdown as a person gets
it, `?design=`, twelve switches (the year kept, nothing left behind, the SVG ids and the state key's listener gone
with their design, a glide cut short by a switch paints nothing afterwards), the map's file (fetched once, only when
the Map is picked; a 404; a slow file), and the redraw when the chart area changes or a font lands. `b`: the nine
tokens on both grounds and the stops for six settings. `c` Map, `d` Rank lines, `e` Heatmap, each for the three
lists, houses and units, total and yearly, every year, both grounds and six or seven filters: every dot where its
point projects, in its class's colour, sized by its people, hollow with no figure, the names by their dots and never
over one another; the lines drawn being the top N, each line's every point, the clip at the year on screen, the
state pick; every cell read off the canvas pixel by pixel, the row order and heights, the outline in every year.
`f`: the move and the hold measured from inside `rGlide` at each speed with the easing, stillness during the hold,
a tooltip tried on every region, line end and row, Present at 1920 x 1080 and the OS shade.
`_mc-regions/shots-phase3.mjs` takes the pictures (`_mc-regions/shots-phase3/`), `p3-contact.mjs` the six designs side
by side.

## Not checked yet

- Inserting the embed into a real deck and presenting it (needs an editor account; the check does not write to a deck).
- How an embed behaves in a deck's PDF or JPG export.
- The Swarm with a keyboard alone: its tooltip answers to the pointer only.

## Changelog

- 2026-11-17: first version, for Saskia's review before Thursday's planning session. Two views, an embed mode, the
  history row, the two entries in the presentation builder. Open with Saskia: whether to source Cotality's hedonic
  index so the falls match the published figures; long term or rolling 10 years for the growth chart; the AFR chart
  it was modelled on was described in the meeting but not seen.
- 2026-11-18: live, and in the Vault. Van asked for it to be pushed and made available in the Vault: a Vault window
  card and a search entry in `index.html`, both shown to whoever can open the Vault. The tool has NO registry key on
  purpose: the page is embedded in slides, and a key would let the page gate turn away a staff member presenting a
  deck when their group does not hold it. So the page opens for any signed-in staff member, and the card cannot be
  ticked per group. The app bar says "The Vault".
- 2026-11-18, later: it has a registry key after all. Van could not find it in Staff Groups and asked for every tool
  to be tickable there. Key `market-cycles` (sec `vault`) on the card and the search entry, so a group sees them only
  when ticked. The slide embed stays open to everyone: the registry entry carries `embedOpen`, and the page gate
  (`shared/auth-gate.js`) lets a page with that flag load when it is opened with `?embed=1`. Opened on its own, the
  page turns away a staff member whose groups do not hold the key. Median Prices got its key (`median-prices`) in the
  same change; until then both cards showed to whoever could open the Vault.
- 2026-11-18, polish (Van, with feedback passed on by Saskia). Fastest-growing capital: one colour per capital in the
  bars and in the year-by-year strip (tokens `--syd` to `--cbr` on `.cy`, a step of the brand tone ramps each, a set per
  ground; the Melbourne teal / Darwin orange / grey scheme is gone), and a Speed control beside the slider (Slow 2.4 s a
  year, Normal 0.9 s, Fast 0.45 s; `?speed=slow|normal|fast` presets it for a slide; changing it mid-run carries on from
  the year showing). Both charts: less text. Falls lost its paragraph and its three tiles (their facts are in the one
  line under the title: how far, how it compares at the same stage, how long the five took to regain their peak); the
  legend lines, the pace row, the footnotes and the growth subtitle are shorter; no label is set in spaced capitals.
  Nothing about the figures changed. Check: `node scratch/_pres-charts/analyse.mjs && node scratch/_mc-check.mjs` (32).
- 2026-11-19: Speed control re-paced on the owner's word. Fast is now what Normal was (0.9 s a year), Slow is unchanged
  (2.4 s) and Normal is a new step between them (1.5 s). The old 0.45 s Fast is gone. Normal is still the starting
  speed, so the chart now opens slower than before; `?speed=` keeps its three names.
- 2026-11-19, later (from the director and the research lead reviewing the chart): the growth chart is now called
  **Rolling capital growth** (page tab and the Presentation builder's Add embed entry; the on-chart headline stays).
  New: a **Rolling 7.5 years** window beside Rolling 10 years and Long term (7.5 is the middle of the firm's 6 to 9
  year holding period; `WINDOWS`, `?mode=roll75`), and a **Yearly / Total** switch (the yearly compounding rate, or
  the total growth over the window; `gTotal`, `?growth=total`). Total is switched off for Long term, where every
  capital's period has a different length. **Play starts at 2007** when pressed at the end (`START_YEAR`); the years
  from 1990 stay on the slider and Play from any other year carries on from there. Perth after 2018 was checked by
  hand against the medians and is right: on 10 years it stays seventh or eighth until 2024 because the window still
  holds the 2014 to 2019 fall; on 7.5 years it reaches third by 2025 while Melbourne goes from first (2019) to last.
  Parked, waiting for the data: marking each capital by year as buying (blue), holding (yellow) or selling (red).
  Check: `node scratch/_mc-check.mjs` (38).
- 2026-11-19, later still: **Buying tags** on Rolling capital growth. Each year, a blue "Buying" tag sits beside the
  figure of every capital the firm was buying in (`BUYING`, `buyingIn`; tokens `--buy` / `--buyink`, a cobalt step
  per ground), with a key on the line under the title. The years, from the research lead: Adelaide to 2021,
  Brisbane to 2022, Perth 2019 to 2025, Melbourne and Darwin from 2025. Taken from the director's words in the
  review, to be confirmed: Sydney in 2014, and 2015 as the first year for Adelaide and Brisbane. Hold (yellow) and
  sell (red) are to follow when the years are known; they go in the same place. Check: `node scratch/_mc-check.mjs` (40).
- 2026-11-19, afternoon (owner): the growth chart's headline is now "Rolling capital growth" (it was "The
  fastest-growing capital keeps changing") and the line under it is gone; the Buying key sits beside the headline.
  New **House / Unit** switch (`gType`, `?type=unit`): the same chart on the units' 12-month medians, which the
  history row and the Forge already hold for all eight capitals. The window buttons read "10 years", "7.5 years",
  "Long term" (the headline carries "rolling") so the year slider keeps its room.
  **Known and not yet fixed: the two sources do not meet at mid-2018.** The 12-month median steps where the history
  file (to June 2018) hands over to the Forge's own months (from July 2018): houses Melbourne about +10%, Perth +8%,
  Brisbane +4%; units Adelaide about -8%, Darwin -7%, Perth -6%. Any window that starts before July 2018 and ends
  after it carries that step (up to about one point a year on 10 years; the latest 7.5-year frames are clear of it).
  Rescaling the history to meet the Forge would, for example, make Melbourne houses in 2018 about 6.3% (second to
  Sydney) where the chart shows 7.3% (first). Sizing: `node scratch/_mc-seam-size.mjs`. A fix needs the research
  lead's call on the method. Check: `node scratch/_mc-check.mjs` (44).
- 2026-11-20 (owner): Rolling capital growth gains a **9 years** period and a **Custom** period. The period buttons read
  "7.5 years | 9 years | 10 years | Long term | Custom" (`WINDOWS`, `windowOf`); Custom opens a years box (any 1 to 30
  years, to one decimal, applied on Enter or on leaving the box; anything else is refused and the box goes back to the
  last good figure) and starts from the period on screen. `?mode=roll9` and `?years=N` preset them for a slide. The
  controls now take two rows, what to show and playing it, so the year slider keeps its width (about 890 px).
- 2026-11-20: **data check of "the biggest falls"** (`node scratch/_mc-falls-verify.mjs`, `_mc-falls-verify2.mjs`,
  `_mc-falls-levelled.mjs`). The stored history equals the CoreLogic file to the dollar (22,176 figures); the Forge
  rows run July 2018 to August 2026 for every capital and type with no gap or duplicate; the page's index and falls
  equal an independent recomputation. **Two breaks in the source, not fixed (waiting on the owner and the research
  lead):** (1) the mid-2018 join: the Forge's estimated values sit above the history's trend for Melbourne houses
  (+5.4%), Perth houses (+6.3%) and others, which takes about two points off the 2017–19 fall: shown −9.1% (second),
  levelled about −11.1% (the biggest, back in 28 months). Cotality's published capital-city figures also put 2017–19
  (about −10.1%) deeper than 2022–23 (about −9.6%). (2) July 2023: several capitals' estimated values step and stay
  (Melbourne houses −6.9%, Perth houses −4.0%, Adelaide houses −3.7% against the months either side), which only moves
  2022–23's recovery from about 21 to 24 months. The 2026 line, the other three falls and the pace row are unaffected.
  The 12-month medians the growth chart uses carry the mid-2018 join (see 2026-11-19) but not July 2023.
- 2026-11-20, later (owner: "apply the 2018 data fix to both charts but make it like an option, so I can show it to
  Saskia. So keep the original and the fixed"): a **2018 join** switch, **Original | Fixed**, top right of the slide,
  page-wide (both charts). Original stays the default and is unchanged. It shows for dev and admin only, never in an
  embed; `?join=fixed` presets Fixed for anyone, and the footnote then says the mid-2018 step is levelled.
  Fixed (`buildFixed`, `SF`, `D()`): for each capital, type and measure (estimated value, 12-month median), the Forge's
  months from July 2018 are scaled so that June to August 2018 moves at the average monthly rate of March to June
  (history) and August to November (Forge), and July is bridged between them. The falls index keeps the Original's
  weights and takes only each month's growth from the fixed figures, so only what crosses the join changes: 2017–19
  becomes the biggest fall (−11.2%, back in 28 months; Original −9.1%, 26), while 1989–90, 2008, 2010–12, 2022–23,
  the 2026 line and the pace row are exactly the Original's. Each fall keeps its Original colour across the switch.
  Growth chart: 10-year house rate to 2018, Melbourne 6.3% (Original 7.3%); to August 2026, Melbourne 3.1% (4.1%),
  Perth 5.6% (6.5%). The July 2023 step in the estimated values is not part of this fix. Check: `node
  scratch/_mc-check.mjs` (74).
- 2026-11-20, evening (owner: "make 9 years the default on the market cycles page"): the growth chart now opens on
  **9 years** (`gMode` default `roll9`, and the 9 years button carries `on` in the markup). `?mode=roll` still presets
  10 years; 7.5 years, Long term and Custom are unchanged. The deck's growth slide already shows 9 years and links to
  `?view=growth&mode=roll9`. Check: `node scratch/_mc-check.mjs` (75, with "opens on 9 years by default").
- 2026-11-20, evening (owner: "add a legend - interest rates at the peak, interest rate at the turn"): each fall in the
  falls legend now has a third line, **Cash rate <at the peak> → <at the turn>**, where the turn is the month of the
  low; the 2026 line reads **<at the peak> → <latest> now**. A key under the legend reads "Cash rate at the peak → at
  the turn (the low)", and the footnote adds "Cash rate: RBA, end of month (mid-1989: RBA Annual Report 1991)."
  The figures come from the Forge's monthly RBA cash rate (`rdp_raw_series` source `rba`, metric `cash_rate`, freq
  `M`, from January 1990), loaded with the other data. If that read fails the chart still draws and the rate line
  is left out. Mid-1989 predates the series, so it shows "about 18%", the RBA's own words. Today: 1989–90 about 18%
  → 17.00%; 2008 7.25% → 4.25%; 2010–12 4.50% → 4.25%; 2017–19 1.50% → 1.25%; 2022–23 0.10% → 3.10%; 2026 4.10% →
  4.85% now. Check: `node scratch/_mc-check.mjs` (76; the new check reads the Forge independently of the page).
- 2026-11-23 (owner: "Remove the buying tag in the capital graph"): the **Buying tags are gone** from Rolling capital
  growth, with their key beside the headline (`BUYING`, `buyingIn`, the `--buy` / `--buyink` tokens and the label's
  `rich` style removed; the chart's right margin is back to 70 px). The hold/sell idea goes with them. Check: `node
  scratch/_mc-check.mjs` (75; the buying-years check is replaced by one that no tag or key shows).
- 2026-11-24 (owner, for the research lead): Rolling capital growth now **opens on Houses, 9 years, Total capital
  growth, at 1990** (the first year), instead of the yearly rate at the latest month. The Total button reads "Total
  capital growth"; `?growth=yearly` presets the yearly rate (`?growth=total` still works). Switching House/Unit, the
  period or Yearly/Total keeps the year on screen instead of jumping to the latest. A **year row under the play line**
  (`#gTicks`): one label per frame ('90 to '26) under the slider thumb's positions, the year on screen lit, and a click
  jumps to that year. Play from the end still restarts at 2007. Check: `node scratch/_mc-check.mjs` (81; the yearly-rate
  checks now preset `growth=yearly`).
- 2026-11-24, later (owner: "remove the fixed option. We will bring it up next time."): the **2018 join switch is
  gone**. The page has only the Original figures again: `#cyJoin`, `gFixed`, `SF`, `D()`, `buildFixed`, the
  per-fall colour map and the "levelled" footnote are removed, and `?join=fixed` is ignored. `chain`, `falls` and
  `frames` read `S` directly, exactly as before 2026-11-20. The July 2018 bridge in `load()` (one month, so it cannot
  pass for a peak) stays; it predates the switch. To bring Fixed back, start from commit `c506862`. The port carries
  no switch. Check: `node scratch/_mc-check.mjs` (69; the Fixed checks are replaced by one that the switch is gone
  and `?join=fixed` reads as the Original, and staff and admin both see no switch).
- 2026-11-24, meeting (Davey via Saskia: remove 2022-23 from the falls; Van: "just four, don't add another"):
  **`?skip=<year>`** (comma list) leaves out the fall that peaked in that year *after* the top five are picked, so no
  sixth fall comes in; the words count what is left ("compares with four of the biggest since 1980", "any of the
  four"). The one line under the title now says how long the falls lasted, then how long from the low back to the
  peak: "All five fell for 7 to 19 months, then were back at their peak 7 to 29 months after the low." (was "All five
  were back at their peak within 16 to 36 months"). The deck's falls slides link `?view=falls&skip=2022`. pp-os: the
  same parameter and sentence if OS gets this tool. Check: `node scratch/_mc-check.mjs` (72; new: the sentence
  follows the data, and three `?skip=2022` checks).
- 2026-11-25 (owner: the 2026 line stops at August; "a faint line and dot per month … Sep, then Oct, then Nov"): after
  the Forge's last month the falls chart's 2026 line carries on **faint** (hot colour at ~40% opacity, a dot per month,
  each labelled "Sep −6.1%", "Oct −7.4%", "Nov (to 25th) −8.8%"), from **Cotality's Daily Home Value Index**,
  five-capital aggregate, joined to the Forge's last month (each point = the last solid point × aggregate(month end) /
  aggregate(Forge's last month end)); the month in progress uses the latest day. The solid line's label reads "2026:
  −4.6% to Aug" when the faint months show; the 2026 legend adds "Faint: Cotality daily index, to 25 Nov"; the footnote
  names the source and the join. The line under the title and the pace row stay on the Forge's months. Data: new
  `forge_cotality` row **`cl_daily_hvi`** (`data.series[<City>|'Five capitals'] = { monthEnd: {YYYY-MM: value}, latest }`,
  `data.latest`), written by **`node scripts/ingest-cotality-daily-hvi.mjs --write`** from Cotality's public feed
  `https://au-indices.cotality.com/asx.json` (the indices page's rolling 365-day back series; Cotality revises the past
  12 months on the 1st, so re-run after the 1st). Without the row the chart is as before. pp-os: the same store row
  (via sync-from-hub) and the same faint extension, after 072.
- 2026-11-25, later (Davey via Saskia, meeting 2026-11-25; Van: "do it in slide 9 too"): the line under the falls
  title drops the time back to the peak: "All five fell for 7 to 19 months." (with `?skip=2022`, "All four …"). Check:
  `node scratch/_mc-check.mjs` (74).
- 2026-11-25, push (owner: "make sure 2022 is removed and 2026 biggest fall will show the Nov data"): with no `skip`
  parameter the falls view now leaves 2022 out (`SKIP = ['2022']` by default; `?skip=none` shows all five), so the
  plain address shows four falls. With the faint Cotality months, the 2026 legend entry reads at the latest of them
  ("2026 −8.8%", "7 months in, to 25 Nov 2026", then "Faint: Cotality daily index from Sep"); the solid line's own
  label stays "2026: −4.6% to Aug" and the line under the title stays on the Forge's months. Check:
  `node scratch/_mc-check.mjs` (75; section 1 reads `?skip=none`).
- 2026-11-25, deck audit (owner: "fix … 10"): with the faint Cotality months, the line under the falls title now reads at
  the latest of them too ("Down 8.8% in 7 months, further than any of the four at the same stage. …"), compared with
  each fall at that same month; without them it is unchanged. The "Pace over the last 3 months" strip now runs to the
  latest day from Cotality's daily index ("as a yearly rate, to 25 Nov 2026"): each series' latest / its value three
  months back, to the 4th power, less 1; the footnote adds "Pace: Cotality Daily Home Value Index, 25 Aug 2026 to
  25 Nov 2026 (Brisbane incl. Gold Coast)." For that, `scripts/ingest-cotality-daily-hvi.mjs` stores a third field per
  series, `ago3: { day, value }` (the last day on or before the same date three months back); a row without it keeps
  the Forge's three months. pp-os: carry `ago3` in the `cl_daily_hvi` store key when that key is ported. The 1989 rate
  stays "about 18%" (the RBA Annual Report 1991 the footnote cites: "cash rates reaching 18 per cent in mid 1989"); the
  deck's slide 10 was changed to match it instead. Check: `node scratch/_mc-check.mjs` (77).
- 2026-11-25, Present (owner: "add a present feature in market Cycles for both graph"): a "▶ Present" button at the
  right of the tabs shows the slide alone, full screen where the browser allows it, scaled to fit and centred exactly
  as an embed is (`slideScale()`; the edges take the slide's own ground). ← → (or Page Up/Down, or the bar's arrows)
  switch between the falls and the growth chart; Esc, the bar's Exit, or leaving full screen ends it. A small bar at the
  bottom right ("The biggest falls · 1 of 2") hides after 2.5 s without the mouse moving. The growth chart's canvas is
  now always drawn at 2x at least, so it stays sharp at Present's scale (1.5x at 1080p, 2x at 1440p); open tooltips are
  closed before a key redraws a chart (otherwise ECharts' pending tooltip move hit the removed tooltip). Checks:
  `node scratch/_mc-present-check.mjs` (1920x1080 and 1440x900) and `node scratch/_mc-check.mjs` (77). pp-os: its
  Market Cycles has no Present yet; carry this with the 11-25 follow-up.
- 2026-11-27 (Saskia via Van, for Davie: "a version with all the top 100 regions for population … customisable"): new
  **Regional growth** tab (`?view=regions`), the growth race over up to 100 regions with Regions / Price / Market /
  Area / People / Show dropdowns, and new `forge_cotality` row **`cl_region_history`** from new
  `scripts/build-cl-region-history.mjs` (dry run only so far; the row is not written). Van's calls: both lists and both
  price measures as dropdowns; smooth v workforce from the 36 Runway v Demand markets; hub first. The two existing views
  are unchanged; the falls view does not fetch the new row. Present from the new tab shows it alone. Not yet in the
  presentation builder's Add embed list. Checks: `node scratch/_mc-regions/check-regions.mjs` (64), `node
  scratch/_mc-check.mjs` (77; its tab check now expects three tabs), `node scratch/_mc-present-check.mjs` (22).
- 2026-11-30 (Van: "follow her rule, add an option for 200"): third Regions option **All urban areas, then
  councils (200)** (`list=all`, `data.lists.all`). It applies Saskia's rule as she wrote it: every SUA (102), then the
  most populous councils with most of their people outside the SUAs, to 200. Council names now say which council they
  are wherever another region shares the name: Latrobe (Vic.) / (Tas.), and Gympie (council) beside the Gympie urban
  area. This also shows in the 50k list. The year-row codes leave the bracket out; before this, Central Coast (Tas.) read
  "CC(". The row was rebuilt and written on 2026-11-30 (about 690,000 characters, to 2026-08). The page reads an
  older row without `all` and shows "No region matches" instead of failing. Checks: `node scratch/_mc-regions/check-regions.mjs` (75, with 11
  on the 200 list).
- 2026-11-30, phase 1 of three (Saskia, research meeting 29 Nov, for her client presentation on 3 Dec; Van: "make them
  look good, pleasing to eyes and something eye catching"). **State colours**: the tokens `--syd … --cbr` are one colour
  per state on each ground (NSW blue, VIC purple, QLD maroon, SA eucalyptus, WA green, TAS orange, NT bright blue, ACT
  cobalt; the same eight brand ramp steps as before, handed to different states; table above); Rolling capital growth takes them too; a region no longer fades to half
  strength; a state key of eight chips sits right of the title. **Pacing** (regional only): a quick `cubicOut` move then
  a hold, slow 900 / 1600 ms, normal 600 / 1000, fast 350 / 600; the last year holds too. **Show** gains Top 50 (two
  columns, every name) and All is thin bars a pixel apart (one column for 100, two for the 200 list) with the leader and
  the capitals named and a tooltip on every row. **The bar race ranks the bars itself**: ECharts' `realtimeSort` had put
  a region with a fall among the rises of the same size, and a blank could take a row. **Open, for Van:** the capitals
  race still uses `realtimeSort` and was left alone in this phase; it has the same fault whenever a capital's figure is
  a fall (houses, 9 years: 2019 draws Darwin's fall above Perth's small rise; units, 9 years: seven years from 2018 to
  2024 are out of order; `node scratch/_mc-regions/probe-capitals-order.mjs` lists them).
  **Design dropdown** (`?design=bars|states|swarm|ranks|heat`) over a small registry (`R_DESIGNS`, contract above); the
  bar race is built; the other four are **to come** and stay out of the dropdown until they are (`?designs=all` shows them). Also: the year is one large faint readout
  behind the plot, the count moved under the chart, a capital is a dot and a heavier name, the leader's figure is
  heavier. Not committed. Checks: `node scratch/_mc-regions/check-phase1.mjs` (191), `node
  scratch/_mc-regions/check-regions.mjs` (75; one line of its reader changed: the rows on screen are now added up over
  every place axis, because the bar race can stand in two columns), `node scratch/_mc-check.mjs` (77), `node
  scratch/_mc-present-check.mjs` (22). pp-os: none of this is ported; see "What the port needs".
- 2026-11-30, phase 2 of three (Van: "you don't need to use a bar", and his own idea, "two or three [races] based on
  region or states"; "make them look good, pleasing to eyes and something eye catching"). **Rolling capital growth
  ranks its own bars**: the fault left open in phase 1 (a capital with a fall drawn above capitals with a smaller rise,
  because `realtimeSort` ranks by the length of the bar) is fixed the way the bar race was: `showFrame()` sorts by the
  figure onto a place axis, the names ride a second series; its look, `SPEEDS`, linear glide and URL parameters are
  unchanged, and a fall's rounded end is now its data end. **Design: State panels** (`design=states`): a tile map of
  Australia, one small race per state on one scale, each tile a wash of its state's colour, "+n more", the year in the
  cell under Western Australia, a broken bar for a figure far past the rest. **Design: Swarm** (`design=swarm`): a dot
  per region in a lane per state on a scale fixed for the whole run, its area by its people; the median, the leader,
  the laggard and the capitals named; figures far off the scale wait in a margin. Both are drawn by the page in SVG
  with a small shared kit, so the **Design dropdown now shows** (Bar race, State panels, Swarm; Rank lines and Heatmap
  are still to come). The registry gains a count that `frame()` may return. **For every design**: the chart is drawn
  again when its area changes size or a font lands after the first draw (`rAgain`). Details in "The capitals race's
  order, State panels and Swarm" above. Not committed. Checks: `node scratch/_mc-regions/check-phase2.mjs` (172),
  `node scratch/_mc-regions/probe-capitals-order.mjs` (0 years out of order in nine settings; 33 on the committed
  page with `--old`), `node scratch/_mc-regions/check-phase1.mjs` (194; the assertions for `states` and `swarm` now
  expect a drawn design, not "Coming next", its placeholder tests use `heat`, and the capitals race is expected
  without `realtimeSort`), `node scratch/_mc-regions/check-regions.mjs` (75), `node scratch/_mc-check.mjs` (77),
  `node scratch/_mc-present-check.mjs` (22). pp-os: none of this is ported; see "What the port needs".
- 2026-11-30, phase 3 of three (Van: "you don't need to use a bar, look online and see if there's other way to
  visualize this"; "make them look good, pleasing to eyes and something eye catching"). **Design: Map**
  (`design=map`): a dot per region where it is, on the eight states, its colour its growth and its area its people;
  the south-east drawn again 2.2 times larger beside it; the capitals, the leader and the laggard named; shapes and
  points from the new `assets/geo/au-regions.json` (ABS, CC BY 4.0; `node scripts/build-region-map.mjs`), fetched when
  the Map is first picked. **Design: Rank lines** (`design=ranks`): a bump chart of the top 10 or 20 of the year on
  screen, each line traced back and drawn as far as that year; a chip of the state key picks out a state. **Design:
  Heatmap** (`design=heat`): every region in every year, rows by state, cells on a canvas. The Map and the Heatmap
  share **a diverging growth scale** (`rScale`: red for falls, bright blue for rises, the brand's grey at 0%, nine
  tokens per ground, stops fixed for the run). The Design dropdown now offers six; the "Coming next" stand-in is gone.
  A tooltip no longer reads "−0%". Details in "Map, Rank lines and Heatmap" above. Shipped with its two new files
  (`assets/geo/au-regions.json`, `scripts/build-region-map.mjs`): the Map needs the first. Checks: `node
  scratch/_mc-regions/check-phase3.mjs` (265), `node scratch/_mc-regions/check-phase1.mjs` (199; its design
  assertions now expect six built designs, `map` among them, with Show left on for Rank lines; the contract's `key`
  and `year: false` are tried on Rank lines instead of a placeholder; a tooltip's "0%"), `node
  scratch/_mc-regions/check-phase2.mjs` (170; the dropdown's six designs, `?design=ranks|heat` moved to the phase 3
  check, a tooltip's "0%"), `node scratch/_mc-regions/check-regions.mjs` (75), `node scratch/_mc-check.mjs` (77),
  `node scratch/_mc-present-check.mjs` (22). pp-os: none of this is ported; see "What the port needs".
- 2026-11-30, two fixes after phase 3 (Van: "fix the rank lines tangle and the swarm overlap"). **Swarm: no two dots
  overlap.** A lane is where a state's cloud is centred, not a wall: a state's dots fill its own lane first, and a dot
  with no free spot left there takes the nearest free spot beyond it, clear of every other dot and inside the chart;
  the dots keep their full size on the lists as they open (1,156 overlapping pairs over the years of the 200 list
  before, none now), and are drawn smaller only when a year has more swarm than chart. The lanes are worked out as
  halves, and the outer halves of the top and bottom lanes count for 1.5. **Rank lines: the past steps back.** A line
  is whole for the last 2 years, fades over the 4 before and is faint before those (a mask whose edge follows the
  year); pointing at a line draws it whole; lines stay whole when every region has a row. Details in "No two dots
  overlap" and "The past steps back" above. Checks: `node scratch/_mc-regions/check-phase2.mjs` (its Swarm judge now
  asks for no overlapping pair in any year, every dot inside the chart, and a dot beyond its lane only when the lane
  is full at its figure), `node scratch/_mc-regions/check-phase3.mjs` (the mask, its edge at each year, the whole
  line under the pointer), and the rest as before; `node scratch/_mc-regions/probe-swarm-fit.mjs` lists dot sizes,
  overlaps and timing for 22 settings. pp-os: none of this is ported; see "What the port needs".
- 2026-12-01, the growth scale (Van, on the Map and the Heatmap: "we're only using 2 color with different shade and
  it's hard to differentiate them. Make it so in first glance you'll know right away which is which by using different
  colors but wont lose how pleasing it is in the eyes"). **Every class of `rScale` now has a colour of its own**: falls
  amber, orange, red, deep red; rises green, cyan, indigo, purple; grey at 0%. Only the eighteen tokens changed (nine a
  ground), all brand ramp steps; the classes, the stops, the legend and both designs' code are as they were. The
  nearest two colours are 13.3 apart on the dark ground and 12.7 on the light, from 6.4 and 8.1. Details in "Growth as
  a colour" above. Checks: `node scratch/_mc-regions/check-phase3.mjs` (its list of the scale's colours), and the rest
  as before. pp-os: none of this is ported; see "What the port needs".
- 2026-12-02, two designs (Van, of the six samples: "For regional growth, keep the bar and swarm samples and remove the
  others. Then copy it to OS."). **Regional growth offers the Bar race and the Swarm; State panels, Map, Rank lines
  and Heatmap are removed**, with what only they used: `rScale`, `rScaleKey` and the eighteen scale tokens, `--land`,
  `rNote`, `.cy-rnote`, `.cy-states.pick`, `.cy-syear`, the registry's `showNote`, `year` and `states`, a frame's
  returned count, `assets/geo/au-regions.json` and `scripts/build-region-map.mjs`. The Bar race, the Swarm, the
  filters, the lists, the pacing, the state colours and the capitals views are untouched. A `design=` value of a
  removed design opens the Bar race. Checks: `node scratch/_mc-regions/two-designs/check-two-designs.mjs`, and
  `check-regions`, `_mc-check` and `_mc-present-check` as before. pp-os: the port of Regional growth takes these two
  designs only; see "What the port needs".
- 2026-12-02, Show opens on All (Van: "For regional growth, make it default showing all in Show"). **Regional growth
  opens with Show on All**; `?show=10|20|50` still pick a top, and any other value, or none, is All. So a link or a
  deck embed with no `show=` now draws every region with a figure (up to 100 on the first list: the thin-bar layout,
  names for the leader and the capitals). The Swarm never used Show. Check:
  `node scratch/_mc-regions/two-designs/check-show-default.mjs`. pp-os: work item 103 (PR #1262) takes the same
  default.
- 2026-12-03, smooth and workforce for every region (Saskia's list, sent by Van: "Here is the list from Saskia").
  Before, only the regions holding one of the 36 Runway v Demand markets had a type (32 of each list), so Market =
  Smooth or Workforce left most regions out. **Every region of all three lists now has a type** (Top 100: 64 smooth,
  36 workforce; 50k+ then councils: 71 / 29; All 200: 138 / 62); none was changed from its market type, and Saskia
  flagged Bundaberg and Tamworth (both workforce) to review. Her labels live in
  `scratch/_mc-regions/region-types-saskia.json` (gitignored, like the build's other inputs), applied by
  `build-cl-region-history.mjs` after the market types; the live row was patched type-only
  (`scratch/ppa-tools-cycles/region-types-1203.mjs`, guarded, backed up) and a build dry run gives the same types (0
  differences). The footer's source now reads "Smooth and workforce: Performance Property Research." Check:
  `node scratch/_mc-regions/check-types-1203.mjs` (page counts per list and Market choice = the row; Not typed empty).
  pp-os: data only. `sync-from-hub` carries the row's types; the OS footer takes the same wording.
- 2026-12-03: Regional growth, **Always name** (David, via Van: "an option for the rolling regional horse race chart
  to have port hedland labelled the whole time"). A dropdown in the first row, before Design (no label beside it; its
  first entry reads "Always name…"), lists the list's regions but the capitals, by name (the state only where two
  share a name); the address carries it as `?name=<region id>` (Port Hedland is `sua5010`). Bar race with thin bars
  (Show on All): that region's label shows in every year it has a figure and is never hidden by an overlapping label;
  the leader's or a capital's label that would sit on it that year is left off (worked out from where each label
  rests). The key reads "Named: the leader, the capital cities and <region>". Other Show settings already name every
  bar on screen; Swarm switches the dropdown off and says why. OS: Market Cycles' Regional growth needs the same
  option, and the deck embed's carried parameters (work item 109's list) need `name`.
- 2026-12-03, SAMPLE, built local only; LIVE 2026-12-04 on Van's "push" (David, meeting 2026-12-02: "do this for a median price of Melbourne versus suburbs of
  Melbourne … the median price of the city is the dog and then the suburbs are the tail"; Van: suburbs, not councils,
  with the 20-sales rule; "add it as an additional option then, don't push it to live"). A fourth Regions choice,
  **Melbourne suburbs** (`?list=mel`), reads a new row **`cl_city_suburbs`** (new `scripts/build-cl-city-suburbs.mjs`;
  written 2026-12-03; `cl_region_history` untouched) only when picked. It draws the **Swarm only**: a dot per suburb of
  Melbourne's 31 metropolitan councils (443 suburbs; its own 12-month median, shown with 20+ sales in 12 months at each
  end; area = Census 2021 people of its ABS suburb), one lane per metropolitan region of Plan Melbourne 2017-2050
  (Inner Metro, Inner South East, Northern, Western, Eastern, Southern; colours `R_LANE_TOKEN`, steps of the state
  palette), and **Melbourne's own figure** (the capital series of Rolling capital growth) as a heavier line in the hot
  colour, labelled "Melbourne <figure>", in place of the median. Leader and laggard named as on the Swarm. Design, Price, Market and
  Area are switched off with a title saying why; the key over the chart shows the six regions; the title reads
  "Rolling growth: Melbourne and its suburbs". Every other list draws exactly as before (frame-by-frame comparison
  with the committed page). The build is written for more capitals (an entry per capital in its `CITIES`, a list key
  in the page's `R_CITY_LISTS`), but only Melbourne is built. Checks: `node scratch/_mc-regions/check-mel-1203.mjs`
  (every period and year: no overlap, Melbourne = Rolling capital growth, 20+ sales at both ends, the pick switches
  back), `node scratch/_mc-regions/check-mel-regress-1203.mjs`, `node scratch/_mc-regions/check-name-1203.mjs`.
  **What OS would need** if David wants it: the `cl_city_suburbs` store row via `sync-from-hub`; the Regions choice
  and the Swarm's lane and line options (`ctx.lanes`, `ctx.laneOf`, `ctx.city`); the `own` series read in `rMed`; a
  lane key in place of the state key; the four controls switched off with their titles; the footnote. Not in the
  presentation builder's embed list.
