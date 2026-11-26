-- Phase 5c: measure visits and showroom appointments.
-- A measure visit belongs to a request: someone goes to the client's wall, takes the
-- real sizes and photos, and the quote starts from them. A showroom appointment is a
-- client coming to see the mirrors, from a request or straight from their card.
-- Every booking, move and outcome writes itself into the request's timeline.
-- The calendar reads these together with the deliveries.

create type public.appointment_kind as enum ('measure', 'showroom');
create type public.appointment_status as enum ('planned', 'done', 'missed', 'cancelled');

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  kind public.appointment_kind not null,
  status public.appointment_status not null default 'planned',
  client_id uuid not null references public.clients (id) on delete restrict,
  request_id uuid references public.requests (id) on delete restrict,
  starts_at timestamptz not null,
  minutes smallint not null default 60 check (minutes between 15 and 480),
  address text check (char_length(address) <= 300),
  city text check (char_length(city) <= 80),
  staff_id uuid references public.profiles (id) on delete set null,
  note text check (char_length(note) <= 500),
  -- what was seen, once it happened (or why it didn't)
  report text check (char_length(report) <= 2000),
  -- the sizes taken on the wall: [{label, w_mm, h_mm, note}]
  measures jsonb check (measures is null or (jsonb_typeof(measures) = 'array' and jsonb_array_length(measures) <= 20 and pg_column_size(measures) < 8000)),
  done_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  -- a measure visit goes somewhere, for a request
  check (kind <> 'measure' or (address is not null and request_id is not null)),
  check ((status = 'done') = (done_at is not null)),
  check ((status = 'cancelled') = (cancelled_at is not null)),
  check (measures is null or (kind = 'measure' and status = 'done')),
  check (report is null or status in ('done', 'missed'))
);
create index appointments_when on public.appointments (starts_at) where status <> 'cancelled';
create index appointments_request on public.appointments (request_id, starts_at);
create index appointments_client on public.appointments (client_id, starts_at);
create trigger appointments_version before update on public.appointments for each row execute function public.bump_version();
create trigger appointments_activity after insert or update or delete on public.appointments for each row execute function public.log_activity();

-- photos of the wall taken during a measure visit
create table public.appointment_photos (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments (id) on delete restrict,
  path text not null unique check (path ~ '^visits/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null
);
create index appointment_photos_appointment on public.appointment_photos (appointment_id);
create trigger appointment_photos_activity after insert or update or delete on public.appointment_photos for each row execute function public.log_activity();

-- the request's timeline hears about its visits
create function public.log_visit(a public.appointments, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if a.request_id is not null then
    insert into public.request_events (request_id, kind, meta)
    values (a.request_id, 'visit', jsonb_build_object('action', p_action, 'kind', a.kind, 'starts_at', a.starts_at, 'id', a.id));
  end if;
end $$;

-- sizes typed on the phone, checked and kept to what we use
create function public.clean_measures(p jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare m jsonb; out jsonb := '[]'; w integer; h integer; l text; n text;
begin
  if p is null or jsonb_typeof(p) = 'null' then return null; end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 20 then raise exception 'bad_measures' using errcode = 'P0001'; end if;
  for m in select * from jsonb_array_elements(p) loop
    if jsonb_typeof(m) <> 'object' then raise exception 'bad_measures' using errcode = 'P0001'; end if;
    l := nullif(btrim(coalesce(m ->> 'label', '')), '');
    n := nullif(btrim(coalesce(m ->> 'note', '')), '');
    begin
      w := (m ->> 'w_mm')::integer; h := (m ->> 'h_mm')::integer;
    exception when others then raise exception 'bad_measures' using errcode = 'P0001';
    end;
    if l is null or char_length(l) > 80 or char_length(coalesce(n, '')) > 200
       or w is null or h is null or w not between 50 and 6000 or h not between 50 and 6000 then
      raise exception 'bad_measures' using errcode = 'P0001';
    end if;
    out := out || jsonb_build_object('label', l, 'w_mm', w, 'h_mm', h, 'note', n);
  end loop;
  return case when jsonb_array_length(out) = 0 then null else out end;
end $$;

-- Book a visit or an appointment, or change one still to come.
-- p: {kind, request_id, client_id, starts_at, minutes, address, city, staff_id, note}.
-- The kind, the request and the client are fixed once it's booked.
create function public.save_appointment(p_id uuid, p_version integer, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  a public.appointments; r public.requests; v_kind public.appointment_kind; v_client uuid; v_request uuid;
  v_at timestamptz; v_min integer; v_staff uuid; v_addr text; v_city text; clash timestamptz; old_at timestamptz; v_id uuid;
begin
  perform public.check_team();
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'bad_appointment' using errcode = 'P0001'; end if;
  if p_id is not null then
    select * into a from public.appointments where id = p_id for update;
    if a.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
    if a.version <> p_version then raise exception 'stale' using errcode = 'P0001'; end if;
    if a.status <> 'planned' then raise exception 'appointment_closed' using errcode = 'P0001'; end if;
    v_kind := a.kind; v_client := a.client_id; v_request := a.request_id; old_at := a.starts_at;
  else
    if coalesce(p ->> 'kind', '') not in ('measure', 'showroom') then raise exception 'bad_appointment' using errcode = 'P0001'; end if;
    v_kind := (p ->> 'kind')::public.appointment_kind;
    begin
      v_request := nullif(p ->> 'request_id', '')::uuid;
      v_client := nullif(p ->> 'client_id', '')::uuid;
    exception when others then raise exception 'bad_appointment' using errcode = 'P0001';
    end;
    if v_request is not null then
      select * into r from public.requests where id = v_request;
      if r.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
      if r.status in ('lost', 'spam') then raise exception 'request_closed' using errcode = 'P0001'; end if;
      v_client := r.client_id;
    elsif v_kind = 'measure' then
      raise exception 'no_request' using errcode = 'P0001';
    end if;
    if v_client is null or not exists (select 1 from public.clients where id = v_client) then
      raise exception 'not_found' using errcode = 'P0001';
    end if;
  end if;

  begin
    v_at := (p ->> 'starts_at')::timestamptz;
    v_min := coalesce(nullif(p ->> 'minutes', '')::integer, case when v_kind = 'measure' then 60 else 30 end);
    v_staff := nullif(p ->> 'staff_id', '')::uuid;
  exception when others then raise exception 'bad_appointment' using errcode = 'P0001';
  end;
  if v_at is null or v_at < now() - interval '30 days' or v_at > now() + interval '366 days' then
    raise exception 'bad_date' using errcode = 'P0001';
  end if;
  if v_min not between 15 and 480 then raise exception 'bad_appointment' using errcode = 'P0001'; end if;
  if v_staff is not null and not exists (select 1 from public.profiles where id = v_staff) then
    raise exception 'bad_appointment' using errcode = 'P0001';
  end if;
  v_addr := nullif(btrim(coalesce(p ->> 'address', '')), '');
  v_city := nullif(btrim(coalesce(p ->> 'city', '')), '');
  if v_kind = 'measure' and v_addr is null then raise exception 'no_address' using errcode = 'P0001'; end if;
  if char_length(coalesce(v_addr, '')) > 300 or char_length(coalesce(v_city, '')) > 80
     or char_length(coalesce(p ->> 'note', '')) > 500 then
    raise exception 'bad_appointment' using errcode = 'P0001';
  end if;

  -- one person can't be in two places at once
  if v_staff is not null then
    select x.starts_at into clash from public.appointments x
     where x.staff_id = v_staff and x.status = 'planned' and x.id is distinct from p_id
       and tstzrange(x.starts_at, x.starts_at + make_interval(mins => x.minutes)) && tstzrange(v_at, v_at + make_interval(mins => v_min))
     order by x.starts_at limit 1;
    if clash is not null then
      raise exception 'staff_busy' using errcode = 'P0001', detail = to_char(clash at time zone 'Africa/Casablanca', 'HH24:MI');
    end if;
  end if;

  if p_id is null then
    insert into public.appointments (kind, client_id, request_id, starts_at, minutes, address, city, staff_id, note)
    values (v_kind, v_client, v_request, v_at, v_min, v_addr, v_city, v_staff, nullif(btrim(coalesce(p ->> 'note', '')), ''))
    returning * into a;
    perform public.log_visit(a, 'planned');
  else
    update public.appointments
       set starts_at = v_at, minutes = v_min, address = v_addr, city = v_city, staff_id = v_staff,
           note = nullif(btrim(coalesce(p ->> 'note', '')), ''), updated_at = now(), updated_by = auth.uid()
     where id = p_id returning * into a;
    -- a new time is news for the request's timeline; a new note isn't
    if a.starts_at <> old_at then perform public.log_visit(a, 'moved'); end if;
  end if;
  v_id := a.id;
  return v_id;
end $$;

-- The visit happened (with what was seen and the sizes), the client didn't come, or it's
-- called off. A done visit can be completed later: its report and sizes stay editable.
-- p: {report, measures}. Returns {from, to, request}.
create function public.appointment_step(p_id uuid, p_version integer, p_to public.appointment_status, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.appointments; v_from public.appointment_status; v_report text; v_measures jsonb;
begin
  perform public.check_team();
  select * into a from public.appointments where id = p_id for update;
  if a.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if a.version <> p_version then raise exception 'stale' using errcode = 'P0001'; end if;
  v_from := a.status;
  if p_to = 'planned' or not (v_from = 'planned' or (v_from = 'done' and p_to = 'done')) then
    raise exception 'bad_move' using errcode = 'P0001';
  end if;
  -- it can't have happened yet if it's still tomorrow
  if p_to in ('done', 'missed') and a.starts_at > now() + interval '12 hours' then
    raise exception 'not_yet' using errcode = 'P0001';
  end if;
  v_report := nullif(btrim(coalesce(p ->> 'report', '')), '');
  if char_length(coalesce(v_report, '')) > 2000 then raise exception 'bad_appointment' using errcode = 'P0001'; end if;
  v_measures := case when p_to = 'done' and a.kind = 'measure' then public.clean_measures(p -> 'measures') end;

  update public.appointments
     set status = p_to,
         done_at = case when p_to = 'done' then coalesce(a.done_at, now()) end,
         cancelled_at = case when p_to = 'cancelled' then now() end,
         report = case when p_to in ('done', 'missed') then v_report end,
         measures = v_measures,
         updated_at = now(), updated_by = auth.uid()
   where id = a.id returning * into a;
  if v_from <> p_to then
    perform public.log_visit(a, p_to::text);
  end if;
  return jsonb_build_object('from', v_from, 'to', p_to, 'request', a.request_id);
end $$;

-- a photo of the wall, already uploaded to the visit's folder
create function public.add_appointment_photo(p_appointment uuid, p_path text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare a public.appointments; pid uuid;
begin
  perform public.check_team();
  select * into a from public.appointments where id = p_appointment;
  if a.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if a.status = 'cancelled' then raise exception 'appointment_closed' using errcode = 'P0001'; end if;
  if p_path is null or p_path !~ ('^visits/' || a.id || '/[0-9a-f-]{36}\.(jpg|png|webp)$')
     or not exists (select 1 from storage.objects where bucket_id = 'work' and name = p_path) then
    raise exception 'bad_photo' using errcode = 'P0001';
  end if;
  insert into public.appointment_photos (appointment_id, path) values (a.id, p_path)
  on conflict (path) do nothing returning id into pid;
  return pid;
end $$;

-- what the calendar and the lists read
create view public.appointment_list with (security_invoker = true) as
select a.id, a.kind, a.status, a.client_id, a.request_id, a.starts_at, a.minutes, a.address, a.city, a.staff_id,
       a.note, a.report, a.measures, a.done_at, a.version, a.created_at,
       c.name as client_name, c.phone as client_phone, c.city as client_city, r.number as request_number,
       (select count(*) from public.appointment_photos ph where ph.appointment_id = a.id)::integer as photos_n
  from public.appointments a
  join public.clients c on c.id = a.client_id
  left join public.requests r on r.id = a.request_id;

-- Rights ------------------------------------------------------------------------------------
alter table public.appointments enable row level security;
alter table public.appointment_photos enable row level security;
create policy "team reads appointments" on public.appointments for select to authenticated using (public.is_team());
create policy "team reads appointment photos" on public.appointment_photos for select to authenticated using (public.is_team());
revoke all on public.appointments, public.appointment_photos, public.appointment_list from anon, authenticated;
grant select on public.appointments, public.appointment_photos, public.appointment_list to authenticated;

revoke execute on function public.log_visit(public.appointments, text) from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array[
    'save_appointment(uuid, integer, jsonb)', 'appointment_step(uuid, integer, public.appointment_status, jsonb)',
    'add_appointment_photo(uuid, text)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
