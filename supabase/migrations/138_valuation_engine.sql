-- =============================================================================
-- 138_valuation_engine.sql — Valuation Engine: a job queue so the hub can
-- monitor and trigger the property appraisal pipeline that runs on Ian's
-- machine (RP Data/PriceFinder comp scraping, price calc, HubSpot sync).
--
-- Proposal/design: docs/pp-os-migration/valuation-engine.md.
--
-- The mechanism.
--   valuation_jobs        one row per requested run. The hub tool INSERTs
--                         (status='pending'); the runner (a Python poller on
--                         Ian's machine, service-role key) claims one
--                         (status='claimed', claimed_by=<hostname>), runs it,
--                         and updates status/result/error as it goes.
--   valuation_job_events  one row per progress line the runner reports
--                         (e.g. "Chunk done: 20/1133") so the hub can show a
--                         live log without polling the runner directly.
--
-- Deliberately NO raw address or dollar figure in either table: a
-- 'single_record' job's params carries a HubSpot record_id only; the runner
-- (which already holds a HubSpot token for the pipeline) resolves the address
-- itself. The hub links out to HubSpot rather than displaying it inline. See
-- the proposal doc §4.2/§5 for why.
--
-- Access (the scorecard_can_write() pattern, mig 071/089):
--   read   any signed-in user (status/progress visibility; to authenticated
--          using (true));
--   write  valuation_engine_can_write() = is_writer() OR
--          has_tool_role('valuation-engine', 'editor') — Van grants specific
--          colleagues operator access from the Roles panel without making
--          them admins. Today only Van is 'dev'; without a grant this is
--          Van-only in practice — see the proposal doc §5.
--   anon   nothing.
-- =============================================================================

-- ── the scoped write predicate ──────────────────────────────────────────────
create or replace function public.valuation_engine_can_write() returns boolean
  language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(public.is_writer() or public.has_tool_role('valuation-engine', 'editor'), false);
$$;

revoke execute on function public.valuation_engine_can_write() from public, anon;
grant  execute on function public.valuation_engine_can_write() to authenticated;

-- ── the queue ────────────────────────────────────────────────────────────────
create table if not exists public.valuation_jobs (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  created_by    text not null,                 -- the requester's email
  job_type      text not null check (job_type in ('single_record', 'batch_phase', 'hubspot_resync')),
  params        jsonb not null default '{}',    -- {"record_id": "..."} or {"phase": 3} — never an address/figure
  status        text not null default 'pending'
                  check (status in ('pending', 'claimed', 'running', 'succeeded', 'failed', 'cancelled')),
  claimed_by    text,                           -- runner hostname/identifier
  claimed_at    timestamptz,
  started_at    timestamptz,
  finished_at   timestamptz,
  result        jsonb,                          -- summary only: counts, record_id, no raw address/figure
  error         text,
  updated_at    timestamptz not null default now()
);

create index if not exists valuation_jobs_status_idx    on public.valuation_jobs (status, created_at);
create index if not exists valuation_jobs_created_by_idx on public.valuation_jobs (created_by, created_at desc);

create or replace function public.valuation_jobs_touch() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_valuation_jobs_touch on public.valuation_jobs;
create trigger trg_valuation_jobs_touch
  before update on public.valuation_jobs
  for each row execute function public.valuation_jobs_touch();

-- ── the progress log ─────────────────────────────────────────────────────────
create table if not exists public.valuation_job_events (
  id         uuid primary key default gen_random_uuid(),
  job_id     uuid not null references public.valuation_jobs (id) on delete cascade,
  at         timestamptz not null default now(),
  message    text not null check (btrim(message) <> '')
);

create index if not exists valuation_job_events_job_at_idx
  on public.valuation_job_events (job_id, at);

-- ── RLS ──────────────────────────────────────────────────────────────────────
alter table public.valuation_jobs       enable row level security;
alter table public.valuation_job_events enable row level security;

drop policy if exists "valuation jobs read"   on public.valuation_jobs;
drop policy if exists "valuation jobs insert" on public.valuation_jobs;
drop policy if exists "valuation jobs update" on public.valuation_jobs;
drop policy if exists "valuation jobs delete" on public.valuation_jobs;
create policy "valuation jobs read"   on public.valuation_jobs for select to authenticated using (true);
create policy "valuation jobs insert" on public.valuation_jobs for insert to authenticated with check (public.valuation_engine_can_write());
create policy "valuation jobs update" on public.valuation_jobs for update to authenticated using (public.valuation_engine_can_write()) with check (public.valuation_engine_can_write());
create policy "valuation jobs delete" on public.valuation_jobs for delete to authenticated using (public.valuation_engine_can_write());

drop policy if exists "valuation job events read"   on public.valuation_job_events;
drop policy if exists "valuation job events insert" on public.valuation_job_events;
drop policy if exists "valuation job events delete" on public.valuation_job_events;
create policy "valuation job events read"   on public.valuation_job_events for select to authenticated using (true);
create policy "valuation job events insert" on public.valuation_job_events for insert to authenticated with check (public.valuation_engine_can_write());
create policy "valuation job events delete" on public.valuation_job_events for delete to authenticated using (public.valuation_engine_can_write());

-- ── grants (RLS does the gating) ─────────────────────────────────────────────
revoke all on public.valuation_jobs, public.valuation_job_events from anon;
grant select on public.valuation_jobs, public.valuation_job_events to authenticated;
grant insert, update, delete on public.valuation_jobs, public.valuation_job_events to authenticated;
grant all on public.valuation_jobs, public.valuation_job_events to service_role;

-- ── Cancel: a thin RPC so cancelling a job is one readable call ─────────────
-- SECURITY INVOKER on purpose: runs under the caller's own RLS, so a viewer's
-- call fails on the policy exactly like a direct write would.
create or replace function public.valuation_job_cancel(p_job uuid)
returns void
language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  if not public.valuation_engine_can_write() then raise exception 'valuation engine: editors only'; end if;
  update public.valuation_jobs
     set status = 'cancelled'
   where id = p_job
     and status in ('pending', 'claimed', 'running');
  if not found then raise exception 'valuation engine: job not found or already finished'; end if;
end;
$$;

revoke execute on function public.valuation_job_cancel(uuid) from public, anon;
grant  execute on function public.valuation_job_cancel(uuid) to authenticated;

-- The tool subscribes to postgres_changes on both tables so the queue/log
-- update live without a reload (same pattern as mig 131's irr_book). Adding a
-- table twice raises, so this is guarded.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'valuation_jobs'
  ) then
    alter publication supabase_realtime add table public.valuation_jobs;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'valuation_job_events'
  ) then
    alter publication supabase_realtime add table public.valuation_job_events;
  end if;
end $$;
