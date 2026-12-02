-- Phase 10: the professional project form (#22) and the files a client sends with a request (#23).
-- A pro request carries a short brief (business, pieces, deadline, budget) and up to five files:
-- plans, photos, cutting files. Files go to a private bucket; only the server reads and writes it.

-- The brief, as the form sent it --------------------------------------------------------------
alter table public.requests add column brief jsonb
  check (brief is null or (jsonb_typeof(brief) = 'object' and pg_column_size(brief) < 4000));

-- The files ---------------------------------------------------------------------------------
create table public.request_files (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  -- where the object lives in the 'request-files' bucket; claimed once
  path text not null unique check (path ~ '^req/[0-9a-f-]{36}/[0-4]\.(jpg|png|webp|heic|pdf|svg|dxf)$'),
  name text not null check (char_length(name) between 1 and 200),
  kind text not null check (kind in ('image', 'pdf', 'svg', 'dxf')),
  mime text not null check (char_length(mime) <= 80),
  size integer not null check (size > 0),
  -- what the server read in the file: size in mm, units, what it holds, warnings. Read-only checks.
  checks jsonb check (checks is null or (jsonb_typeof(checks) = 'object' and pg_column_size(checks) < 8000)),
  created_at timestamptz not null default now()
);
create index request_files_request on public.request_files (request_id, created_at);

alter table public.request_files enable row level security;
create policy "team reads request files" on public.request_files for select to authenticated using (public.is_team());
revoke all on public.request_files from anon, authenticated;
grant select on public.request_files to authenticated;

-- Private bucket: the server hands out one signed upload per file, and signed links to the team.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('request-files', 'request-files', false, 20971520, array[
      'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf', 'image/svg+xml', 'application/dxf'])
    on conflict (id) do nothing;
  end if;
end $$;

-- submit_request: the brief, and a new client from the pro form is a professional ----------
create or replace function public.submit_request(p jsonb)
returns table (id uuid, number text, spam boolean, duplicate_of text)
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := nullif(p ->> 'phone', '');
  v_email text := lower(nullif(p ->> 'email', ''));
  v_kind public.client_kind := case when p ->> 'source' = 'pro' then 'pro' else 'private' end;
  v_client uuid; v_blocked boolean; v_dup uuid; r public.requests;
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

  insert into public.requests (client_id, source, status, topic, message, design, brief, city, reply_by, lang, duplicate_of)
  values (
    v_client, (p ->> 'source')::public.request_source,
    case when v_blocked then 'spam'::public.request_status else 'new'::public.request_status end,
    nullif(p ->> 'topic', ''), nullif(p ->> 'message', ''), nullif(p -> 'design', 'null'::jsonb),
    nullif(p -> 'brief', 'null'::jsonb), nullif(p ->> 'city', ''),
    nullif(p ->> 'reply_by', ''), coalesce(p ->> 'lang', 'fr'), v_dup
  )
  returning * into r;

  return query select r.id, r.number, v_blocked,
    (select q.number from public.requests q where q.id = v_dup);
end $$;
revoke execute on function public.submit_request(jsonb) from public, anon, authenticated;
grant execute on function public.submit_request(jsonb) to service_role;
