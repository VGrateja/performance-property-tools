-- 138_performance_company_baseline.sql
--
-- Performance (tools/performance.html, 2026-12-09) is open to every staff
-- member: rolling positions (the Atchisons portfolio audit) and exited
-- positions (Adelaide / Brisbane). Adding its key to company_baseline puts the
-- dock tile in front of everyone, because the allowed set is
-- union(company_baseline, group tools). shared/tool-registry.js
-- DEFAULT_BASELINE carries the same key (the lockstep rule).
--
-- Visibility only. No RLS changes: the page reads no tables. Its IRR
-- Calculator and worksheet buttons still show only to people whose set holds
-- 'irr-calculator'; this migration does not widen that.
--
-- Apply with: supabase db query --linked -f supabase/migrations/138_performance_company_baseline.sql

update public.hub_groups
   set tools = tools || '["performance"]'::jsonb
 where key = 'company_baseline'
   and not (tools ? 'performance');
