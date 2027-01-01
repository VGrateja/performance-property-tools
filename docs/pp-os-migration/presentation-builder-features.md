# Presentation Builder — features added for native deck rebuilds (hub)

Feature note for the pp-os migration. Hub file: `tools/presentation.html`.

## Why

Decks recreated from Google Slides are rebuilt as native, editable elements, and any look the
builder cannot draw is added to the builder rather than approximated (owner's rule, 2026-07-07).
The "Wholesale Client Consultation - October 2026 - Refresh" deck (deck id `user-wholesale-oct26`,
2026-10-26) needed three.

## What

| Feature | Stored as | Where |
|---|---|---|
| Source Serif 4 font option (optical size 14, the cut Google Slides draws) | text `fontFamily: "'Source Serif 4', serif"` (quoted: the name ends in a digit); also offered for big numbers | Google Fonts link in the head; Text Settings and big-number font selects |
| Parallelogram shape (the brand slash) | shape `kind: 'parallelogram'`, `slant` = fraction of the width (default 0.25) | `shapeSVG` (editor, present, rail, picker card, PDF/JPG/PPTX exports); shape picker button; "Slant %" row in the Shape panel |
| Rounded image corners | image `radius` (px of the 1280-wide slide; 0 or unset = square) | `_applyImageRadius`, beside `_applyImageCrop` in all three image renderers; "Corners" row in the Image panel |
| Links between slides (e.g. a table of contents) | every slide entry carries a permanent `sid` (`s_…`); text link = `<a href="#slide:<sid>" class="pres-slide-link">` (no `target`); shape link = `o.link = '#slide:<sid>'`. Web links unchanged (`target="_blank"`) | "Links between slides" block after `saveActiveDeckIfCustom`: `_ensureSlideSids`, `_backfillSlideSids` (open-time, once, saved through the guarded save; an ids-only write keeps `lastUpdated` via `_sidsOnlySig` in `_persistDeckRow`), one delegated click handler (View / Present; Edit = Ctrl/Cmd-click), toast on a missing target. Text Settings "Link…" → Web address… / Slide in this deck; Shape Settings → Link tabs. Paste gives new sids and remaps links inside the pasted batch; Duplicate deck keeps sids; delete warns when other slides link to the slide. `?deck=<id>&slide=<number or sid>` opens on that slide |
| Slide number (page-number footers) | the token `{page}` typed in any text box; the stored text keeps the token | `presResolveTokens(html, page)`: `{page}` → the slide's 1-based position, resolved before (and without) the Forge token data, so it renumbers itself on add / delete / reorder. Passed by `buildOverlayEl` (editor, Present, and the PDF / picture-PowerPoint / JPG exports, which capture the live slide), `buildThumbOverlayEl(o, page)` (rail), `_buildThumbOverlay` (library card = slide 1) and `_pxAddText(…, page)` (editable PowerPoint: the number as plain text, not a PowerPoint field). Shown raw while the box is being edited, like every token. Not resolved in table cells or slide-link titles. Listed in the Text Settings "Data tokens" cheat sheet |
| Calibri falls back to Carlito | text / cell `fontFamily: "Calibri"` (unchanged) | Carlito (metric-compatible, 400/700 + italics) added to the Google Fonts link; `_presFontCss()` turns the stored "Calibri" into the CSS stack `Calibri, Carlito` in every renderer (editor, rail, library card, table cells). Before this, a machine without Calibri (Mac, Linux — including the nightly PDF renderer — phones) drew Calibri text in the browser's default serif. The stored value, the font picker and the editable PowerPoint (`_pxFontFace` takes the first family) still say Calibri |
| Lining figures for Playfair Display | text / cell `fontFamily: "Playfair Display"` (unchanged) | Playfair draws old-style figures (2013 with a descending 3) unless a page asks for `lnum`, and html2canvas (PDF / JPG / picture PowerPoint) cannot ask. So "PP Lining Figures" — Playfair's own `lnum` glyphs as the default glyphs of 0–9, digits only, 12 files (400–900, upright + italic, about 5 KB each) in `assets/fonts/pp-lining-figures/` with the OFL (renamed: "Playfair Display" is a Reserved Font Name) — is declared with `unicode-range: U+0030-0039`, and `_presFontCss()` turns "Playfair Display" into `"PP Lining Figures", "Playfair Display"`. Digits come from the new font, everything else from Playfair; screen and canvas both draw lining figures, line heights unchanged, digits about 4% wider. The editable PowerPoint still names Playfair Display, so PowerPoint draws its own (old-style) figures. Built by `scratch/pp-lining-figures-build.cjs` (opentype.js, from Google Fonts' static Playfair files) |
| One clock of the live Property Clock (Houses or Units) | clock image `clockView: 'houses' | 'units'` on an `{type:'image', clockImage:true}` overlay; unset = the whole picture (both clocks), as before | `CLOCK_VIEW_REGIONS` + `_clockViewCrop(o, nw, nh)` beside `_applyImageCrop`: the region of the live clock JPG that holds that clock (Houses = left half, Units = right half, dials and market names; the Clock tool's capture always lays them out this way), trimmed about its centre to the box's shape (never widened, so the other clock never shows) and drawn like a crop. `_applyImageCrop` uses it (editor, Present, rail, library card; PDF / JPG / picture PowerPoint capture that DOM) and re-applies once the picture loads; `_pxImage` uses it for the editable PowerPoint. Image panel → "Clock" section (shown only for the live clock): Show Both clocks / Houses / Units. Still live: the picture is the latest saved clock |
| Triangle pointing right (step arrows) | shape `kind: 'triangleRight'` (an isoceles triangle filling the box, tip at the right edge's middle) | `shapeSVG` (every renderer and the PDF / JPG / picture PowerPoint); shape picker button "Triangle (right)"; editable PowerPoint = the `triangle` preset turned 90° (`_pxAddShape`) |

## pp-os

pp-os Presentations needs all three for a copied deck to look the same:
`docs/plans/2026-10-26-presentations-hub-deck-parity.md` (approved 2026-10-26) adds them, plus
native drawing of raw ECharts bar overlays, the hub's thin-line padding, and a one-deck copy
(`backfill --deck=<id>`).

Links between slides: the pp-os slide contract (`presentationSlide`, `.catchall`) already keeps
`sid` on a copy, but pp-os does not follow `#slide:<sid>` yet — it needs the same click handling
(find the slide by `sid`, go there; toast when it is gone), new sids on every created/pasted slide
with links remapped inside a pasted batch, sids kept on deck duplicate, and the two link pickers.
Not built in the hub: internal links in the PDF download (the cached PDF comes from the server
renderer and the live one from html2canvas images, so a link would exist in one and not the other).

Slide number and Calibri → Carlito (2026-11-23): pp-os needs the same `{page}` token wherever it
resolves deck text (editor, Present, thumbnails, exports — it must come from the slide's position at
render time, never be stored as a number), and the same `Calibri, Carlito` stack with Carlito loaded.
Lining figures for Playfair Display (2026-11-24): pp-os needs the same twelve font files and the
same `"PP Lining Figures", "Playfair Display"` stack wherever Presentations sets a Playfair font.
`font-variant-numeric: lining-nums` alone is not enough if pp-os rasterises slides on a canvas.

## Quarter points (2026-11-30)

`shared/chart-quarters.js` is loaded after `chart-zoom.js`, so a report module whose data carries quarter maps draws
them (National p22/p23/p27 once PUBLISH rewrites the National snapshot, whose adapter now emits `data.quarters`). The
other chart slides read yearly snapshots and stay yearly for now. See `chart-quarters.md`.

## Live stage (2026-12-27)

Present mode becomes a live stage: slides build themselves, react to the pointer, answer a question from live data and
hold drawn scenes. Everything is optional data on an overlay, so a deck that uses none of it is unchanged.

**Files.** `shared/present-stage.js` (`window.PresStage`: entrances, hover and zoom, the Present-mode tools, pre-flight,
the builder's Live panel) and `shared/present-scenes.js` (`window.PresScenes`: the drawn scenes). `tools/presentation.html`
only calls them: after `renderOverlays`, in `buildOverlayEl` (new overlay type), both thumbnail builders, the token
resolver, `renderSlide`, entering and leaving Present mode, the keydown handler and `presentBuildOrAdvance`.

| Piece | Data | Behaviour |
|---|---|---|
| Entrance | `o.anim = { fx, step, delay, gap, rows, stagger, from }`; `fx` is fade, rise, left, right, pop, wipe, grow or sweep | Present mode only, plays by itself with no clicks. Same `step` = together, lower = earlier. A table with `rows: true` builds row by row. `sweep` turns a picture in round a circle (`from` = start angle). Off under reduced motion |
| Hover spotlight | `o.fx.spot = '<name>'` | Pointing at one named element dims the other named elements |
| Hover reveal | `o.fx.reveal = [ids]` on the trigger; `o.fx.hide` (+ `showStatic`) on each target | A target shows while its trigger is hovered; a click pins it. `showStatic` is the one drawn by default, in thumbnails and in a PDF |
| Zoom | `o.fx.zoom = true` on a picture, or a picture's id on any other element | A click opens the picture large and scrollable; Esc, Enter or a click closes it |
| Scene | overlay `type: 'scene'`, `kind`, `data`, `baseW`, `baseH` | Kinds: `hubSpoke` (one role, the people round it), `pillars`, `strategy` (buy, hold and sell on a timeline with a debt line and a 1 to N asset switch), `ausMap` (markets on a map of Australia), `ring` (one percentage). All words and numbers come from `data`; a scene has no data source of its own |
| Date words | `{last_month}`, `{this_month}`, `{this_year}` in any text | Filled from the clock at render time, never stored |
| Ask the deck | key `/` in Present mode | Type a market: its latest stored figures and price chart open over the slide. A slide that already shows one region's live charts can be switched to that market until the presenter goes back. Nothing is saved |
| Time machine | key `T` | A year slider winds every dated chart on the slide back, and closing it puts the chart back. The slider is a slim one-row bar at the top of the screen (below the "Showing <market>" chip while one stands), so it never lies over a tall chart |
| Guess first | key `G` | Covers the chart's plot area; a click marks the room's guess with its value; Enter or `G` uncovers the answer |
| Proof | key `P` | A chip on each chart, embed, live figure and scene saying whether it is live data or fixed with the deck |
| Session notes | none (memory only) | On leaving Present mode: length, markets asked about, years wound back to, guesses. "Last session notes" in the Live panel copies them. Nothing is written to the database |
| Pre-flight | Live panel → Pre-flight check | Whole deck: pictures with no file, unfilled live figures, dead slide links and reveal targets, stale month names, charts on fixed data, empty slides, and each live figure that reads differently from the last check on the same computer (kept in the browser's `localStorage`, key `pp-preflight:<deck id>`) |
| Live panel | toolbar button "Live" (Edit mode) | Insert a scene, set entrance, step, spotlight, reveal and zoom on the selected element, edit a scene's content, animate a whole slide top to bottom |

**Clock embed.** `EMBED_KINDS.clock` now inserts at 1180 x 560; the embed page itself is described in `property-clock.md`.

**PDF, JPG and PowerPoint downloads.** A scene is drawn still and complete (the editable PowerPoint adds it as a
picture). Hover-only elements follow `showStatic`.
While `body.pres-exporting` is set scenes drop their shadows (the capture misplaces a shadow under a scaled parent) and
Edit mode's dashed outlines are not drawn. Scene text is HTML, not SVG text, so the capture keeps the deck font. An
inline SVG picture needs its own `width` and `height` or the capture crops it.

**Not built, on purpose** (each needs a decision first, because the hub is closed to all but a few people and holds
licensed data): a phone page for the audience, a public follow-up link, client holdings drawn on charts, a remote
producer screen, and one what-if lever for a whole deck. No model call is involved anywhere.

**pp-os.** None of this is in pp-os. A deck that uses it shows there as follows until it is ported: a scene is an empty
box, entrances and hover effects do nothing (every element is simply shown, including all hover-reveal targets stacked),
and the date words print as typed. Port order if wanted: date words and `anim` / `fx` (small, data only), then scenes
(needs the planner to accept the new overlay type), then the Present-mode tools.

## Compare markets chart and picture zoom (2026-12-28)

**Compare markets chart.** A National house-price comparison chart (report pages `p3` and `p4`) can carry an opt-in
`compare` field. With it the chart is drawn in the deck's own look, and whoever presents can change which markets are
compared. A chart without the field is unchanged.

- **Files.** `shared/present-compare.js` (`window.PresCompare`). `shared/present-stage.js` calls it from `specFor`,
  `afterRender`, the key handler, leaving Present mode and the Live panel; `tools/presentation.html` loads it, adds
  `priceHistory` to the api it hands over, and asks it for the thumbnail's spec.
- **On the overlay.** `o.compare = { markets: [slug], slot: { slug: n }, data: { slug: { years, values } } }`. `o.source` and
  `o.spec` are left alone, so the monthly chart refresh still works and deleting `compare` gives the report chart back.
  `slot` pins each market's colour, so adding or removing one never repaints the others. `data` holds yearly house-price
  history only for a market the National snapshot does not carry; it is read from that market's regional report snapshot
  (`PPReportCache`) when the market is added, and brought up to date once per session.
- **Look.** Montserrat, seven colours from the brand tone ramps (checked for colour-blind separation), each line named at
  its end, chips above the plot as the legend, muted event markers, and the cash rate on the same plot as a soft grey stepped band behind the price lines. The band
  has its own % scale, read just inside the left edge on the price gridlines (ECharts `alignTicks`, with headroom so
  the peak never touches the top), its name at the start of the band and its latest value at the end. The event
  markers sit on a data-less series of their own, so they stay when any market is hidden. Seven markets at most.
- **Use.** A chip's name shows or hides its line; its arrow opens the picker to replace or remove it; "+ Add market" adds
  one. In Edit mode a change is saved with the deck (Undo works). In Present or view mode it lasts for the session and
  "Back to the deck" restores the saved markets. Exports hide the controls and keep the chips as the legend. Time machine
  and Guess first work on it.
- **Live panel.** An eligible chart has a "Deck look, with markets you can change" switch.

**Picture zoom.** A click-to-zoom picture now opens with a small toolbar: click or scroll to zoom in at the pointer (up to
six times), drag to move, `+` `-` `0` and the arrow keys, Fit, and Esc or a click on the surround to close. How sharp it
gets is limited by the stored picture.

**pp-os.** Neither is in pp-os. There a chart with `compare` draws as the plain report chart (the field is ignored), and
a zoomable picture does not open at all (the Live stage is not ported).

## Google Slides watch: change email (2026-12-28)

The watch already puts a red dot on a deck whose linked Google Slides file changed, with the changed pages listed
in the builder. A change is now emailed as well, so it is not missed when the hub is not open.

- **When.** The scheduled watch run (`.github/workflows/gslides-watch.yml`, twice a day) sends one email per run
  that recorded a change. A deck seen for the first time is baselined silently and sends nothing, the same as the dot.
- **What it says.** Each changed Google deck by title, when the change was caught (Sydney time), the changed pages
  (page number, added / edited / moved / removed, the page's own title; 30 at most per deck, then a count), and
  links to the Google deck and to each hub deck the link hangs off.
- **How.** `scripts/gslides-watch.mjs` builds and sends it through the same email service and sender as the
  failure alerts (`RESEND_API_KEY`), to the same address unless the optional `RENDER_ALERT_EMAIL` secret
  names another. The change is saved first; if the email is refused the run fails, so the failure alert fires.
- **Test.** "Run workflow" with "Send a sample change email" ticked (or `--test-email --write`) sends one sample
  with placeholder content and checks no deck. An offline end-to-end test is kept locally under `scratch/` (not in the repo).
- **pp-os.** The OS has the watch and its red dot but no email; an OS port would send from its worker's watch job.

## Thumbnail rail: drawn when shown (2026-12-28)

Opening a deck froze slower laptops for seconds. Measured on a browser slowed four times, the cause was the
thumbnail rail: every slide was drawn a second time for its thumbnail as soon as the deck opened, chart slides
as full live charts, and the same work repeated on every rail rebuild (add, delete, reorder, theme, leaving
Present, the cloud load finishing).

- **What changed.** A thumbnail is drawn when it comes near the visible part of the rail (`IntersectionObserver`
  on the rail, 320px margin); the others wait and draw as the rail scrolls or the active slide moves. A waiting
  thumbnail skips single-thumbnail refreshes and draws the current content when shown. Nothing is drawn while the
  rail is hidden in Present mode. A browser without `IntersectionObserver` draws everything up front as before.
- **Chart thumbnails.** A thumbnail's chart is built when the page is idle (`requestIdleCallback`, 2s at most)
  so it does not land in a slide change, and is not built once the rail is hidden.
- **Leak fixed.** A rail rebuild now frees the outgoing rail's chart instances first. Before, each rebuild left
  them alive, so memory grew through an editing session.
- **Measured** (56-slide deck, four-times-slowed browser): frozen time on opening a deck 4.2s to 0.8s, longest
  single freeze 1.5s to 0.25s, first slide shown 3.3s to 1.4s, page elements 7,400 to 4,100. Entering Present no
  longer freezes. Stepping through slides was already quick and is unchanged or slightly better.
- **Not changed.** Opening the tool to the deck list: it still loads every visible deck in full and draws the
  list twice (saved copy, then cloud copy). That path sets the save signatures, so it was left alone.
- **No setting.** It is automatic; there is no switch and no stored-deck change. `tools/presentation.html` only.
- **pp-os.** The OS builder is separate code; whether it has the same cost has not been measured.

## Changelog

- 2026-11-30 — `chart-quarters.js` loaded (quarter points inside yearly charts, seen on zoom).
- 2026-10-26 — Source Serif 4, parallelogram + slant, image corner radius (for the Wholesale
  October 2026 Refresh deck).
- 2026-10-27 — Links between slides (text + shapes), permanent slide ids with a once-per-deck
  backfill on open that keeps the "Updated" date, and the `&slide=` deep link (for the Advisors
  Manual table of contents).
- 2026-11-23 — `{page}` slide-number token and the Calibri → Carlito fallback (for the dark restyle of
  "Summary of PPA proprietary tools", `user-ppa-tools-oct28`; restyle script
  `scratch/ppa-tools-cycles/restyle-dark.mjs`, not yet written to the deck).
- 2026-11-24 — Lining figures for Playfair Display ("PP Lining Figures", owner: "do the playfair
  digits"). Checked on the PPA tools deck (20 slides) in the editor, rail, Present and the PDF
  download: level digits everywhere, no new text overflow (slide 10's table headers already
  overflowed before this change).
- 2026-11-26 — Imported numbered lists count on (Van: "when enter, it will put the same number instead of
  the next number. check the two 7"). Lists brought in from Google Slides store a fixed marker on every
  line (`<li style="list-style-type:'7) '">`), so Enter copied the line, marker and all, and the new line
  said 7) again (Advisors Manual, slide 31). `_renumberFixedMarkerLists` now runs on every `input` in a
  text overlay or table cell and renumbers each such list in order from its first number, each line keeping
  its own ") " / ". "; only a line whose number is wrong is touched, so stored HTML keeps its shape and a
  plain or nested list is left alone. Check: `scratch/ppa-tools-cycles/probe-list-renumber-1126.mjs`
  (without the fix Enter repeats 7), with it 8); deleting a line renumbers 1-7). pp-os: OS's editor
  (`components/presentations/rich-text.tsx`) edits the same stored HTML in a contenteditable, so Enter
  should repeat the marker there too — the OS port takes the same renumber-on-input.
- 2026-12-03 — PDF/JPG export no longer ships empty chart boxes (Van: "stop the empty-chart PDF problem on page
  8 at the source"). The exporter shot each page a fixed 180ms after `renderSlide`, but the page only swaps in on
  a 120ms timer and a chart mounts on the frame after that, so slow frames (a busy tab, e.g. the page after the
  embed pages) or a hidden tab (no frames) lost the race; the Syndicates Launch Night PDF had page 8's chart
  empty. `_presSlideSettled` now waits for the swap (slide opacity back to 1), then for every chart overlay on the
  page to have its controller (5s cap), and a chart mounts on a timer instead of `requestAnimationFrame` when
  `document.hidden`. Check: `scratch/_verify-pres-export-chart-mount.mjs` (slow frames, hidden tab, and a real
  10-page PDF export: red before, green after). pp-os: OS downloads decks through its own print page
  (`presentations/[deckKey]/print`), not this exporter, so there is nothing to port unless an OS PDF shows the
  same empty chart.
- 2026-12-08 — One clock of the live Property Clock (`clockView` 'houses' / 'units', Image panel "Clock" → Show) and the
  right-pointing triangle (`triangleRight`), for the Annual Review redesign rebuilds ("PPA - Annual Review - December 2026",
  `user-ar-ppa-dec26`, and "PFD - Annual Review - December 2026", `user-ar-pfd-dec26`; build script
  `scratch/annual-review-redesign/build-annual-review-redesign.mjs`). Slide 11 shows the Houses and the Units clock side by side,
  both live; slide 10's step arrows are right-pointing triangles. Older code keeps the `clockView` key on save and draws both
  clocks; it draws nothing for `triangleRight` (unknown kind). Regression: the hub "Annual Review" deck (16 pages, editor + Present)
  rendered by HEAD's builder and by this one: 32 of 32 captures identical. pp-os: OS Presentations needs the same two — the
  `clockView` regions applied to its live-clock image (and in its print page), and a `triangleRight` shape kind.
- 2026-12-11 — Property picker (Insert an IR property) leaves out the Commercial and Unit Blocks examples. `_irFetchRows` drops any curated pick whose `_irGroupOf` is in `_IR_HIDDEN_GROUPS` (`['Commercial', 'Unit Blocks']`, kept in step with `HIDDEN_GROUPS` in ir-samples.html), and `_irGroupOf` now returns **Unit Blocks** for a property type containing "block". Reason: the commercial team asked for the current commercial and unit block examples to come out of circulation until new ones replace them; IR Samples already hid them, and the picker's rule is that a deck carries only the examples the samples show. A slide already inserted from one of them is untouched. Check: `scratch/presentation-ir-picker-hide-check.mjs`. Full entry in `ir-chain.md`. pp-os: OS Presentations needs the same filter.
- 2026-12-27 — Live stage: entrances that play by themselves, hover spotlight and reveal, click-to-zoom pictures, drawn scenes (advisor hub, pillars, strategy timeline, Australia map, percentage ring), date words (`{last_month}`), the Present-mode tools (`/` Ask the deck, `T` Time machine, `G` Guess first, `P` Proof), session notes, a pre-flight check and the builder's Live panel. Two new shared files, `present-stage.js` and `present-scenes.js`; the builder only calls them. See "Live stage" above. Not in pp-os.
- 2026-12-28 — Compare markets chart (`compare` on a National `p3` / `p4` chart: deck-look chart with market chips to add, replace, remove, show or hide; new `shared/present-compare.js`) and picture zoom (click, scroll, drag and keys in the opened picture). Not in pp-os yet.
- 2026-12-28 — Compare markets chart: the cash rate moved from its own strip onto the main plot (grey stepped band behind the price lines, own % scale on the price gridlines), and the event markers no longer disappear when the first market is hidden. `shared/present-compare.js` only; stored decks unchanged. Not in pp-os yet.
- 2026-12-28 — Google Slides watch: a recorded change is now emailed (deck, time, changed pages, links), from the scheduled watch run. `scripts/gslides-watch.mjs` + `.github/workflows/gslides-watch.yml`; no page or table changed. Not in pp-os yet.
- 2026-12-28 — Thumbnail rail: thumbnails are drawn when they come near the visible part of the rail, their charts when the page is idle, and a rail rebuild frees its old chart instances. Opening a large deck freezes far less on a slow laptop. `tools/presentation.html` only; nothing stored changed. Not in pp-os yet.
- 2027-01-01 — Time machine: the year slider moved from a two-row panel above the strip to a slim one-row bar at the top of the screen (first year, slider, last year, "As at <year>"), below the "Showing <market>" chip while one stands. On a full-screen display the old panel lay over the lower part of a tall chart, year labels included. `shared/present-stage.js` only; keys, behaviour and stored decks unchanged. pp-os: work item 194.
