-- 142_delete_empty_groups.sql: five staff groups that grant nothing leave the Groups panel.
--
-- The hub was restricted to the data team on 2026-12-23. Five of the twelve groups have no
-- tool ticked, so membership changed nothing for anyone: a member saw the company baseline
-- either way. Every account in them is blocked.
--
--   leads, au_staff, trust_team, finance_team, it_team
--
-- profiles.team references hub_groups(key) ON DELETE SET NULL, so the five people still
-- labelled with one of these groups become unassigned; nobody is deleted and no right
-- changes. The four other inactive groups (advisers, buyer agents, executive assistants,
-- property management) carry a tool list and stay, for when one of those people is let
-- back in.
--
-- A snapshot of all twelve groups and every assignment was saved to a local, gitignored
-- file first (scratch/hub-slim/groups-snapshot-2026-12-29.json).
--
-- The "no tool ticked" test is repeated in the statement, so a group that gained a tool in
-- the meantime is left alone. Re-runnable.

begin;

delete from public.hub_groups
 where key in ('leads', 'au_staff', 'trust_team', 'finance_team', 'it_team')
   and jsonb_array_length(tools) = 0;

commit;
