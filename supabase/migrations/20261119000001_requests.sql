-- Phase 2: requests from the site, the clients they come from, and the
-- timeline of every reply. Public forms never touch these tables directly:
-- they go through submit_request(), called by our server with the service key.

-- The team: staff, or a manager who finished the two-step login. A manager's
-- password alone (aal1) opens nothing here either.
create function public.is_team() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.auth_role() = 'staff', false) or public.is_manager()
$$;
revoke execute on function public.is_team() from public;
grant execute on function public.is_team() to anon, authenticated;

create type public.request_source as enum ('configurator', 'contact', 'pro');
create type public.request_status as enum ('new', 'waiting', 'quoted', 'lost', 'spam');
create type public.client_kind as enum ('private', 'pro');
create type public.event_kind as enum ('whatsapp', 'call', 'email', 'note', 'status', 'assign', 'auto_reply');
create type public.call_outcome as enum ('no_answer', 'call_back', 'quote_given', 'other');

-- Clients --------------------------------------------------------------------
-- one card per person, matched by phone number (always E.164), else by e-mail
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  phone text unique check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  email text check (char_length(email) <= 160 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  city text check (char_length(city) <= 80),
  kind public.client_kind not null default 'private',
  lang text not null default 'fr' check (lang in ('fr', 'en', 'ar')),
  notes text check (char_length(notes) <= 4000),
  blocked boolean not null default false,
  created_at timestamptz not null default now(),
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  check (phone is not null or email is not null)
);
create index clients_email on public.clients (lower(email));
create index clients_created on public.clients (created_at desc);

create trigger clients_version before update on public.clients for each row execute function public.bump_version();
create trigger clients_activity after insert or update or delete on public.clients for each row execute function public.log_activity();

-- Requests -------------------------------------------------------------------
-- D-2026-0001: one counter row per year, taken inside the insert's transaction
create table public.request_counters (year integer primary key, last integer not null);

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  client_id uuid not null references public.clients (id) on delete restrict,
  source public.request_source not null,
  status public.request_status not null default 'new',
  topic text check (char_length(topic) <= 120),
  message text check (char_length(message) <= 4000),
  -- a configurator design, frozen as sent: {v, query, spec}
  design jsonb check (design is null or (jsonb_typeof(design) = 'object' and design ? 'v' and pg_column_size(design) < 8000)),
  city text check (char_length(city) <= 80),
  reply_by text check (reply_by in ('phone', 'email', 'whatsapp')),
  lang text not null default 'fr' check (lang in ('fr', 'en', 'ar')),
  assigned_to uuid references public.profiles (id) on delete set null,
  first_reply_at timestamptz,
  duplicate_of uuid references public.requests (id) on delete set null,
  created_at timestamptz not null default now(),
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index requests_inbox on public.requests (status, created_at desc);
create index requests_client on public.requests (client_id, created_at desc);
create index requests_unanswered on public.requests (created_at) where first_reply_at is null and status = 'new';

create function public.number_request() returns trigger
language plpgsql security definer set search_path = '' as $$
declare y integer := extract(year from now() at time zone 'Africa/Casablanca'); n integer;
begin
  insert into public.request_counters as c (year, last) values (y, 1)
  on conflict (year) do update set last = c.last + 1
  returning last into n;
  new.number := 'D-' || y || '-' || lpad(n::text, 4, '0');
  return new;
end $$;

create trigger requests_number before insert on public.requests for each row execute function public.number_request();
create trigger requests_version before update on public.requests for each row execute function public.bump_version();
create trigger requests_activity after insert or update or delete on public.requests for each row execute function public.log_activity();

-- Timeline ---------------------------------------------------------------------
create table public.request_events (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.requests (id) on delete cascade,
  at timestamptz not null default now(),
  -- who did it; never sent by the client (no column grant), so it can't be forged
  actor uuid default auth.uid() references public.profiles (id) on delete set null,
  kind public.event_kind not null,
  outcome public.call_outcome,
  body text check (char_length(body) <= 4000),
  remind_at timestamptz,
  meta jsonb,
  check (outcome is null or kind = 'call'),
  check (kind <> 'call' or outcome is not null),
  check (remind_at is null or outcome = 'call_back')
);
create index request_events_request on public.request_events (request_id, at);
create index request_events_reminders on public.request_events (remind_at) where remind_at is not null;

create trigger request_events_activity after insert or update or delete on public.request_events for each row execute function public.log_activity();

-- the first WhatsApp, call or e-mail answers the request: it leaves "new"
create function public.mark_replied() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind in ('whatsapp', 'call', 'email') then
    update public.requests
       set first_reply_at = coalesce(first_reply_at, new.at),
           status = case when status = 'new' then 'waiting'::public.request_status else status end
     where id = new.request_id
       and (first_reply_at is null or status = 'new');
  end if;
  return null;
end $$;
create trigger request_events_replied after insert on public.request_events for each row execute function public.mark_replied();

-- status and assignment changes write themselves into the timeline
create function public.log_request_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    insert into public.request_events (request_id, kind, meta)
    values (new.id, 'status', jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  if new.assigned_to is distinct from old.assigned_to then
    insert into public.request_events (request_id, kind, meta)
    values (new.id, 'assign', jsonb_build_object('from', old.assigned_to, 'to', new.assigned_to));
  end if;
  return null;
end $$;
create trigger requests_changes after update on public.requests for each row execute function public.log_request_change();

-- Rate limits (public forms) ------------------------------------------------------
create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits integer not null,
  primary key (key, window_start)
);

-- true while key stays within max hits in the current window
create function public.take_rate_limit(p_key text, p_max integer, p_window interval) returns boolean
language plpgsql security definer set search_path = '' as $$
declare w timestamptz := date_bin(p_window, now(), timestamptz '2000-01-01'); n integer;
begin
  delete from public.rate_limits where window_start < now() - interval '1 day';
  insert into public.rate_limits as r (key, window_start, hits) values (p_key, w, 1)
  on conflict (key, window_start) do update set hits = r.hits + 1
  returning hits into n;
  return n <= p_max;
end $$;

-- The one way in from the site ------------------------------------------------------
-- Matches or creates the client, flags a duplicate (same client within 7 days),
-- numbers and stores the request: all in one transaction.
create function public.submit_request(p jsonb)
returns table (id uuid, number text, spam boolean, duplicate_of text)
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := nullif(p ->> 'phone', '');
  v_email text := lower(nullif(p ->> 'email', ''));
  v_client uuid; v_blocked boolean; v_dup uuid; r public.requests;
begin
  if nullif(p ->> 'ip_hash', '') is not null
     and not public.take_rate_limit('request:' || (p ->> 'ip_hash'), 5, interval '1 hour') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  if v_phone is not null then
    insert into public.clients (name, phone, email, city, lang)
    values (p ->> 'name', v_phone, v_email, nullif(p ->> 'city', ''), coalesce(p ->> 'lang', 'fr'))
    on conflict (phone) do nothing
    returning clients.id, clients.blocked into v_client, v_blocked;
    if v_client is null then
      select c.id, c.blocked into v_client, v_blocked from public.clients c where c.phone = v_phone for update;
      -- fill what the card is missing; never overwrite what the team wrote
      update public.clients c set email = v_email where c.id = v_client and c.email is null and v_email is not null;
    end if;
  else
    select c.id, c.blocked into v_client, v_blocked from public.clients c
     where lower(c.email) = v_email and c.phone is null order by c.created_at desc limit 1 for update;
    if v_client is null then
      insert into public.clients (name, email, city, lang)
      values (p ->> 'name', v_email, nullif(p ->> 'city', ''), coalesce(p ->> 'lang', 'fr'))
      returning clients.id, clients.blocked into v_client, v_blocked;
    end if;
  end if;

  select q.id into v_dup from public.requests q
   where q.client_id = v_client and q.created_at > now() - interval '7 days' and q.status <> 'spam'
   order by q.created_at desc limit 1;

  insert into public.requests (client_id, source, status, topic, message, design, city, reply_by, lang, duplicate_of)
  values (
    v_client, (p ->> 'source')::public.request_source,
    case when v_blocked then 'spam'::public.request_status else 'new'::public.request_status end,
    nullif(p ->> 'topic', ''), nullif(p ->> 'message', ''), nullif(p -> 'design', 'null'::jsonb), nullif(p ->> 'city', ''),
    nullif(p ->> 'reply_by', ''), coalesce(p ->> 'lang', 'fr'), v_dup
  )
  returning * into r;

  return query select r.id, r.number, v_blocked,
    (select q.number from public.requests q where q.id = v_dup);
end $$;
revoke execute on function public.submit_request(jsonb) from public, anon, authenticated;
grant execute on function public.submit_request(jsonb) to service_role;
revoke execute on function public.take_rate_limit(text, integer, interval) from public, anon, authenticated;
grant execute on function public.take_rate_limit(text, integer, interval) to service_role;

-- The inbox list: requests with their client, filtered by RLS of the caller --------
create view public.request_list with (security_invoker = true) as
select q.id, q.number, q.status, q.source, q.topic, q.city, q.created_at, q.first_reply_at,
       q.assigned_to, q.duplicate_of is not null as duplicate,
       c.id as client_id, c.name as client_name, c.phone as client_phone, c.email as client_email
  from public.requests q join public.clients c on c.id = q.client_id;

-- Row-level security: deny by default ------------------------------------------------
alter table public.clients enable row level security;
alter table public.requests enable row level security;
alter table public.request_events enable row level security;
alter table public.request_counters enable row level security;
alter table public.rate_limits enable row level security;

create policy "team reads clients" on public.clients for select to authenticated using (public.is_team());
create policy "team edits clients" on public.clients for update to authenticated using (public.is_team()) with check (public.is_team());
create policy "team reads requests" on public.requests for select to authenticated using (public.is_team());
create policy "team updates requests" on public.requests for update to authenticated using (public.is_team()) with check (public.is_team());
create policy "team reads timeline" on public.request_events for select to authenticated using (public.is_team());
create policy "team writes replies and notes" on public.request_events for insert to authenticated
  with check (public.is_team() and actor = auth.uid() and kind in ('whatsapp', 'call', 'email', 'note'));

revoke all on public.clients, public.requests, public.request_events, public.request_counters, public.rate_limits, public.request_list
  from anon, authenticated;
grant select on public.clients, public.requests, public.request_events, public.request_list to authenticated;
grant update (name, email, city, kind, lang, notes, blocked) on public.clients to authenticated;
grant update (status, assigned_to) on public.requests to authenticated;
grant insert (request_id, kind, outcome, body, remind_at) on public.request_events to authenticated;
