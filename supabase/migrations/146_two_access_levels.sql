-- 146_two_access_levels.sql: the hub's access screens are cut to two levels, Dev and Admins.
--
-- Only the owner (dev tier) and the data team (admin tier) sign in since 2026-12-23. From
-- this change an admin sees exactly the ticks on the 'admins' row: the company baseline is
-- no longer added on top (shared/auth.js). Two steps:
--
--   1. Copy the baseline's ticks into the 'admins' row, so the Admins keep every tool they
--      see today. Order is kept and a key already there is not repeated.
--   2. Delete the five group rows that nobody who can sign in belongs to:
--        au_advisors, buyer_agent, pre_dd_team, pm_team, ea_team
--      profiles.team references hub_groups(key) ON DELETE SET NULL, so their members become
--      unassigned; nobody is deleted and no right changes.
--
-- 'company_baseline' stays: a Staff-tier account (the PDF renderer, the test accounts) still
-- reads it. Safe to run twice.

begin;

update public.hub_groups a
   set tools = (
         select coalesce(jsonb_agg(k order by ord), '[]'::jsonb)
           from (
             select k, min(ord) as ord
               from (
                 select e.k, e.ord
                   from jsonb_array_elements_text(a.tools) with ordinality e(k, ord)
                 union all
                 select e.k, 1000 + e.ord
                   from public.hub_groups b,
                        jsonb_array_elements_text(b.tools) with ordinality e(k, ord)
                  where b.key = 'company_baseline'
               ) u
              group by k
           ) s
       )
 where a.key = 'admins';

delete from public.hub_groups
 where key in ('au_advisors', 'buyer_agent', 'pre_dd_team', 'pm_team', 'ea_team');

commit;
