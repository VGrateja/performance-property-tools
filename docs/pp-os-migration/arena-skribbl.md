# Arena Skribbl — feature note

Retro note: it describes `tools/arena-skribbl.html` as the code stands on 2026-12-22. Registry key `arena-skribbl` (sec
`arena`). Server engine: `supabase/migrations/091_arena_skribbl.sql` and `092_arena_skribbl_void_game.sql`.

## 1. What it is

A draw-and-guess party game for staff, modelled on skribbl.io. A host opens a lobby (topic, difficulty, 2 to 12 players,
1 to 8 rounds, 60/80/120 seconds to draw) and invites people who are online or accepts their join requests. Each turn one
player picks one of three words and draws it; the others guess in the chat, with letter hints and "so close" feedback.
Points add up across games into a leaderboard shown on the Arena page.

- Opened from the "More games" overlay on `tools/arena.html`, the home page's Arena window and dock tile, hub search,
  and the Arena "Live now" feed (invite: Open; live game: Watch).
- URL parameter `?game=<id>` opens that game straight away. Without it, boot rejoins any active game the user is in.

## 2. Why

Built at the owner's request as a fourth Arena game, with full skribbl.io parity. It sits behind "More games", not on
the main Arena grid, by the owner's call. Players are capped at 12 because every player draws once per round, so a large
room makes a round very long.

## 3. Data

- Reads: `arena_skribbl_lobbies`, `arena_skribbl_lobby_players`, `arena_skribbl_games`, `arena_skribbl_game_players`,
  `arena_skribbl_guesses` (chat log), `arena_skribbl_rounds` (the drawer's own row only), `skribbl_words` (editor).
- Writes: game tables have SELECT policies only; every change goes through SECURITY DEFINER functions granted to
  `authenticated`: `create_skribbl_lobby`, `request_join_skribbl_lobby`, `invite_to_skribbl_lobby`,
  `respond_skribbl_invite`, `accept_skribbl_join_request`, `kick_skribbl_lobby_player`, `leave_skribbl_lobby`,
  `cancel_skribbl_lobby`, `start_skribbl_lobby`, `skribbl_choose_word`, `submit_skribbl_guess`, `skribbl_tick`,
  `skribbl_leave_game`, `request_skribbl_void`, `respond_skribbl_void`. Several are called through the page's
  `call()`/`fire()` helpers, so `scripts/tool-index.mjs` does not list them all.
- `skribbl_words`: insert and delete from the page under "writers manage skribbl words" (`is_writer()`).
- Finished games write `arena_skribbl_matches` and `arena_skribbl_match_players` (inside `skribbl_tick`); the view
  `arena_skribbl_points` sums them. A voided game writes no match row.
- **Writes on load:** opening the lobby list calls `expire_stale_skribbl_lobbies` (cancels open lobbies older than
  2 hours). In a game every client calls `skribbl_tick` every 3 seconds and when its own countdown hits zero.
- Realtime: presence `arena_skribbl_lobby` (keyed by email); postgres changes on `skribbl_lobbies`,
  `skribbl_lobby_players`, `skribbl_game_<id>`, `skribbl_players_<id>`, `skribbl_guesses_<id>`; broadcast
  `skribbl_chat_<id>` (free chat, never stored) and `skribbl_draw_<id>` (events `s`, `f`, `clear`, `snap`, `snapreq`).

## 4. Access

- Registry key `arena-skribbl`, section `arena`; in `DEFAULT_BASELINE` (the company baseline group).
- The page has no tier list of its own. `shared/auth-gate.js` handles sign-in and the group rule.
- Word-pool editor (lobby view): hidden unless `sbCurrentProfile()` returns tier `dev` or `admin`. RLS is the real gate.

## 5. The check

- `node scripts/check-static.mjs` and `node scripts/smoke-pages.mjs tools/arena-skribbl.html`.
- No script or test specific to this tool.

## 6. What the OS port must copy

- The word must never reach a guesser. It lives only in `arena_skribbl_rounds`, readable by its drawer ("drawer reads
  own skribbl round"). Guessers see the masked hint, word length and deadline that the functions copy onto the game row.
  A correct guess is checked on the server and logged with no text; "so close" goes to the guesser only.
- The server owns the clock: each phase has `phase_ends_at`; `skribbl_tick` is the one idempotent advance (auto-pick
  after 20 s, hints at 45% and 75% of draw time, 7 s reveal, next drawer or round, finish). No client owns it.
- Scoring (`submit_skribbl_guess`, `skribbl_close_turn`): guesser
  `max(60, 100 + 200 × time-left share − 20 × (rank − 1))`; drawer `200 × correct / eligible`. A turn ends
  early when every eligible guesser has solved it.
- Drawing goes over broadcast, never the database: points in 0 to 1 coordinates, batched every 55 ms. Each stroke has
  an id and later batches continue it (`applyStrokeBatch`, `drawContinuation`), or watchers see broken lines. A late
  joiner sends `snapreq`; the drawer replies with the last 400 items. Undo re-sends a snapshot.
- Void (092): any active player asks; all others must agree within 60 s; a decline gives the asker a 5-minute cooldown;
  a timeout is not a decline. Expiry is swept inside `skribbl_tick`.
- Chat shares one input with guesses (tabs). Anyone who knows the word is blocked from typing it while the round is
  live (`wouldSpoil`, a courtesy, not security). After the final card, "Stay & chat" keeps the room open.
- Traps in the code: supabase-js builders are lazy, so fire-and-forget calls go through `fire()`; any class with a
  `display` rule needs a `[hidden]{display:none}` guard.
- Word editor: splits on newlines or commas, trims, de-dupes, max 40 characters; flags a bucket under 12 words as thin.

## 7. Changelog

- 2026-07-28: first version (server engine in migration 091; game behind the Arena "More games" card).
- 2026-07-28: void game (migration 092), lobby presence and invites, matching Scrabble.
- 2026-07-28: chat box, unbroken strokes for watchers, stay and chat after the game.
- 2026-07-31: word-pool editor for dev and admin.
- 2026-12-22: note written from the code as it stands; no behaviour change.
