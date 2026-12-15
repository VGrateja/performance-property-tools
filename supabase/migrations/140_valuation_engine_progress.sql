-- =============================================================================
-- 140_valuation_engine_progress.sql — AI Valuation page redesign support
-- (the tool was renamed from "Valuation Engine" to "AI Valuation"; table,
-- function and tool-key names keep "valuation_engine" so nothing breaks).
--
-- Three changes, both written only by the runner (service-role key), both
-- counts/timestamps only — never an address or dollar figure (same rule as 139):
--
--   valuation_jobs.progress   jsonb counts the runner refreshes as a job runs,
--                             e.g. {"phase":3,"total":1778,"done":1614,
--                             "written_off":93,"retrying":9,"chunks":3,
--                             "done_at_start":1609}. The page draws the
--                             progress bar and summary figures from it. Rows
--                             already reach the page through the realtime
--                             publication 139 set up, so no publication change.
--
--   valuation_runners         one row per runner machine with its last check-in,
--                             so the page can show "Runner online · last seen
--                             40 s ago" (a job stuck in Claimed/Running is
--                             otherwise indistinguishable from a sleeping laptop).
--
-- Plus: valuation_job_cancel() is re-created with the same logic so its error
-- messages say "AI Valuation" (the page shows them when a cancel fails).
--
-- Access: read for any signed-in user (same as 139's tables); NO write policies,
-- so only the service role (the runner) can write. Idempotent: safe to re-run.
-- =============================================================================

alter table public.valuation_jobs add column if not exists progress jsonb;

create table if not exists public.valuation_runners (
  runner_id       text primary key,           -- the runner's hostname
  last_seen_at    timestamptz not null default now(),
  current_job_id  uuid references public.valuation_jobs (id) on delete set null,
  version         text                        -- runner script version, for support
);

alter table public.valuation_runners enable row level security;

drop policy if exists "valuation runners read" on public.valuation_runners;
create policy "valuation runners read" on public.valuation_runners for select to authenticated using (true);

revoke all on public.valuation_runners from anon;
grant select on public.valuation_runners to authenticated;
grant all on public.valuation_runners to service_role;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'valuation_runners'
  ) then
    alter publication supabase_realtime add table public.valuation_runners;
  end if;
end $$;

-- ── Cancel RPC: same as 139, renamed messages ───────────────────────────────
create or replace function public.valuation_job_cancel(p_job uuid)
returns void
language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  if not public.valuation_engine_can_write() then raise exception 'AI Valuation: editors only'; end if;
  update public.valuation_jobs
     set status = 'cancelled'
   where id = p_job
     and status in ('pending', 'claimed', 'running');
  if not found then raise exception 'AI Valuation: job not found or already finished'; end if;
end;
$$;

revoke execute on function public.valuation_job_cancel(uuid) from public, anon;
grant  execute on function public.valuation_job_cancel(uuid) to authenticated;
