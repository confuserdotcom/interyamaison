-- The database wakes the site's timed work, /api/cron, with a one-time ticket (CON-433, ADR 0038).
--
-- This file starts nothing and holds no address: a local, CI, demo or restored database calls
-- nobody. The schedule starts with one command, run by hand on live with the owner's yes:
--   select public.cron_start('https://<the live site>/api/cron');
-- and stops with:
--   select public.cron_stop();
-- Both, and what to check before and after: docs/runbooks/cron.md.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- The tickets -----------------------------------------------------------------------------------
-- Only a hash is kept: reading this table, or a backup of it, gives nothing that opens the route.
create table public.cron_tickets (
  hash bytea primary key check (octet_length(hash) = 32),
  made_at timestamptz not null default now(),
  -- null until the site took it; a ticket works once
  claimed_at timestamptz,
  -- pg_net's number for the call: its answer is in net._http_response for six hours
  request_id bigint
);
comment on table public.cron_tickets is 'One-time tickets the database wakes /api/cron with (CON-433). Hashes only, kept a week.';
create index cron_tickets_made on public.cron_tickets (made_at);
alter table public.cron_tickets enable row level security;
-- no policy, no grant: only the functions below touch it
revoke all on public.cron_tickets from public, anon, authenticated, service_role;

-- The runs --------------------------------------------------------------------------------------
-- One row per run of /api/cron, whoever woke it: Réglages, Automatisations shows the last one.
create table public.cron_runs (
  id bigint generated always as identity primary key,
  woken_by text not null check (woken_by in ('ticket', 'secret')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  -- null while it runs, or when the server stopped half-way
  ok boolean
);
comment on table public.cron_runs is 'Runs of /api/cron, woken by a ticket (Supabase) or the secret (GitHub, Vercel). Kept 30 days (CON-433).';
create index cron_runs_started on public.cron_runs (started_at desc);
alter table public.cron_runs enable row level security;
create policy "manager reads cron runs" on public.cron_runs
  for select to authenticated using ((select public.is_manager()));
revoke all on public.cron_runs from public, anon, authenticated, service_role;
grant select on public.cron_runs to authenticated, service_role;

-- For the scheduler alone -------------------------------------------------------------------------
-- Makes a ticket, keeps its hash and calls the site. The call leaves when this commits, so the
-- hash is always there before the site asks for it. The route may run 300 s: the wait is a little
-- longer, so that its answer is recorded. No retry: the next run is the retry.
create function public.cron_wake(p_url text) returns bigint
language plpgsql volatile security invoker set search_path = '' as $$
declare
  v_ticket text := encode(extensions.gen_random_bytes(32), 'hex');
  v_request bigint;
begin
  -- https only; plain http is for a server on the developer's own machine
  if p_url is null or (p_url !~ '^https://[a-z0-9.-]+(:[0-9]+)?/api/cron$'
     and p_url !~ '^http://(host\.docker\.internal|localhost|127\.0\.0\.1)(:[0-9]+)?/api/cron$') then
    raise exception 'bad_url' using errcode = '22023', hint = 'https://<site>/api/cron';
  end if;
  -- nothing else ever empties these: old tickets, and pg_cron's own history
  delete from public.cron_tickets where made_at < now() - interval '7 days';
  delete from cron.job_run_details where start_time < now() - interval '7 days';

  v_request := net.http_get(url => p_url, headers => jsonb_build_object('Authorization', 'Ticket ' || v_ticket), timeout_milliseconds => 310000);
  insert into public.cron_tickets (hash, request_id) values (sha256(convert_to(v_ticket, 'UTF8')), v_request);
  return v_request;
end $$;

-- The address lives in the scheduled command and nowhere else, so stopping forgets it too.
-- Starting again replaces the schedule of the same name.
create function public.cron_start(p_url text) returns bigint
language plpgsql volatile security invoker set search_path = '' as $$
declare v_job bigint;
begin
  v_job := cron.schedule('wake-site', '*/15 * * * *', format('select public.cron_wake(%L)', p_url));
  -- the first call goes now: a wrong address fails here, and the schedule with it
  perform public.cron_wake(p_url);
  return v_job;
end $$;

-- true if a schedule was running
create function public.cron_stop() returns boolean
language plpgsql volatile security invoker set search_path = '' as $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'wake-site';
  return found;
end $$;

-- For the site, with the service role ---------------------------------------------------------------
-- True once, within two minutes. Two claims at once: the second waits for the row, then finds it taken.
create function public.cron_claim(p_ticket text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.cron_tickets set claimed_at = now()
   where hash = sha256(convert_to(p_ticket, 'UTF8')) and claimed_at is null
     and made_at > now() - interval '2 minutes';
  return found;
end $$;

create function public.cron_run_start(p_by text) returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare v_id bigint;
begin
  delete from public.cron_runs where started_at < now() - interval '30 days';
  insert into public.cron_runs (woken_by) values (p_by) returning id into v_id;
  return v_id;
end $$;

create function public.cron_run_end(p_id bigint, p_ok boolean) returns void
language sql volatile security definer set search_path = '' as $$
  update public.cron_runs set finished_at = now(), ok = p_ok where id = p_id and finished_at is null
$$;

-- Supabase grants every new function to the API's roles: taken back. The first three stay with
-- `postgres`, which runs the schedule; not even the service role can make a ticket.
revoke execute on function public.cron_wake(text), public.cron_start(text), public.cron_stop(),
  public.cron_claim(text), public.cron_run_start(text), public.cron_run_end(bigint, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.cron_claim(text), public.cron_run_start(text), public.cron_run_end(bigint, boolean) to service_role;
