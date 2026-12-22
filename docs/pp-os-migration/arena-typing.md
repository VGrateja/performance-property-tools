# Arena Typing Test — feature note

Retro note: it describes `tools/arena-typing.html` as the code stands on 2026-12-22. Registry key `arena-typing` (sec
`arena`).

## 1. What it is

A Monkeytype-style 60-second typing test for staff. The run starts on the first keystroke; at zero the page shows net
WPM, raw WPM, accuracy, consistency, a correct/wrong/extra/missed character count and a per-second WPM chart, and saves
the run. Two word lists, "English" and "English + Real Estate", each keep their own leaderboard (top 10, one row per
player: their best) and their own private history of the user's last 50 runs.

- Opened from the home page's Arena window and dock tile, hub search, and the Arena landing card (`tools/arena.html`).
- No URL parameters. The app bar's Arena button goes to `tools/arena.html`.

## 2. Why

Not recorded.

## 3. Data

- Reads: `arena_typing_scores` (leaderboard: top 200 rows by WPM for 60 s and the active word list, de-duplicated by
  email in the browser; history: the user's own rows, newest 50, with `chart_data`), `profiles` (own `full_name`).
- Writes: one insert into `arena_typing_scores` per finished run, under "users insert own arena scores"
  (`user_id = auth.uid()`). The row carries `player_email` and `player_name` so the leaderboard needs no join to
  `profiles`. Delete exists for writers ("writers delete arena scores", `is_writer()`); the page has no delete control.
- CHECK constraints bound a row: `wpm` 0 to 400, `raw_wpm` 0 to 600, `accuracy` and `consistency` 0 to 100,
  `mode_seconds` in (15, 30, 60), `word_list` in ('english', 'real-estate', 'code').
- Migrations: `003_arena.sql` (table, index on mode + list + WPM, policies), `004_arena_typing_chart.sql` (`chart_data`
  jsonb), `026_supabase_linter_fixes.sql` (insert policy rewritten), `008_diagnostic_drop_arena.sql` (one-off drop of
  the arena objects; recorded as applied).
- No database functions, storage or realtime. Does not write on load.
- Browser storage: `ppa-typing-wordlist` keeps the chosen list.
- The word lists are inline in the page (`WORDS_ENGLISH_BASE`, `WORDS_REAL_ESTATE_BASE`, merged into `WORDS_COMBINED`).

## 4. Access

- Registry key `arena-typing`, section `arena`; in `DEFAULT_BASELINE` (the company baseline group).
- Page gate `arenaGate()` reads `getAccessLevel()` (the view-as tier):
  `const ALLOWED = ['dev', 'admin', 'leads', 'company'];`
  anyone else goes to `../`. `shared/auth-gate.js` applies the group rule on top.
- Every signed-in user can read every row (the leaderboard needs it). History is scoped to the user in the query only;
  the code says so: a UI scope, not a security boundary.

## 5. The check

- `node scripts/check-static.mjs` and `node scripts/smoke-pages.mjs tools/arena-typing.html`.
- No script or test specific to this tool.

## 6. What the OS port must copy

- The maths (`finishTest`, `computeConsistency`): net WPM = correct chars / 5 per minute; raw WPM = all typed chars / 5
  per minute; accuracy = correct / typed; consistency = 100 × (1 − stddev / mean) of per-second net WPM, clamped 0 to
  100, and 0 with fewer than three samples.
- Chart (`buildChartData`, `renderWpmChart`): one sample per second, net and raw lines, error markers; plain inline SVG.
  The same payload is saved in `chart_data` and redrawn as sparklines in History.
- Word feed (`generateWords`): shuffle the pool once per lap so no word repeats within a lap, and never the same word
  across a lap seam. This replaced random picks after a word showed up three times in one minute.
- Keys: Tab then Enter restarts; Esc closes the open popup. Backspace is handled on `keydown`, not the hidden input's
  `input` event, because some browsers skip that event on an empty input or when focus has moved.
- Caret under page zoom (`paintCursor`): `fit-screen.js` scales with CSS `zoom`, so rect deltas are divided by the zoom
  before positioning the caret, or it drifts right as you type.
- Scores are client-computed. The database checks only the owner of the row and the CHECK ranges.

## 7. Changelog

- 2026-05-09: first version (typing test and leaderboard as an Arena page; migration 003).
- 2026-05-10: per-second WPM chart saved with each run (migration 004); smoother caret and line scroll.
- 2026-05-15: open to dev, admin and staff tiers.
- 2026-05-18: leaderboard shows one row per player, their best run.
- 2026-06-17: caret stays aligned when the page is scaled down to fit a smaller screen.
- 2026-07-12: Performance OS skin; History and Leaderboard buttons moved below the app bar.
- 2026-12-22: note written from the code as it stands; no behaviour change.
