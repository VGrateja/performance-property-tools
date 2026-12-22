# Arena Chess — feature note

Retro note: it describes `tools/arena-chess.html` as the code stands on 2026-12-22. Registry key `arena-chess`
(sec `arena`).

## 1. What it is

An online chess ladder for staff. A player challenges someone who has the page open, picks colour, ranked or casual and
a time control; the two play live on one board and the result is written on its own. Others can watch any live game.
Ranked games move an Elo-style points ladder (start 1000, K=32); the first ten ranked games show as provisional.

- Opened from the home page's Arena window and dock tile, hub search, the Arena landing card (`tools/arena.html`), and
  the "Live now" feeds on both pages (incoming challenge: Open; live game: Watch).
- No URL parameters. The app bar's Arena button goes to `tools/arena.html`.

## 2. Why

Not recorded.

## 3. Data

- Reads: `arena_chess_points` (view: each player's latest ranked `*_pts_after`, game count, provisional flag),
  `arena_chess_matches` (last 20), `arena_chess_challenges` (my pending ones), `arena_chess_games` (active, last 20),
  `arena_chess_moves` (the open game), `profiles` (own `tier` only).
- Writes, and who may (policies in `005_arena_chess.sql` and `006_arena_chess_online.sql`, rewritten in
  `026_supabase_linter_fixes.sql`):
  - `arena_chess_challenges`: insert by the challenger ("challenger insert arena chess challenges"); decline or cancel
    by either side ("participants update arena chess challenges"). Expiry is 10 minutes (column default).
  - `arena_chess_games`: created only by `accept_chess_challenge` (security definer: challengee only, still pending,
    not expired; resolves a random colour server-side and snapshots both players' points). Draw offers, the cached FEN
    and the final status are client updates under "participants update arena chess games".
  - `arena_chess_moves`: insert by either player of the game ("participants insert arena chess moves").
  - `arena_chess_matches`: insert where `created_by_user_id = auth.uid()` ("users insert own arena chess matches").
    The points before and after are computed in the browser. Delete: "writers delete arena chess matches"
    (`is_writer()`) and `delete_chess_match` (security definer, `current_tier() = 'dev'`, `110_arena_match_delete.sql`).
- **Writes on load:** boot calls `abandon_stale_chess_games` (`047_arena_chess_abandon_stale.sql`), which marks any
  active game with no move for 3 hours (floor 60 minutes) as `abandoned`. No match row is written for it.
- Realtime: presence `arena_chess_lobby` (keyed by email); postgres changes on `arena_chess_challenges_<userId>`,
  `arena_chess_games_lobby`, `arena_chess_moves_<gameId>` and `arena_chess_game_<gameId>`. The three tables are in the
  `supabase_realtime` publication (006).
- Other migrations: `007_arena_chess_points_security_invoker.sql` (view runs as the caller),
  `008_diagnostic_drop_arena.sql` (a one-off diagnostic that dropped the arena objects; recorded as applied).
- Browser storage: `arena-chess-muted`.
- Library: chess.js 0.10.3 from a CDN, pinned with SRI.

## 4. Access

- Registry key `arena-chess`, section `arena`; in `DEFAULT_BASELINE` (the company baseline group).
- Page gate `arenaGate()` reads `getAccessLevel()` (the view-as tier):
  `const ALLOWED = ['dev', 'admin', 'leads', 'company'];`
  anyone else goes to `../`. `shared/auth-gate.js` applies the group rule on top.
- Dev only: the ✕ on a history row and the delete modal. It keys off the real `profiles.tier`, not view-as, asks for
  the password again (`signInWithPassword`), then calls `delete_chess_match`.

## 5. The check

- `node scripts/check-static.mjs` and `node scripts/smoke-pages.mjs tools/arena-chess.html`.
- No script or test specific to this tool.

## 6. What the OS port must copy

- chess.js is the referee. Moves are stored as SAN with a ply number; `openGameInternal` rebuilds the game by replaying
  the moves table. `current_fen` is only a cache for the lobby.
- Clocks: time control is `minutes` or `minutes+increment`, at most 180 minutes (`parseTimeControl`). Ranked games must
  have a clock; casual may be untimed. Each move stores the mover's remaining ms after the increment. `tickClock`
  subtracts wall-clock time, not tick counts.
- One writer per ending (`declareResult`): the player who mates, resigns, accepts a draw, or whose own clock hits zero
  writes the match row and closes the game. The other side picks it up from the game UPDATE (`handleGameUpdate`,
  `fetchLatestMatchForGame`). `_resultPending` stops a second write.
- Draws by rule (stalemate, insufficient material, threefold, fifty-move) end as `draw`; a new move clears a draw offer.
- An incoming move that chess.js rejects reloads the whole game (`handleIncomingMove`).
- Only people with the page open can be challenged (the opponent list is the presence list).
- The colour of a random challenge is chosen on the server, never by a client.

## 7. Changelog

- 2026-05-10: first version (hot-seat board, results recorded automatically; migration 005).
- 2026-05-10: online-play schema: challenges, games, moves and the accept function (migration 006).
- 2026-05-15: full online client (lobby, challenges, spectating, clocks, draw offers, sounds); open to dev, admin, staff.
- 2026-05-18: lobby redesign, bigger board, "Resume your game" callout, result shown beside the board.
- 2026-06-19: online games idle for 3 hours are marked abandoned on page load (migration 047).
- 2026-07-12: Performance OS skin.
- 2026-08-21: dev-only delete of a history match, behind a password re-entry (migration 110).
- 2026-12-22: note written from the code as it stands; no behaviour change.
