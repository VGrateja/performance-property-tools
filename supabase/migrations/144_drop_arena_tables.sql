-- 144_drop_arena_tables.sql: the Arena's tables, views and functions leave the hub database.
--
-- The Arena (typing, chess, scrabble, skribbl, sudoku) was removed from the hub on 2026-12-29;
-- the games live in the Performance OS. Nothing in the hub reads these objects any more: no
-- page, script, workflow or edge function names them, and no other table, view, function,
-- policy or trigger in the database depends on them (checked in pg_depend before this ran).
--
--   31 tables   every public.arena_* table but two, plus scrabble_words and skribbl_words
--   11 views    the arena_* ranking and points views
--   106 functions the game RPCs and their helpers
--
-- Two tables stay for now: arena_chess_matches and arena_typing_scores. They hold the only
-- copy of the chess ladder and typing history that the Performance OS has not been given,
-- and the OS copy job reads them from here. They go in a later migration, once the owner has
-- decided whether that history is carried over.
--
-- A local, gitignored backup was taken first (scratch/hub-slim/backup-arena-2026-12-29/):
-- every row of every table, and the definition of every table, view, function, index,
-- policy and grant. The migrations that built them stay in this folder as history.
--
-- No CASCADE on purpose: if anything outside this list depended on one of these objects the
-- statement would fail and the whole transaction roll back, rather than take it along.
-- Order: functions (some take a table's row type), then views, then tables. Re-runnable.

begin;

drop function if exists public._scrabble_block_if_paused(p_user_id uuid, p_action text);
drop function if exists public._scrabble_consent_window(p_status text);
drop function if exists public._scrabble_expire_requests(p_game_id uuid);
drop function if exists public._scrabble_letter_value(p_ch text);
drop function if exists public._scrabble_next_active_seat(p_game_id uuid, p_from_seat integer);
drop function if exists public._scrabble_pause_game(p_game_id uuid);
drop function if exists public._scrabble_remove_char(p_s text, p_ch text);
drop function if exists public._scrabble_resume_game(p_game_id uuid);
drop function if exists public._scrabble_shuffle_text(p_s text);
drop function if exists public._scrabble_square_premium(p_r integer, p_c integer);
drop function if exists public._scrabble_void_game(p_game_id uuid);
drop function if exists public._skribbl_void_game(p_game_id uuid);
drop function if exists public._sudoku_apply(p_grid text, p_x jsonb);
drop function if exists public._sudoku_attempt_for_update(p_user uuid, p_attempt bigint);
drop function if exists public._sudoku_attempt_penalty(p_attempt arena_sudoku_attempts);
drop function if exists public._sudoku_band_perm();
drop function if exists public._sudoku_check_grid(p_attempt arena_sudoku_attempts, p_grid text);
drop function if exists public._sudoku_check_marks(p_notes jsonb, p_colors jsonb);
drop function if exists public._sudoku_elapsed(p_attempt arena_sudoku_attempts);
drop function if exists public._sudoku_finish_special(p_player arena_sudoku_players, p_attempt arena_sudoku_attempts, p_grid text, p_elapsed bigint, p_pen bigint);
drop function if exists public._sudoku_heartbeat_ms();
drop function if exists public._sudoku_live(p_attempt arena_sudoku_attempts);
drop function if exists public._sudoku_new_attempt(p_user uuid, p_stage integer);
drop function if exists public._sudoku_pause_start(p_attempt arena_sudoku_attempts);
drop function if exists public._sudoku_paused_refusal();
drop function if exists public._sudoku_payload(p_attempt arena_sudoku_attempts);
drop function if exists public._sudoku_penalty(p_mistakes integer, p_hints integer);
drop function if exists public._sudoku_player(p_cost real);
drop function if exists public._sudoku_reconcile(p_attempt arena_sudoku_attempts);
drop function if exists public._sudoku_solution(p_attempt arena_sudoku_attempts);
drop function if exists public._sudoku_special_new_attempt(p_user uuid, p_special integer);
drop function if exists public._sudoku_stale_after();
drop function if exists public._sudoku_streak_info(p_user uuid);
drop function if exists public._sudoku_touch(p_attempt bigint);
drop function if exists public._sudoku_xform_random(p_variant text);
drop function if exists public.abandon_stale_chess_games(p_idle_minutes integer);
drop function if exists public.accept_chess_challenge(p_challenge_id bigint);
drop function if exists public.accept_join_request(p_lobby_id uuid, p_requester_id uuid);
drop function if exists public.accept_lobby_invite(p_lobby_id uuid);
drop function if exists public.accept_skribbl_join_request(p_lobby_id uuid, p_user_id uuid);
drop function if exists public.cancel_scrabble_lobby(p_lobby_id uuid);
drop function if exists public.cancel_skribbl_lobby(p_lobby_id uuid);
drop function if exists public.create_scrabble_lobby(p_max_players integer, p_ranked boolean, p_turn_time_seconds integer);
drop function if exists public.create_skribbl_lobby(p_max_players integer, p_rounds integer, p_draw_secs integer, p_topic text, p_difficulty text);
drop function if exists public.decline_lobby_invite(p_lobby_id uuid);
drop function if exists public.delete_chess_match(p_match_id bigint);
drop function if exists public.delete_scrabble_match(p_match_id bigint);
drop function if exists public.expire_scrabble_pause_request(p_game_id uuid);
drop function if exists public.expire_scrabble_turn(p_game_id uuid);
drop function if exists public.expire_stale_scrabble_lobbies();
drop function if exists public.expire_stale_skribbl_lobbies();
drop function if exists public.expire_void_scrabble_game(p_game_id uuid);
drop function if exists public.get_scrabble_rack_counts(p_game_id uuid);
drop function if exists public.invite_to_scrabble_lobby(p_lobby_id uuid, p_invitee_id uuid);
drop function if exists public.invite_to_skribbl_lobby(p_lobby_id uuid, p_user_id uuid);
drop function if exists public.kick_lobby_player(p_lobby_id uuid, p_target_id uuid);
drop function if exists public.kick_skribbl_lobby_player(p_lobby_id uuid, p_user_id uuid);
drop function if exists public.leave_scrabble_lobby(p_lobby_id uuid);
drop function if exists public.leave_skribbl_lobby(p_lobby_id uuid);
drop function if exists public.request_join_scrabble_lobby(p_lobby_id uuid);
drop function if exists public.request_join_skribbl_lobby(p_lobby_id uuid);
drop function if exists public.request_pause_scrabble_game(p_game_id uuid);
drop function if exists public.request_resume_scrabble_game(p_game_id uuid);
drop function if exists public.request_skribbl_void(p_game_id uuid);
drop function if exists public.request_void_scrabble_game(p_game_id uuid);
drop function if exists public.resign_scrabble_game(p_game_id uuid);
drop function if exists public.respond_pause_scrabble_game(p_game_id uuid, p_agree boolean);
drop function if exists public.respond_resume_scrabble_game(p_game_id uuid, p_agree boolean);
drop function if exists public.respond_skribbl_invite(p_lobby_id uuid, p_accept boolean);
drop function if exists public.respond_skribbl_void(p_game_id uuid, p_agree boolean);
drop function if exists public.respond_void_scrabble_game(p_game_id uuid, p_agree boolean);
drop function if exists public.scrabble_paused_game_for(p_user_id uuid);
drop function if exists public.scrabble_release_other_lobbies(p_user_id uuid, p_keep_lobby_id uuid);
drop function if exists public.settle_scrabble_game(p_game_id uuid, p_termination text);
drop function if exists public.skribbl_choose_word(p_game_id uuid, p_index integer);
drop function if exists public.skribbl_choose_word_auto(p_game_id uuid);
drop function if exists public.skribbl_close(p_a text, p_b text);
drop function if exists public.skribbl_close_turn(p_game_id uuid, p_reason text);
drop function if exists public.skribbl_hint(p_word text, p_reveals integer);
drop function if exists public.skribbl_leave_game(p_game_id uuid);
drop function if exists public.skribbl_norm(p_text text);
drop function if exists public.skribbl_pick_choices(p_game_id uuid, p_topic text, p_difficulty text);
drop function if exists public.skribbl_tick(p_game_id uuid);
drop function if exists public.start_scrabble_lobby(p_lobby_id uuid);
drop function if exists public.start_skribbl_lobby(p_lobby_id uuid);
drop function if exists public.submit_scrabble_move(p_game_id uuid, p_kind text, p_tiles jsonb, p_exchange_letters text, p_clock_remaining_ms integer);
drop function if exists public.submit_skribbl_guess(p_game_id uuid, p_text text);
drop function if exists public.sudoku_check(p_attempt bigint, p_cell integer, p_digit integer);
drop function if exists public.sudoku_complete_tutorial();
drop function if exists public.sudoku_daily_board(p_day date);
drop function if exists public.sudoku_daily_overview();
drop function if exists public.sudoku_daily_start(p_day date);
drop function if exists public.sudoku_heartbeat(p_attempt bigint);
drop function if exists public.sudoku_hint(p_attempt bigint, p_cell integer, p_token boolean);
drop function if exists public.sudoku_overview();
drop function if exists public.sudoku_pause(p_attempt bigint, p_grid text, p_notes jsonb, p_colors jsonb);
drop function if exists public.sudoku_ranking(p_limit integer);
drop function if exists public.sudoku_restart(p_attempt bigint);
drop function if exists public.sudoku_resume(p_attempt bigint);
drop function if exists public.sudoku_save(p_attempt bigint, p_grid text, p_notes jsonb, p_colors jsonb);
drop function if exists public.sudoku_sprint_overview(p_week date);
drop function if exists public.sudoku_sprint_start(p_slot integer, p_week date);
drop function if exists public.sudoku_stage_board(p_stage integer);
drop function if exists public.sudoku_start(p_stage integer);
drop function if exists public.sudoku_stats();
drop function if exists public.sudoku_submit(p_attempt bigint, p_grid text);

drop view if exists
  public.arena_chess_points, public.arena_scrabble_points, public.arena_skribbl_points,
  public.arena_sudoku_best, public.arena_sudoku_clear_days, public.arena_sudoku_ranking,
  public.arena_sudoku_special_ranks, public.arena_sudoku_sprint_totals,
  public.arena_sudoku_sprint_winners, public.arena_sudoku_stage_ranks,
  public.arena_sudoku_streaks;

drop table if exists
  public.arena_chess_challenges, public.arena_chess_games, public.arena_chess_moves,
  public.arena_scrabble_bags, public.arena_scrabble_game_players, public.arena_scrabble_games,
  public.arena_scrabble_lobbies, public.arena_scrabble_lobby_players,
  public.arena_scrabble_match_players, public.arena_scrabble_matches,
  public.arena_scrabble_moves, public.arena_scrabble_racks, public.arena_skribbl_game_players,
  public.arena_skribbl_games, public.arena_skribbl_guesses, public.arena_skribbl_lobbies,
  public.arena_skribbl_lobby_players, public.arena_skribbl_match_players,
  public.arena_skribbl_matches, public.arena_skribbl_rounds, public.arena_sudoku_attempts,
  public.arena_sudoku_clears, public.arena_sudoku_crowns, public.arena_sudoku_players,
  public.arena_sudoku_special_clears, public.arena_sudoku_special_secrets,
  public.arena_sudoku_specials, public.arena_sudoku_stage_secrets, public.arena_sudoku_stages,
  public.scrabble_words, public.skribbl_words;

commit;
