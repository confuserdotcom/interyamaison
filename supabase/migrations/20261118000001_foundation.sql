-- Roles -----------------------------------------------------------------
create type public.app_role as enum ('manager', 'staff');

-- Shared triggers -------------------------------------------------------
-- version, updated_at and updated_by are never trusted from the client
create function public.bump_version() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.version := old.version + 1;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;

-- History: every insert, update and delete, with who did it
create table public.activity (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,
  table_name text not null,
  row_id text not null,
  action text not null check (action in ('insert', 'update', 'delete')),
  before jsonb,
  after jsonb
);
create index activity_row on public.activity (table_name, row_id, at desc);

create function public.log_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.activity (actor, table_name, row_id, action, before, after)
  values (
    auth.uid(), tg_table_name,
    case when tg_op = 'DELETE' then old.id::text else new.id::text end,
    lower(tg_op),
    case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end
  );
  return null;
end $$;

-- People ----------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 80),
  role public.app_role not null default 'staff',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

-- the caller's role, or null for visitors and deactivated people
create function public.auth_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid() and active
$$;
revoke execute on function public.auth_role() from public;
grant execute on function public.auth_role() to anon, authenticated;

-- a manager who has finished the two-step login in this session (aal2).
-- Manager rights hang on this, so a stolen password alone opens nothing,
-- even when the database API is called directly.
create function public.is_manager() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.auth_role() = 'manager' and (auth.jwt() ->> 'aal') = 'aal2', false)
$$;
revoke execute on function public.is_manager() from public;
grant execute on function public.is_manager() to anon, authenticated;

-- never leave the atelier without an active manager
create function public.keep_one_manager() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('keep_one_manager'));
  if old.role = 'manager' and old.active
     and (tg_op = 'DELETE' or new.role <> 'manager' or not new.active)
     and not exists (select 1 from public.profiles where role = 'manager' and active and id <> old.id) then
    raise exception 'at least one active manager is required' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger profiles_version before update on public.profiles for each row execute function public.bump_version();
create trigger profiles_keep_manager before update or delete on public.profiles for each row execute function public.keep_one_manager();
create trigger profiles_activity after insert or update or delete on public.profiles for each row execute function public.log_activity();

-- Business facts (one row) ------------------------------------------------
create table public.business_facts (
  id smallint primary key default 1 check (id = 1),
  name text not null,
  email text not null,
  whatsapp text check (whatsapp ~ '^[1-9][0-9]{7,14}$'),
  phones text[] not null default '{}',
  city text not null,
  street text,
  plus_code text,
  lat double precision,
  lng double precision,
  week jsonb not null,
  maps_url text check (maps_url ~ '^https://'),
  facebook text check (facebook ~ '^https://'),
  instagram text check (instagram ~ '^https://'),
  tiktok text check (tiktok ~ '^https://'),
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

insert into public.business_facts (name, email, whatsapp, phones, city, street, plus_code, lat, lng, week, maps_url, facebook, instagram, tiktok)
values (
  'Interya', 'contact.interya@gmail.com', '212713520615',
  array['+212713520615', '+212620855555'], 'Oujda', 'Bd Mbarek Bekkay', '8C6WM3J8+3CM', 34.6802, -1.9339,
  '{"sat":[["10:30","13:00"],["16:00","20:00"]],"sun":[["10:30","13:00"],["16:00","20:00"]],"mon":[["10:30","13:00"],["16:00","20:00"]],"tue":[["10:30","13:00"],["16:00","20:00"]],"wed":[["10:30","13:00"],["16:00","20:00"]],"thu":[["10:30","13:00"],["16:00","20:00"]],"fri":[]}',
  'https://www.google.com/maps/search/?api=1&query=8C6WM3J8%2B3CM',
  'https://www.facebook.com/profile.php?id=100079946632211',
  'https://www.instagram.com/interya.ma/',
  'https://www.tiktok.com/@interya.ma'
);

create trigger business_facts_version before update on public.business_facts for each row execute function public.bump_version();
create trigger business_facts_activity after update on public.business_facts for each row execute function public.log_activity();

-- Row-level security: deny by default --------------------------------------
alter table public.profiles enable row level security;
alter table public.business_facts enable row level security;
alter table public.activity enable row level security;

create policy "team reads profiles" on public.profiles
  for select to authenticated using (public.auth_role() is not null);
create policy "manager edits profiles" on public.profiles
  for update to authenticated using (public.is_manager()) with check (public.is_manager());

create policy "everyone reads facts" on public.business_facts
  for select to anon, authenticated using (true);
create policy "manager edits facts" on public.business_facts
  for update to authenticated using (public.is_manager()) with check (public.is_manager());

create policy "manager reads history" on public.activity
  for select to authenticated using (public.is_manager());

-- Table rights: the API roles get exactly what the policies need, nothing more.
-- RLS filters rows; these grants fix which columns can ever be written, so
-- version, updated_at, updated_by and id stay the triggers' business.
revoke all on public.profiles, public.business_facts, public.activity from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, role, active) on public.profiles to authenticated;
grant select on public.business_facts to anon, authenticated;
grant update (name, email, whatsapp, phones, city, street, plus_code, lat, lng, week, maps_url, facebook, instagram, tiktok)
  on public.business_facts to authenticated;
-- history: read by the manager (policy above), written only by the trigger
grant select on public.activity to authenticated;
