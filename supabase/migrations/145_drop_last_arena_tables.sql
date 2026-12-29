-- 145_drop_last_arena_tables.sql: the last two Arena tables leave the hub database.
--
-- Migration 144 dropped the rest of the Arena's database objects and held these two back,
-- because the Performance OS had not been given their history (three chess matches, 31
-- typing runs). The owner decided on 2026-12-29 that it is not carried over: the OS has its
-- own, newer game data. Both tables are in the same local, gitignored backup as the rest
-- (scratch/hub-slim/backup-arena-2026-12-29/), every row and every definition.
--
-- No CASCADE on purpose, as in 144. Re-runnable.

begin;

drop table if exists public.arena_chess_matches, public.arena_typing_scores;

commit;
