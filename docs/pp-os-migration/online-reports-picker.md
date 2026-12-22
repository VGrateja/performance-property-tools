# Residential Research Reports picker — feature note

Retro note, written from the code as it stands. Page: `tools/online-reports-picker.html`.

## 1. What it is

One flat A to Z list of every research report: the eight capitals, the 28 regional reports, the National and
Commercial reports and the National Property Clock. Each row opens its report in a new tab, and a "Copy PDF link"
button copies the shareable PDF link. A filter box narrows the list as you type.
- Opened from: the dock's Residential Research Reports tile (`index.html`, `DOCK_TOOL_RUN['online-reports']`).
- Rows link to `online-reports.html?cluster=<c>&region=<slug>`, `national-report.html`, `commercial-report.html` and
  `property-clock.html`.
- URL parameter: `lite=1` adds `lite=1` to every row link, retitles the page, and copies lite links for regional rows.
  No hub caller that passes it was found.

## 2. Why

From the code comments: it replaced the hub's floating cluster modal (the owner, 2026-08-24), and the research lead
asked for one long alphabetical list with a copy-link button on every row (2026-08-25). Copy writes both a hyperlink
named after the report and the bare URL, so it pastes as a link in email and as a URL in an address bar (staff
request, 2026-09-09).

## 3. Data

- Reads, both single rows with `id=1`, using `.limit(1)` (a comment notes `.single()` returns 406 when RLS hides the
  row):
  - `report_pdf_links`: the Google Cloud links captured when a report is downloaded. Keys: region slug,
    `lite:<slug>`, and `clock`, `commercial`, `national`.
  - `documents_state`: fallback only. Items of section `research-links`, matched by title. These are the renderer's
    Supabase links, used for a report nobody has downloaded since capture began. Never used for a lite row.
- Writes: none. Database functions: none. Storage: none.
- The report list itself is hard-coded in the page. Nothing is typed in here.
- Who writes what it reads: `report_pdf_links` "writers insert/update report_pdf_links" (`is_writer()`,
  `078_report_pdf_links.sql`); `documents_state` "writers insert/update documents_state" (`001_init.sql`).

## 4. Access

- Not in `shared/tool-registry.js`, and the page does not load it, so the group deep-link check in
  `shared/auth-gate.js` lets any signed-in staff member open it. Signed-out visitors are sent to the hub.
- The page has no tier gate of its own.

## 5. The check

- `node scripts/check-static.mjs` and `node scripts/smoke-pages.mjs tools/online-reports-picker.html`.
- No page-specific script or workflow. `scripts/build-reports-picker.mjs` once generated this page but is out of date
  (see section 6).

## 6. What the OS port must copy

- Row key rules (`capturedKey()`): regional rows turn the name into a slug (`Central Coast` to `central-coast`), with
  `lite:` in front in lite mode. Research rows match by keyword, and `clock` must be tested first because
  "National Property Clock" also contains "national". Research rows keep their full link in lite mode.
- Link choice (`wire()`): the captured link wins; else the Documents fallback (never for lite); else the button stays
  hidden rather than showing one that does nothing. The tooltip says which source and the capture date.
- `wire()` runs twice on purpose (after load and 1.5 s later, as the client can arrive late); `btn._wired` stops a
  second listener.
- Copy (`copy()`): `PP_COPY_LINK.copy(url, name)` from `shared/copy-link.js`, then `navigator.clipboard.writeText`,
  then a hidden textarea, then a prompt.
- The page is hand-maintained since 2026-09-07. Do not regenerate it with `scripts/build-reports-picker.mjs`: that
  script still writes the older version that reads only `documents_state`.

## 7. Changelog

- 2026-08-25: first version (replaced the cluster modal; flat list with Copy PDF link).
- 2026-08-25: cache-busting stamps added and the generator script tracked.
- 2026-09-07: Copy PDF link copies the captured Google Cloud link, with the Documents link as fallback.
- 2026-09-09: copy writes a hyperlink named after the report as well as the plain URL.
- 2026-12-19: page errors reported through `shared/error-reporter.js`.
- 2026-12-22: note written from the code as it stands; no behaviour change.
- 2026-12-22: the database library is pinned to 2.112.3 with an integrity hash, like every other page (it loaded the
  floating `@2` with no hash).
