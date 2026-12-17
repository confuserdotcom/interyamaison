-- Saved designs keep every version (CON-215), and a request for a price points at the exact version
-- it was sent with (CON-21). ADR 0026.

-- 1. every version of a saved design ---------------------------------------------------------
-- `designs.document` stays the latest, the one the private link opens. This table is written by a
-- trigger only, so no way of saving a design can forget it.
create table public.design_versions (
  design_id uuid not null references public.designs (id) on delete cascade,
  version integer not null check (version >= 1),
  -- the same shape and 64 KB limit as designs
  document jsonb not null check (public.design_ok(document)),
  created_at timestamptz not null default now(),
  primary key (design_id, version)
);

-- the designs saved before today: what they hold now is their first known version
insert into public.design_versions (design_id, version, document, created_at)
select id, 1, document, updated_at from public.designs;

create function public.keep_design_version() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- saved again without a change: nothing new to keep
  if tg_op = 'UPDATE' and new.document = old.document then return null; end if;
  -- the row being saved is locked, so two saves of one design take their numbers in turn
  insert into public.design_versions (design_id, version, document)
  select new.id, coalesce(max(v.version), 0) + 1, new.document from public.design_versions v where v.design_id = new.id;
  return null;
end $$;
create trigger designs_keep_version after insert or update of document on public.designs
  for each row execute function public.keep_design_version();

-- a kept version never changes, whoever asks. It goes only with its design (a client's erasure).
create function public.refuse_design_version_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'design versions are never changed' using errcode = '42501';
end $$;
create trigger design_versions_fixed before update on public.design_versions
  for each row execute function public.refuse_design_version_change();

revoke execute on function public.keep_design_version() from public, anon, authenticated;
revoke execute on function public.refuse_design_version_change() from public, anon, authenticated;

-- Read by whoever reads designs. Not through the private link: it is made to be shared, and the
-- people it is sent to must not see what the client tried before.
alter table public.design_versions enable row level security;
create policy "team reads design versions" on public.design_versions for select to authenticated
  using ((select public.is_team()) or (select public.can('sales.read')));
revoke all on public.design_versions from anon, authenticated;
grant select on public.design_versions to authenticated;

-- 2. a request points at the version it was sent with --------------------------------------------
alter table public.requests
  add column design_id uuid,
  add column design_version integer,
  add constraint requests_design_fkey foreign key (design_id, design_version)
    references public.design_versions (design_id, version) on delete set null,
  add constraint requests_design_whole check ((design_id is null) = (design_version is null));
create index requests_design on public.requests (design_id, design_version) where design_id is not null;

-- 3. a quote's line keeps the whole wall, like an order's (ADR 0025): four pieces with the longest
-- outlines pass 8 kB. Loosened, so every line already there still fits.
alter table public.quote_lines drop constraint quote_lines_design_check;
alter table public.quote_lines add constraint quote_lines_design_check
  check (design is null or (jsonb_typeof(design) = 'object' and pg_column_size(design) < 65536));

-- 4. submit_request: the one of 20261209000001, which also keeps the design ------------------------
create or replace function public.submit_request(p jsonb)
returns table (id uuid, number text, spam boolean, duplicate_of text)
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := nullif(p ->> 'phone', '');
  v_email text := lower(nullif(p ->> 'email', ''));
  v_kind public.client_kind := case when p ->> 'source' = 'pro' then 'pro' else 'private' end;
  v_client uuid; v_blocked boolean; v_dup uuid; r public.requests;
  v_design uuid; v_version integer;
begin
  if nullif(p ->> 'ip_hash', '') is not null
     and not public.take_rate_limit('request:' || (p ->> 'ip_hash'), 5, interval '1 hour') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  if v_phone is not null then
    insert into public.clients (name, phone, email, city, lang, kind)
    values (p ->> 'name', v_phone, v_email, nullif(p ->> 'city', ''), coalesce(p ->> 'lang', 'fr'), v_kind)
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
      insert into public.clients (name, email, city, lang, kind)
      values (p ->> 'name', v_email, nullif(p ->> 'city', ''), coalesce(p ->> 'lang', 'fr'), v_kind)
      returning clients.id, clients.blocked into v_client, v_blocked;
    end if;
  end if;

  select q.id into v_dup from public.requests q
   where q.client_id = v_client and q.created_at > now() - interval '7 days' and q.status <> 'spam'
   order by q.created_at desc limit 1;

  -- the studio's design: the saved one when the visitor's link still shows exactly this, else a new
  -- one. The request points at the version, so a later "Save again" never changes what was asked.
  if public.design_ok(p -> 'design_doc') then
    select d.id into v_design from public.designs d
     where d.token = p ->> 'design_token' and d.document = p -> 'design_doc' for update;
    if v_design is null then
      insert into public.designs (token, document) values (public.new_token(), p -> 'design_doc') returning designs.id into v_design;
    end if;
    select max(v.version) into v_version from public.design_versions v where v.design_id = v_design;
  end if;

  insert into public.requests (client_id, source, status, topic, message, design, brief, city, reply_by, lang, duplicate_of, design_id, design_version)
  values (
    v_client, (p ->> 'source')::public.request_source,
    case when v_blocked then 'spam'::public.request_status else 'new'::public.request_status end,
    nullif(p ->> 'topic', ''), nullif(p ->> 'message', ''), nullif(p -> 'design', 'null'::jsonb),
    nullif(p -> 'brief', 'null'::jsonb), nullif(p ->> 'city', ''),
    nullif(p ->> 'reply_by', ''), coalesce(p ->> 'lang', 'fr'), v_dup, v_design, v_version
  )
  returning * into r;

  return query select r.id, r.number, v_blocked,
    (select q.number from public.requests q where q.id = v_dup);
end $$;
revoke execute on function public.submit_request(jsonb) from public, anon, authenticated;
grant execute on function public.submit_request(jsonb) to service_role;
