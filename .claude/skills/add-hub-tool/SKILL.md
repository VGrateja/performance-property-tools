---
name: add-hub-tool
description: Add a new tool page to the hub the way the existing ones are built, so it is governed by groups, reports its errors, passes the checks and carries a feature note. Use when asked to build, add or scaffold a new hub tool or page, or to register an existing page that is not showing for staff.
---

# Adding a tool to the hub

A tool is one self-contained page plus four small registrations. Miss one and the page works for the builder but is
invisible, ungoverned or silent for everyone else. Nothing here is committed or pushed without the owner's word.

## Before building

Write sections 1 to 5 of `docs/pp-os-migration/_TEMPLATE.md` as `docs/pp-os-migration/<tool>.md` (what, why, data,
access, the check) and get the owner's yes. Say plainly if an existing tool already covers the need.

## Build

1. **The page.** `tools/<tool>.html`. Copy the `<head>` of a small recent page (`tools/vr-projection.html`) so the shared
   files load in the standard order: `os-chrome.js`, `os-theme.css`, `supabase-client.js`, `error-reporter.js`,
   `tool-registry.js`, `auth.js`, `auth-gate.js`, `pp-telemetry.js`. Keep each `?v=` stamp as copied; the stamp script
   maintains them. Colours and fonts come from the theme variables (default theme is dark), never a hand-picked hex.
2. **The registry key.** Add `'<tool>': { sec, file, label }` to `TOOLS` in `shared/tool-registry.js`. `sec` is the dock
   section the card lives in. Then run `node scripts/stamp-shared-assets.mjs`: every page's stamp for that file moves, and
   all of those pages belong in the same commit as the registry change.
3. **The home page.** In `index.html`, add the card to `var APPS = [` under its section (`{ key, n, icon, t, d, run }`) and
   an entry to the search list (`{ key, label, kw, icon, run }`). Both carry the registry `key`.
4. **Data.** Reads and writes go through `window.sb`. A new table needs a migration file, RLS policies AND explicit GRANTs,
   and a row with status `pending` in `supabase/APPLIED_MIGRATIONS.md`. Writes are limited by RLS: `is_writer()` for
   editors everywhere, or a tool-scoped predicate (`is_writer() OR has_tool_role('<tool>')`) when the tool has its own
   editors. Never gate a write only in the page.
5. **No data in the repo.** Content, client records and licensed figures live in the database and are fetched at runtime.

## Check

- `npm run check`, then `node scripts/smoke-pages.mjs tools/<tool>.html index.html`.
- `node scripts/tool-index.mjs <tool>`: the registry key, the tables it reads and writes and the feature note should all
  show, and nothing unexpected under "writes".
- Drive the page yourself over HTTP (not `file://`) as an editor and as a viewer.
- Write the check from section 5 of the note so it fails before the build and passes after.

## Hand over

Tell the owner: the page is built and uncommitted; which files to commit together; whether a migration is waiting to be
applied; and that the tool shows for staff only after it is ticked into a group in the Groups panel (dev sees it at once).
Finish sections 6 and 7 of the feature note.
