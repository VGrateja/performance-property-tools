# Lite Report Links — feature note

Retro note, written from the code as it stands. Page: `tools/lite-report-links.html`.

## 1. What it is

A copy board for the shareable Google Cloud links of the Lite regional reports. It lists the 36 regional reports in four
groups (capitals, QLD, NSW, VIC/WA/TAS), each with its capture date, an "Open" link and a "Copy link" button. A filter
box narrows the rows and "Copy all" copies every captured link, one `Name: URL` per line.
- Opened from: the Vault card "Lite Report Links" (`index.html`, key `lite-links`) and the Research Pipeline board
  (`tools/data-architecture.html`). No URL parameters.

## 2. Why

From the private notes: advisors needed permanent links to send clients instead of the expiring Supabase links. The
downloaded PDF name ends in a random code, so the link can only be known when the file is named, which is why it is
captured at download (`078_report_pdf_links.sql` header says the same). This page is the fast-copy view of the lite
links. Copy writes a hyperlink named after the region plus the plain URL (staff request, 2026-09-09).

## 3. Data

- Reads: `report_pdf_links` row `id=1`, keeping only keys that start with `lite:`. Each entry gives `url` and `date`.
- Writes: none. Database functions: none. Storage: none.
- The entries are written by `tools/online-reports.html` when someone downloads a Lite report (key `lite:<slug>`).
  The file itself must then be uploaded to Google Cloud by hand, or the link points at nothing.
- The region list is hard-coded in `CLUSTERS`; it mirrors `RESEARCH_LINKS_BY_SUB` in `scripts/render-reports.mjs`.
- Who may write the table: "writers insert/update report_pdf_links" (`is_writer()`, `078_report_pdf_links.sql`).
  Any signed-in user may read it.

## 4. Access

- Registry key `lite-links`, section `vault`. Not in `DEFAULT_BASELINE`, so only dev, unassigned admins and groups
  with the tick see it; `shared/auth-gate.js` sends anyone else back to the hub.
- No tier gate inside the page.

## 5. The check

- `node scripts/check-static.mjs` and `node scripts/smoke-pages.mjs tools/lite-report-links.html`.
- No page-specific script or workflow.

## 6. What the OS port must copy

- Rows with no captured link show "Download the Lite report to populate" and are dimmed; the count reads
  "N of 36 captured".
- `copyText()`: single-row copy uses `PP_COPY_LINK.copy(url, name)` (HTML link plus plain URL). "Copy all" passes no
  label, so it always copies plain text, never a link.
- Keep the region list in step with the renderer's list; there is no lite edition of National, Commercial or the Clock.
- A load error mentioning a missing relation tells the user to apply migration 078.

## 7. Changelog

- 2026-07-13: first version.
- 2026-07-19: given the Staff Groups key `lite-links`, so groups decide who sees it.
- 2026-09-09: Copy link writes a hyperlink named after the region as well as the plain URL.
- 2026-12-19: page errors reported through `shared/error-reporter.js`.
- 2026-12-22: note written from the code as it stands; no behaviour change.
