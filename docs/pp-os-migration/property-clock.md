# National Property Clock — feature note for the pp-os port

This note records Property Clock changes that the pp-os port must copy. It is not a full description of the tool.

Source of truth in the hub repo: `tools/property-clock.html`. The clock is one row, `public.clock_state` id 1; the header text
is `payload.hdr` (`title`, `subtitleL` for Houses, `subtitleR` for Units).

## Edition stamp on Saskia's saves, and a bigger edition badge (2026-10-13)

- **Stamp.** On a cloud Save (`saveState`), if the signed-in email is `saskia@performanceproperty.com.au`, both edition texts
  become `EDITION <month> – <year>`, using the save date in Melbourne time (`_stampEditionIfOwner`). October is edition 10, and
  every save in October keeps 10. Anyone else's save leaves the edition as it is. Offline saves don't stamp.
- **A Dev's save stamps too (2026-12-30).** `_stampEditionIfOwner` also stamps when `isDev()` is true (the signed-in tier, not
  the View-as one). Why: the Clock PDF prints the header, and the December file was named Edition 12 but read Edition 10 on
  its face, because the header had not been saved by the edition owner since October. A save by either person in a new month
  moves the edition to that month, so save only once that month's Clock is the one to publish. Check:
  `scratch/clock-edition-owner/check.mjs` (runs the page's own rule with made-up people).
- **Not editable.** The two edition badges are not `.hdr-editable`, so nobody can type over them, in view or edit mode. Only
  Saskia's saves change them. (The title stays editable.)
- **Badge.** `applyHdr` renders "EDITION <n> – <yyyy>" as a teal pill: the number in a dark disc (22px), then "EDITION" and the
  year. Any other text (an older saved value) shows as a plain pill. The JPG and PDF capture draw it the same way.

## Copy PDF Link (2026-11-11)

- **Why.** The monthly online Property Clock PDF lives on the company docs site
  (`docs.performanceproperty.com.au/research/Clocks/<year>/…`), not in this repo. It used to be reachable from the hub's
  Documents tool, which is gone, so nothing in the hub or pp-os linked to it any more.
- **Button.** "Copy PDF Link" sits right after "Download PDF (A4)" in the toolbar. It is a `.tbtn.pdf-btn`, so it shows to
  exactly the people who see Download PDF (everyone who can open the tool; `applyAccessRestrictions` would hide it only for
  the dormant client/guest tiers). A click copies the URL and toasts "PDF link copied". If the clipboard API is refused it
  falls back to a hidden textarea + `execCommand('copy')`, and if that fails too, a prompt shows the URL to copy by hand.
- **Stored link.** The URL is the `public.reports_state` row `region = 'property-clock-pdf'`, payload
  `{ url, edition, updated_at }`. RLS is the table's own: any signed-in user reads, `is_writer()` inserts/updates. It is
  deliberately NOT in `clock_state`, because a clock Save and the backfill job overwrite that payload whole. If the row is
  missing or the read fails, the page uses the Edition 10 URL hard-coded as `CLOCK_PDF_DEFAULT_URL`. The row was seeded on
  2026-11-11 with Edition 10 (`…/2026/Clock_diagram_Smooth&Workforce_Edition_10_2026-idutw04.pdf`).
- **Updating it each edition.** A writer (dev/admin) switches to Edit, clicks "Edit PDF Link", pastes the new URL from the
  docs site and confirms. The page upserts the row; `edition` is read from the `Edition_<n>` part of the URL (null if absent).
  No code change and no deploy. The docs site assigns the URL suffix, so the new URL has to be copied from there.
- **Follows the download (2026-12-17).** Pasting the link is a separate step from uploading the file, and the stored link
  fell two editions behind. The button now copies whichever is newer: the typed link (`updated_at`) or the link captured
  at the last download (`report_pdf_links` payload `clock`, field `at`, written by `_recordClockPdfLink` when a writer
  uses "Download PDF"; a snapshot view's download is never captured). `loadClockPdfLink` reads both rows and
  `_newerClockPdfUrl` picks. "Edit PDF Link" still wins when it is used after the download. A writer's download also moves
  the button in that tab at once and toasts "Copy PDF Link now points to this PDF. Upload it to Google Cloud.", because
  the address is known from the download and opens nothing until that file is uploaded to
  `research/Clocks/<year>/`. The page cannot test that the file is there: the docs site sends no cross-origin headers.
- **pp-os.** The clock screen is `apps/performance-os/web/src/app/property-clock/clock.tsx`: put the button after its
  "Download PDF" button in the `property-clock.toolbar` row, shown to everyone with `view:advisory-tools`. The link needs a
  small read procedure (`view:advisory-tools`) and a write (`view:research-tools`, the clock's existing edit rung) in
  `apps/performance-os/api/src/clock/router.ts`, stored apart from the versioned `clock_document`, with the same
  hard-coded fallback. Read the hub row above once to carry the current URL across.

## State and Type filters in the slide embed (2026-12-28)

- **What.** With `?embed=1` the chip bar has a first row with two single-choice filters: State (All states, then each state
  that has a market on the clock) and Type (All types, Smooth, Workforce). They combine, so QLD + Workforce shows only
  Queensland workforce markets. Pressing one sets `EMBED_OFF` to every market outside the combination; the market chips then
  still switch one by one, and the filter stays pressed. "All" and "Capitals" put both filters back to All; "None" hides every
  market and leaves the filters as they are. Nothing is saved, and the normal page has no filters.
- **State of a market.** The clock data has no state, so `EMBED_STATES` in the page lists the market names per state.
  ALBURY-WODONGA is under both NSW and VIC. A market added to the clock needs its name there, or it shows only under
  "All states". Type comes from each row's own `type`; a market whose rows disagree matches both.

## Changelog

- 2026-10-13: Saskia's saves stamp the edition with the save month; the edition badge is redesigned, enlarged and no longer editable.
- 2026-11-11: "Copy PDF Link" button right of Download PDF copies the online Property Clock PDF URL. The URL is stored in
  `reports_state` row `property-clock-pdf` (`{url, edition, updated_at}`, seeded with Edition 10, default hard-coded as a
  fallback); writers change it each edition from Edit mode → "Edit PDF Link", no code change.
- 2026-12-17: "Copy PDF Link" follows the download. It copies the newer of the typed link and the link captured when a
  writer downloads the clock PDF (`report_pdf_links.clock`), and tells that writer to upload the file. pp-os: work item
  167 (on staging 2026-12-17) does the same for a download made in pp-os, saving the file's address through
  `clock.setPdfLink` (full live clock, both dials only). Not ported: a download made in the HUB does not move the pp-os
  link, because the Worker's backfill leaves the hub's `clock` entry out on purpose. Carrying it across (have
  `clock.pdfLink` read that entry beside `clock_pdf_link` and answer the newer) is an open decision.
- 2026-12-27: `?embed=1` is rebuilt for deck slides, with markets on and off. Optional `&view=houses|units|both` (default
  both) and `&markets=<names or slugs, comma separated>` (the markets on at first; default all, `none` starts empty). It
  shows the dials, HOUSES / UNITS, the colour key and one row of chips (All, None, Capitals, then every market) on white,
  scaled to the iframe (design size 1180 x 560). A market that is off is filtered out in `computeLabelPositions`, so the
  others keep their tool positions. Read only; nothing is saved. A mouse click on a chip gives the keyboard back to the
  deck. The old embed showed the app bar and cut the dials off. Not in pp-os yet.
- 2026-12-28: the slide embed (`?embed=1`) has State and Type filters on their own row above the market chips. The chip size is
  now measured with every chip on, so the bar keeps its height when chips are switched. Not in pp-os yet.
- 2026-12-30: a Dev's save now stamps the edition too (it was the edition owner's saves only), so the month's Clock PDF can be
  made with the right edition on its face. Nothing to port to pp-os: its monthly copy from the hub stamps the edition itself.
