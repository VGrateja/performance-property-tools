# Bookshelf — feature note

Retro note: written on 2026-12-22 from the code as it stands. Source page: `tools/bookshelf.html`.
This repo is public: no staff names, no client names or addresses, no figures from licensed data.

## 1. What it is

A staff library of in-hub books, read like a real book. The shelf shows each book's cover in miniature with its page
count and a "Resume" marker. Opening one flies the cover onto the stage; the reader shows one page at a time with a
page-turn animation, a Contents button, go-to-page by folio number, keyboard arrows, swipe, and a fullscreen read mode.
The first book carries a strategy flowchart: a guided mode asks questions and jumps to the matching strategy chapter.

- Opened from the Vault card "Bookshelf" in `index.html` and the hub search.
- URL: `?book=<slug>&page=<index>` opens a book at a page; the page keeps the URL in step while reading.
- Reading position is kept per book in localStorage (`pp_book_pos_<slug>`).

## 2. Why

The owner asked for an ebook tool (a shelf of covers, page turns, a clickable contents page) that looks good but stays
light on low-end machines, plus the research lead's strategy flowchart where clicking a strategy takes you to it. The
strategy papers are marked Confidential and this repo is public, so the content lives in the database and the page ships
none of it (head comment and migration 097).

## 3. Data

- Reads `books`: the shelf selects only `slug, title, subtitle, cover` ordered by `sort`; `cover` carries `pageCount`,
  `frontCount`, publisher, edition and the confidential flag, so the shelf never downloads page content. Opening a book
  selects its `payload` (chapters, contents, `tocPage`, `flowPage`, the flowchart definition, assets and pages of blocks).
- Reads `clock_state` through `shared/market-clock.js`: any image whose source matches `market-position-clock` is drawn
  as the live Market Indicator Clock from the Property Clock's saved bands; the PNG stays as the fallback.
- Writes nothing. No database function, no Storage. Not a Data Forge consumer.
- Who may write: migration `097_books.sql`, policy `books_read` (any signed-in user) and `books_write` (`is_writer()`, dev
  or admin). Books are seeded with the service role from untracked build scripts under `scratch/book-src/`; adding a book
  is one row and the shelf lists it.
- Browser-only state: reading position and the lite flag (`pp-lite`) in localStorage.

## 4. Access

- Registry key `bookshelf`, section `vault` (moved there from the docs section on day one). Groups decide who sees it.
- No tier gate in the page; `auth-gate.js` handles sign-in and the group bounce. Not `linkOpen` or `embedOpen`.
- Telemetry keeps the `book` context value; fullscreen reading counts as a present event.

## 5. The check

- `node scripts/check-static.mjs`.
- `node scripts/smoke-pages.mjs tools/bookshelf.html`.
- No tool-specific script in `scripts/`. The reader tests and fit checks used at build time are untracked, under
  `scratch/book-src/`.

## 6. What the OS port must copy

- No book content in the code. Everything, including the flowchart question text, renders from the payload.
- One cover design everywhere: the cover page, the shelf miniature and the flying clones all use `coverHtml()`.
  A separate jacket design causes a visible jump at every landing.
- One page at a time is the reading mode (`state.single = true`). Folios count from 1 after the front matter
  (`frontCount` from the payload, 4 for older payloads); front-matter labels go by page kind, not index.
- Dense pages tighten their own type in two steps after they are in the page (`fitDensity`).
- Reduced mode (prefers-reduced-motion, the `pp-lite` flag, or device memory of 4 GB or less) swaps the flip for a
  short fade.
- Performance rules from the head comment: a page turn is one compositor-only 3D flip (transform and opacity, no layout,
  no filters); `will-change` only during a turn; only nearby pages in the page; no `filter` or `backdrop-filter` on any
  ancestor of the flip (a `drop-shadow` there caused the reported glitches). Opacity on the rotating wrapper breaks 3D
  and shows the front mirrored; fades go on the faces.
- Set pages with `setPage()` so the page-kind class travels with the content, or chapter and contents pages show
  unstyled during a turn.
- `payload.slug` must equal the row's `slug`: resume is keyed off the payload, the shelf marker off the row.
- Block HTML from the payload is inserted as-is (`blockHtml`); only writers can change it.
- Paper stays light in both themes.

## 7. Changelog

- 2026-08-03: first version (shelf, reader and the first book, content in `books`, migration 097).
- 2026-08-03: moved to the Vault; entry and exit animations; one cover design.
- 2026-08-05: single-page reader with a left-hinged page flip; pages follow the source documents; dense pages tighten.
- 2026-08-05: page-block edges, turned pages left standing, smoother flip landings.
- 2026-09-08: the Market Indicator Clock image draws live from the Property Clock's saved bands.
- 2026-12-19: page errors are reported to `client_errors` (error reporter loaded).
- 2026-12-22: note written from the code as it stands; no behaviour change.
