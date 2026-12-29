-- 141_drop_unused_tables.sql: four tables that nothing reads or writes leave the database.
--
-- The hub was restricted to the data team on 2026-12-23. A sweep on 2026-12-29 found four
-- tables with no reader or writer anywhere: no hub page, shared file, script, workflow or
-- Edge Function names them, no view, function, trigger or foreign key depends on them, and
-- the Performance OS copy jobs do not read them.
--
--   os_announcements, os_events   empty; created by hand for a desktop experiment, never
--                                 declared in a migration file
--   runway_snapshots (015)        empty; the Runway tool's "save a snapshot" button left the
--                                 hub in the 2026-07 audit
--   rdp_civ (050)                 36 rows, all computed 2026-06-26; the script that filled it
--                                 was removed 2026-12-23 and the Data Forge card derives the
--                                 same figures on the fly
--
-- Each table's definition, policies and grants, and the 36 rdp_civ rows, were exported to a
-- local, gitignored backup first (scratch/hub-slim/backup-unused-tables-2026-12-29/).
--
-- No "cascade" on purpose: if anything did depend on one of these, the statement fails and
-- the whole file rolls back. Re-runnable: everything is "if exists".

begin;

drop table if exists public.os_announcements;
drop table if exists public.os_events;
drop table if exists public.runway_snapshots;
drop table if exists public.rdp_civ;

commit;
