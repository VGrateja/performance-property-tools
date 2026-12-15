# AI Valuation (formerly "Valuation Engine") — hub tool + laptop runner

Renamed 2026-12-15 from "Valuation Engine" to **AI Valuation** everywhere people see it
(desktop card, search, app bar, page). Internal identifiers keep the old name so nothing
breaks: the tool key and file `valuation-engine` / `tools/valuation-engine.html` (group tool
lists, `tool_roles` grants, bookmarks), and the database objects `valuation_jobs`,
`valuation_job_events`, `valuation_engine_can_write()`.

Status (2026-12-15): **live.** PR #45 shipped the page and migration
`139_valuation_engine.sql` (applied by Van). The follow-up PR redesigns the page (brand
Teal, status summary, progress bar, plain-English activity, job history table) and adds
migration `140_valuation_engine_progress.sql` (a `progress` counts column, the
`valuation_runners` check-in table for the "Runner online" badge, and renamed cancel
messages); the page works before 140 is applied and gains the badge and exact counts after.
The laptop runner (`scripts/job_runner.py`) is in the separate, private
`valuation-automation` repo. Section 4.5 shows which jobs actually run today.

## 1. What this is

A hub tool (`tools/valuation-engine.html`, dev-tier gated) that gives staff the same
capability as the existing local "AI Valuation Control Center" (a Streamlit app in the
separate `valuation-automation` repo, Ian's machine) — monitor and **trigger** the property
appraisal pipeline (RP Data/PriceFinder comp scraping, price calc, HubSpot sync) — without
requiring Ian to be logged into his machine, and without losing any current capability.

## 2. Why this isn't a normal port (recap)

- The hub is static (GitHub Pages, no server, no Python). It cannot itself run Playwright or
  drive a browser.
- The valuation pipeline's real output (addresses, appraisal values) is real client data.
  This repo is public.
- Triggering a scrape from any signed-in user's browser would mean that browser reaching a
  process on a specific machine — needs a queue + runner, not a direct call.

## 3. Prior art already in this repo — read before deciding

`tools/sold-check.html` / `docs/SOLD_CHECK.md` already automates "read RP Data, write
Supabase, person verifies." It deliberately does **not** run as an unattended service:

- **Primary path:** a bookmarklet the staff member runs themselves, signed into RP Data as
  themselves, in their own browser. Nothing persists outside that browser until they upload
  results. Uses that person's own licensed seat.
- **Secondary (bulk/no RP-Data-login) path:** a manually-run session (today: a Claude session
  on Van's machine) that searches only **public** real-estate sites — realestate.com.au,
  domain.com.au, onthehouse.com.au — specifically so it never needs an RP Data login at all.
- The doc states the reason: RP Data is a **per-seat paid plan**; every automated check
  "counts as a property view on your RP Data plan." Unattended bulk automation against RP
  Data was a deliberate non-choice here.

**What this means for this proposal:** the architecture below (one shared login, unattended,
always-on) is a different and more exposed shape than Sold Check's. It may still be the right
call for valuation (different data source agreement, different volume), but it's a real
licensing/ToS question for Van to weigh — not something to assume away because the
`valuation-automation` project already does it today on Ian's own personal machine/seat.

## 4. Proposed architecture (what was asked for: live trigger, multi-user, main Supabase project, dev-tier only)

```
┌─────────────────────┐        ┌──────────────────────────┐        ┌───────────────────────────┐
│ tools/               │  write │ public.valuation_jobs     │  poll  │ Runner agent              │
│ valuation-engine.html│ ─────► │ (Supabase, main project) │ ◄───── │ (always-on machine,        │
│ dev-tier / tool_roles│ ◄───── │ + valuation_job_events    │ ─────► │ Windows Task, runs         │
│ Realtime subscribe   │ status │ (RLS: operator-only)      │ write  │ "whether user logged on    │
└─────────────────────┘        └──────────────────────────┘        │ or not")                  │
                                                                      │  - existing Python        │
                                                                      │    pipeline scripts       │
                                                                      │    (valuation-automation  │
                                                                      │    repo, unchanged)       │
                                                                      │  - persistent debug       │
                                                                      │    Chrome (CDP), RP Data  │
                                                                      │    + PriceFinder login    │
                                                                      └───────────────────────────┘
```

### 4.1 Hub tool — `tools/valuation-engine.html`

- Copy the OS chrome boot path from an existing tool (per ONBOARDING §7): `shared/os-chrome.js`
  + `shared/os-theme.css`, section = `analytics` or a new section — TBD with Van.
- Gate: dev tier **or** a per-tool grant, same pattern as Scorecards
  (`scorecard_can_write() = is_writer() OR has_tool_role('scorecards')`). This is the fix for
  "colleagues other than Van must be able to use it" — today **only Van is `dev` tier**, so
  without the tool-scoped grant, this feature would be Van-only in practice. Recommend:
  `valuation_engine_can_operate() = current_tier() = 'dev' OR has_tool_role('valuation-engine')`,
  and Van grants specific colleagues `valuation-engine:editor` from the existing Roles panel —
  no new UI needed, it's the same mechanism Scorecards already uses.
- UI: a queue/status view (jobs + their state, counts, last-run time) + a "New job" form
  (address or batch parameters) that inserts a row into `valuation_jobs`. Live updates via
  Supabase Realtime (same pattern as `cadence.html`).
- Viewer vs Editor: Viewer sees status only; Editor (operator) can submit/cancel jobs — mirrors
  the Sold Check Viewer/Editor split.

### 4.2 Supabase schema (illustrative only — NOT a migration file yet)

```sql
-- supabase/migrations/NNN_valuation_engine.sql (future — Van applies after sign-off)

create table public.valuation_jobs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  requested_by uuid references public.profiles(id),
  job_type text not null check (job_type in ('single_address', 'batch_phase', 'hubspot_resync')),
  params jsonb not null default '{}',       -- e.g. {"address": "..."} or {"phase": 3}
  status text not null default 'pending'
    check (status in ('pending','claimed','running','succeeded','failed','cancelled')),
  claimed_by text,                          -- runner hostname/identifier
  claimed_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  result jsonb,                             -- summary only: counts, computed price, no raw PII beyond what's already in HubSpot
  error text
);

create table public.valuation_job_events (
  id bigint generated always as identity primary key,
  job_id uuid not null references public.valuation_jobs(id) on delete cascade,
  at timestamptz not null default now(),
  message text not null                     -- one line of progress, e.g. "Chunk done: 20/1133"
);

-- RLS: operator-gated (dev tier or tool_roles grant), mirrors scorecards pattern
alter table public.valuation_jobs enable row level security;
alter table public.valuation_job_events enable row level security;
-- policies: select for any signed-in staff (status visibility); insert/update only
-- valuation_engine_can_operate(); never a client-side check, enforced in Postgres.
```

Open question for Van: does `result`/the job queue ever need to hold an **address** or a
**dollar figure**? If yes, that's real client data living in the hub's main Supabase project
for the first time — worth him hearing explicitly, even though this proposal answers "main
project" per Ian's direction. Recommend keeping `params`/`result` to record IDs + aggregate
counts where possible, and let the hub tool resolve a record ID to an address via a
**HubSpot link-out** rather than storing the address itself in Supabase.

### 4.3 Runner agent (always-on machine, not tied to any one person's login)

- A thin Python wrapper around the **existing, unchanged** `valuation-automation` scripts
  (`run_full_profiles.py`-style chunk runners, `phase3_scrape.py`, etc.): poll
  `valuation_jobs` for `status='pending'`, claim one (`status='claimed'`, `claimed_by=<hostname>`),
  run it, append progress to `valuation_job_events`, set `succeeded`/`failed` + `result`/`error`.
- Installed as a **Windows Scheduled Task** set to "Run whether user is logged on or not" (or
  a proper Windows Service) on one dedicated always-on machine — this is what decouples
  execution from Ian's personal Windows session. Any machine works as long as it: (a) stays
  powered on, (b) has the debug Chrome profile with RP Data/PriceFinder logged in, (c) runs
  the poller.
- Auth: service-role Supabase key, kept in that machine's local `.env` only — never committed,
  never in the hub's browser code (same rule as every other script in this repo).

### 4.4 The remaining manual step

RP Data sessions expire periodically. In unattended runs the pipeline now clicks RP Data's
login button and lets Chrome fill the credentials **it has already saved in that profile**;
the scripts never read, type or store a credential. A person is still needed when that
doesn't work: Chrome's saved login is missing or out of date, or RP Data asks for something
extra (a new password, a check). This step:

- Doesn't have to be Ian — anyone with RP Data/PriceFinder access and remote-desktop (or
  physical) access to the runner machine can clear it.
- Needs an owner decided now (you, a rotation, or "whoever notices a job is stuck") so it
  isn't a surprise during a real outage.
- The hub tool should surface this clearly: a job stuck in `claimed`/`running` past some
  threshold with no event updates should show "needs manual login check" rather than silently
  hang.

### 4.5 What the runner runs today (2026-12-14)

| Job queued in the hub | What the runner does | Status |
|---|---|---|
| Batch phase 3 | `phase3_scrape.py` in chunks of 5 until nothing is left to claim; RP Data **sales comps only** (no land or rental comps) | Supported |
| Batch phase 4 (optional "biggest N groups") | `valuation_lite.py --phase3-groups`: values every member of each scraped group from its representative's comps, no browser, then writes Current Appraisal Value (Manual), Appraisal Date (Manual) and, where Current Appraisal Value is set, Variance to HubSpot | Supported |
| Single record (property requests and look-ups) | See §5a | Supported |
| Batch phase 1, phase 2, HubSpot resync | Marked failed with "This kind of request isn't available yet". The form doesn't offer them | Not yet |

Phases 1 (profile scrape) and 2 (group rebuild) were one-off runs with no reusable script yet.

Cancelling: phase 3 stops between chunks (a few records at most); phase 4 stops at once and
writes nothing to HubSpot, because it writes only at the end.

Events posted to `valuation_job_events` carry **counts only** (groups done, records valued,
skipped). Never an address, a name or a dollar figure, because every signed-in user can
read them.

**Two Supabase projects.** The jobs tables live in the hub's Supabase project, while the
pipeline's own data lives in its separate project. The runner therefore needs two
hub-project settings in the laptop's `.env`: `HUB_SUPABASE_URL` and
`HUB_SUPABASE_SERVICE_ROLE_KEY`. Neither is ever committed. Van supplies the key after
applying migration 139; until then the runner exits at start-up with a message saying what
is missing.

Starting it: `python -u scripts/job_runner.py` (polls every 30 s), or `--once` to handle a
single job. It can be set up as a Windows Scheduled Task once it is live.

## 5. Decided (Ian, 2026-12-09)

- **Runner machine:** Ian's current laptop (the same machine already running the
  `valuation-automation` pipeline and the debug Chrome/RP Data/PriceFinder session). Not a
  separate dedicated box for v1.
- **Owner of the manual re-login step:** Ian (primary). No rotation for now.
- **Address/value storage:** `valuation_jobs`/`valuation_job_events` store a **HubSpot record
  ID** for single-address jobs, never a raw address or dollar figure. The runner (which
  already holds a HubSpot token for the existing pipeline) resolves the record ID to an
  address itself; the hub UI link-outs to HubSpot rather than displaying the address inline.

## 5a. Property requests (2026-12-15)

Staff can value specific properties from the page's **Value properties** tab (now the default;
the phase 3/4 portfolio runs moved to a **Whole portfolio** tab and are labelled step 1 / step 2).

- **Input:** HubSpot property links (or bare record IDs), one per line, up to 50. The page
  reads the record ID from `/record/0-420/<id>` and the HubSpot account number from the link,
  previews what it recognised (and why any line wasn't, e.g. a contact link), and removes
  duplicates. It queues `single_record` jobs with params
  `{"record_ids": [...], "portal_id": "..."}` — IDs only, in line with §5.
- **Runner:** `valuation_lite.py --record-ids ... --summary-file ...` values each record (a
  cached result from the last 30 days, else a live RP Data scrape) and writes HubSpot once
  at the end. Cancel stops it and writes nothing.
- **Results:** `progress`/`result` hold one entry per property: `{ref, record_id, status}`,
  where `status` is a code (`valued`, `too_few_sales`, `vacant_land`, `not_in_rp_data`,
  `not_in_hubspot`, …). The page turns codes into plain sentences and links each record
  to HubSpot. Still no address or dollar figure in the Hub.
- **Job details:** any row in Job history opens that job in the main panel; when nothing is
  running, the panel shows your last property request.

**Check before valuing (look-ups).** Every request now starts with a look-up: a
`single_record` job with `params.check_only = true`, answered by a separate runner thread
within seconds (even while a long run is going). It reads HubSpot only, never RP Data:

| Look-up params | Result (`result.kind`) |
|---|---|
| `{"addresses": [...]}` (typed, up to 50) | `matches`: per address, `exact` / `possible` (closest properties on that street) / `none` |
| `{"record_ids": [...]}` (pasted links) | `matches`: each record's HubSpot address |
| `{"client": "<name>"}` | `clients`: matching Client Accounts (name search) |
| `{"client_id": "<id>", "client_name": "..."}` | `list`: that client's properties (the "Client" association) |
| `{"need_check": true}` | `list`: the properties step 1 couldn't get comps for, each with a plain reason |

Each property in a result carries `record_id`, its HubSpot `address` and `last_valued`
(Appraisal Date (Manual)), never a dollar figure. The person ticks what to value; the real
request then carries **record IDs only**. Look-ups are hidden from the page's history.

**Privacy change for Van to agree (§6 item 0).** A look-up's `params`/`result` hold typed
addresses, HubSpot addresses and a client name while it is fresh. The runner blanks them an
hour after the look-up finishes (keeping IDs only). A "Try a different address" request
holds `params.search_addresses` (`{record_id: address}`) until that job ends; the runner then
removes it. Everything is still readable by every signed-in user while it exists, so Van
may prefer to restrict reads of `valuation_jobs` to `valuation_engine_can_write()`.
To go back to links only, set `ADDRESS_INPUT_ENABLED = false` in the page.

**Other request features (2026-12-15).**
- **Already valued recently:** properties valued in the last 30 days are flagged and not
  ticked by default (a re-run within a month reuses the cached comps and gives the same value).
- **Whole client:** search a Client Account by name and value its properties (up to 50 at once).
- **Fix the address:** "See which ones" on the Need an address check card lists the step 1
  failures; any property can be retried with a different search address, and failed rows in
  a request's results offer "Try a different address" or "Try again". A search address that
  works is saved on the laptop (`automation_state/address_overrides.json`) and used by later
  step 1 runs. HubSpot's address is never changed.
- **Small requests go first:** during step 1 the runner values waiting property requests
  between chunks (a few minutes), then carries on. During step 2 they wait (it writes
  HubSpot only at the end, about 45 minutes). Waiting requests are also claimed before
  waiting portfolio runs.
- **Monthly automatic update:** with `AUTO_UPDATE=monthly` in the laptop's `.env`, the runner
  queues step 1 from scratch (`params.fresh`, `created_by` "Automatic monthly update") on the
  first Saturday of each month from 8 pm, and step 2 when that finishes. The page mirrors this
  with `AUTO_UPDATE = true` (it shows the next date). Off on the laptop until agreed.
- **How-to:** a short "How it works" box on the form, open on a first visit.

## 6. Still open for Van (surface via the PR, not a pre-build gate)

0. **Addresses and client names in look-ups** — OK for them to sit in `valuation_jobs` for up
   to an hour (then blanked by the runner)? Restrict reads of the job queue? (§5a)

1. **RP Data licensing/ToS** — is unattended, shared-login automation against RP Data
   acceptable, given Sold Check deliberately avoided this shape? (§3)
2. **Section placement** in the hub (`analytics`? a new section?) and tool key name — proposing
   `valuation-engine` / section `analytics` unless Van prefers otherwise.
3. **Rollout size** — shipping schema + status view + triggering together in one PR (small
   enough as one tool, per the "sold-check" precedent which also shipped tables + tool +
   scripts together).

## 7. Changelog

- 2026-12-09 — Initial proposal drafted (Ian + Claude).
- 2026-12-09 — Runner machine, owner, and address-storage decisions made by Ian. Proceeding to
  build on branch `ian/valuation-engine`.
- 2026-12-14 — Merged main; migration renumbered 138 → 139 (main now has its own 138). The
  phase 3/4 job wording was updated, an optional "biggest N groups" limit was added for phase 4,
  and unsupported job types are now disabled in the form. The runner (`scripts/job_runner.py`,
  pipeline repo) supports phases 3 and 4. The login section was updated for Chrome's saved-login
  auto-fill. Added §4.5.
- 2026-12-15 — Property requests: a Value properties tab (HubSpot links → `single_record`
  jobs), per-property results with HubSpot links, job details from the history table, a
  runner-offline warning, and plainer wording for the portfolio steps. Typed-address input
  built but switched off pending Van (§5a).
- 2026-12-15 — Plain wording for non-technical staff (no "phase", "scrape" or "groups"; counts
  in properties). Typed addresses switched on via look-ups that the runner answers and then
  blanks; client search; already-valued-recently flag; address-check list and "Try a different
  address"; small requests go first during step 1; optional monthly automatic update; a how-to
  box (§5a).
