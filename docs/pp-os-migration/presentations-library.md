# Presentations Library — feature note

Retro note: it describes `tools/presentations-library.html` (app bar title "Slide Library") as the code stands on
2026-12-22. This repo is public: no staff names, no client names or addresses, no figures from licensed data.

## 1. What it is

A folder browser of links to the company's presentations, for all staff. The landing view shows one tile per type
(by default Buying/Selling Slides, Strategy Presentations, Client Presentations, Partner Presentations); a tile opens
that type's cards. A card is a title, a link, a "last updated" date and, for Strategy decks, an approval status.
Writers (dev or admin) switch to Edit to add, rename and delete types and cards; everyone else only views and opens.

- Entry points: the hub's Presentations chooser (`openPresentations` in `index.html`, also opened by the hub search
  entry "Presentations" and by `index.html?openPresentations=1`) has a "Library" tile. `DOCK_TOOL_RUN
  ['present-library']` is kept but no dock widget calls it.
- `?cat=<section id>` opens one type directly (used by pinned links). Each card with a link has a "Pin" button that
  pins it to the hub desktop (`_libItemPin`, `shared/desktop-pins.js`).

## 2. Why

Not recorded beyond the first commit: it was forked from the Documents tool so presentations get their own library,
storage key and table instead of sharing the Documents one.

## 3. Data

- Reads: `presentations_state`, the singleton row `id = 1`, column `payload` = `{ sections, lastEdited }`
  (`_hydrateFromCloud`). A local copy lives in `localStorage` key `ppa-presentations-data-v1` and draws first.
- Writes: `presentations_state` `update({ payload })` where `id = 1`, debounced 800 ms after each edit
  (`_scheduleCloudSave`, called from `persist`). The whole payload is replaced; last writer wins.
- Writes on load, for writers only: if the cloud row has no `lastEdited` (seed only) and the local copy holds any
  card, the local copy is pushed up.
- Who may read and write: "authenticated read presentations_state" (select, `true`); "writers update
  presentations_state" and "writers insert presentations_state" (`is_writer()`). No delete policy.
- Migration: `002_presentations_library.sql` (table, `touch_updated_at` trigger, RLS, seeds row 1). No functions,
  no storage. `scripts/gc-presentation-images.mjs` also reads this payload, so a deck image linked from the
  library is never cleaned up.

## 4. Access

- Registry key `present-library`, section `docs`; in `DEFAULT_BASELINE`, so all staff see it by default.
- Page edit gate `applyTierGate`: `level = getAccessLevel()`; `canEdit = (level === 'dev' || level === 'admin')`.
  It runs at boot and again at 200 ms and 800 ms. Non-writers get `body.ws-readonly`, which hides the View/Edit
  toggle, and `_canWriteCloud = false`, so their edits never reach the database. `getAccessLevel()` follows view-as.
- On the server, RLS `is_writer()` is the real gate. There is no page-level refusal: any signed-in staff member whose
  allowed set holds the key can view.

## 5. The check

- `node scripts/check-static.mjs` and `node scripts/smoke-pages.mjs tools/presentations-library.html`.
- No page-specific script or workflow exists.

## 6. What the OS port must copy

- `WS_DEFAULTS` gives the four types and their sub-sections; `PL_LAYOUT_OVERRIDES` (grid, column count) and
  `PL_SUBSECTION_KIND` (Strategy = status workflow) are applied to saved data on every load
  (`_applyLayoutOverrides`), so a structure change reaches people with old saved copies.
- Statuses: Approved, Awaiting Approval, In Progress (the default for a new Strategy card), Not Yet Completed.
- A card with no link shows a disabled "Not Available Yet"; links open in a new tab with `noopener noreferrer`.
- Buying/Selling gets a search box over all its cards; Enter flies the match to the centre of the screen, Enter
  again opens it, Esc returns to the box (`_renderLibSearch`, `_flyCardForward`).
- The `lastEdited` stamp (`persist`) is what tells an edited cloud row from a fresh seed. Keep it, or a seed row
  overwrites real local edits.
- Pins store hub-relative URLs (`tools/...`) because pins render on the hub.
- Deleting a type or card asks for confirmation; there is no undo and no version history.

## 7. Changelog

- 2026-05-08: first version (four folders, cloud row plus local copy); same day, status workflow on Strategy cards.
- 2026-07-12: moved onto the OS redesign shell.
- 2026-07-16: Pin buttons on the cards inside each type.
- 2026-08-01: card titles no longer collapse to nothing on narrower screens.
- 2026-08-07: Google Slides change watch added to the library, then taken out again the same day.
- 2026-08-24: registry key moved to the docs section; its dock widget went the next day.
- 2026-12-22: note written from the code as it stands; no behaviour change.
