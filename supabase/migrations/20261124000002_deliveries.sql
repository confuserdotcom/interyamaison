-- Phase 5b: deliveries.
-- An order leaves the workshop in one or more deliveries: Oujda and nearby with
-- the atelier's own van (a date, a time of day, who goes, with fitting or not),
-- other cities by courier (the courier's name, a tracking number, the fee and the
-- cash the courier collects). Each delivery carries some of the order's mirrors,
-- so a big order can go in two trips. Tapping "on the way" and "delivered" moves
-- the order itself, so the client's link follows without anyone touching it.
-- The client may sign on the phone; the signature sits in the private bucket and
-- is never shown on the client's link. Photos taken on arrival join the order's
-- photos and the client sees them, like the workshop's.

create type public.delivery_mode as enum ('van', 'courier');
create type public.delivery_status as enum ('planned', 'out', 'delivered', 'cancelled');

create table public.deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  mode public.delivery_mode not null,
  status public.delivery_status not null default 'planned',
  -- the day it is planned for; for a courier, the day the parcel is handed over
  planned_on date,
  slot text check (slot in ('morning', 'afternoon', 'evening')),
  address text check (char_length(address) <= 300),
  city text check (char_length(city) <= 80),
  -- own van: who goes, and whether they fit the mirror on the wall
  driver_id uuid references public.profiles (id) on delete set null,
  install boolean not null default false,
  -- courier: who carries it, their tracking number and page, what they charge, the cash they collect
  courier text check (char_length(courier) between 1 and 60),
  tracking text check (char_length(tracking) <= 60),
  tracking_url text check (char_length(tracking_url) <= 400 and tracking_url ~ '^https://[^[:space:]<>"]{4,}$'),
  fee_c bigint not null default 0 check (fee_c between 0 and 10000000),
  cod_c bigint not null default 0 check (cod_c between 0 and 100000000),
  cod_payment uuid references public.payments (id) on delete set null,
  note text check (char_length(note) <= 500),
  out_at timestamptz,
  delivered_at timestamptz,
  signature_path text unique check (signature_path ~ '^orders/[0-9a-f-]{36}/[0-9a-f-]{36}\.png$'),
  signed_by text check (char_length(signed_by) between 1 and 80),
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  check (mode = 'courier' or (courier is null and tracking is null and tracking_url is null and fee_c = 0 and cod_c = 0)),
  check (mode = 'courier' or courier is null),
  check (mode = 'van' or (driver_id is null and not install and slot is null)),
  check (mode = 'van' or courier is not null),
  check (status not in ('out', 'delivered') or out_at is not null),
  check ((status = 'delivered') = (delivered_at is not null)),
  check ((status = 'cancelled') = (cancelled_at is not null)),
  check (signature_path is null or status = 'delivered')
);
create index deliveries_order on public.deliveries (order_id, created_at);
create index deliveries_day on public.deliveries (planned_on) where status in ('planned', 'out');
create trigger deliveries_version before update on public.deliveries for each row execute function public.bump_version();
create trigger deliveries_activity after insert or update or delete on public.deliveries for each row execute function public.log_activity();

-- which mirrors go in which delivery; a mirror is in one live delivery at a time
create table public.delivery_items (
  delivery_id uuid not null references public.deliveries (id) on delete cascade,
  item_id uuid not null references public.order_items (id) on delete restrict,
  primary key (delivery_id, item_id)
);
create index delivery_items_item on public.delivery_items (item_id);

-- photos taken on arrival belong to their delivery
alter table public.order_photos add column delivery_id uuid references public.deliveries (id) on delete restrict;

-- the mirrors of an order not yet in a live or finished delivery (other than p_skip)
create function public.items_free(p_order uuid, p_skip uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(i.id order by i.position), '{}')
    from public.order_items i
   where i.order_id = p_order and i.kind = 'item'
     and not exists (select 1 from public.delivery_items di join public.deliveries x on x.id = di.delivery_id
                      where di.item_id = i.id and x.status <> 'cancelled' and x.id is distinct from p_skip)
$$;

-- Plan a delivery, or change one not yet delivered. p: {mode, planned_on, slot,
-- address, city, driver_id, install, courier, tracking, tracking_url, fee_c,
-- cod_c, note, items}. No items means every mirror not yet in a delivery.
create function public.save_delivery(p_id uuid, p_version integer, p_order uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  d public.deliveries; o public.orders; m record;
  v_mode public.delivery_mode; v_items uuid[]; v_driver uuid; v_on date; v_courier text; v_cod bigint; v_van boolean;
begin
  perform public.check_team();
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'bad_delivery' using errcode = 'P0001'; end if;
  if p_id is not null then
    select * into d from public.deliveries where id = p_id;
    if d.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
    p_order := d.order_id;
  end if;
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if o.status = 'cancelled' then raise exception 'order_cancelled' using errcode = 'P0001'; end if;
  if p_id is not null then
    select * into d from public.deliveries where id = p_id for update;
    if d.version <> p_version then raise exception 'stale' using errcode = 'P0001'; end if;
    if d.status not in ('planned', 'out') then raise exception 'delivery_closed' using errcode = 'P0001'; end if;
  end if;

  if coalesce(p ->> 'mode', '') not in ('van', 'courier') then raise exception 'bad_delivery' using errcode = 'P0001'; end if;
  v_mode := (p ->> 'mode')::public.delivery_mode;
  v_van := v_mode = 'van';
  if d.id is not null and d.status = 'out' and v_mode <> d.mode then raise exception 'bad_delivery' using errcode = 'P0001'; end if;
  v_on := nullif(p ->> 'planned_on', '')::date;
  if v_on is not null and (v_on < public.today_local() - 60 or v_on > public.today_local() + 366) then
    raise exception 'bad_date' using errcode = 'P0001';
  end if;
  v_driver := case when v_van then nullif(p ->> 'driver_id', '')::uuid end;
  if v_driver is not null and not exists (select 1 from public.profiles where id = v_driver) then
    raise exception 'bad_delivery' using errcode = 'P0001';
  end if;
  v_courier := case when not v_van then nullif(btrim(coalesce(p ->> 'courier', '')), '') end;
  if not v_van and v_courier is null then raise exception 'no_courier' using errcode = 'P0001'; end if;
  v_cod := case when v_van then 0 else coalesce(nullif(p ->> 'cod_c', '')::bigint, 0) end;
  if v_cod > 0 then
    select * into m from public.order_money(o.id);
    if v_cod > o.agreed_c - m.paid_c - m.held_c then
      raise exception 'over_left' using errcode = 'P0001', detail = greatest(0, o.agreed_c - m.paid_c - m.held_c)::text;
    end if;
  end if;

  -- the mirrors: only while the delivery is still planned
  if d.id is null or d.status = 'planned' then
    select coalesce(array_agg(distinct x::uuid), '{}') into v_items
      from jsonb_array_elements_text(case when jsonb_typeof(p -> 'items') = 'array' then p -> 'items' else '[]'::jsonb end) x;
    if exists (select 1 from unnest(v_items) u
                where not exists (select 1 from public.order_items i where i.id = u and i.order_id = o.id and i.kind = 'item')) then
      raise exception 'bad_delivery' using errcode = 'P0001';
    end if;
    if exists (select 1 from unnest(v_items) u where u <> all (public.items_free(o.id, d.id))) then
      raise exception 'item_taken' using errcode = 'P0001';
    end if;
    if cardinality(v_items) = 0 then
      v_items := public.items_free(o.id, d.id);
      if cardinality(v_items) = 0 and exists (select 1 from public.order_items where order_id = o.id and kind = 'item') then
        raise exception 'nothing_to_deliver' using errcode = 'P0001';
      end if;
    end if;
  end if;

  if d.id is null then
    insert into public.deliveries (order_id, mode, planned_on, slot, address, city, driver_id, install,
                                   courier, tracking, tracking_url, fee_c, cod_c, note)
    values (o.id, v_mode, v_on, case when v_van then nullif(p ->> 'slot', '') end,
            nullif(btrim(coalesce(p ->> 'address', '')), ''), nullif(btrim(coalesce(p ->> 'city', '')), ''),
            v_driver, v_van and coalesce((p ->> 'install')::boolean, false),
            v_courier, case when not v_van then nullif(btrim(coalesce(p ->> 'tracking', '')), '') end,
            case when not v_van then nullif(btrim(coalesce(p ->> 'tracking_url', '')), '') end,
            case when v_van then 0 else coalesce(nullif(p ->> 'fee_c', '')::bigint, 0) end, v_cod,
            nullif(btrim(coalesce(p ->> 'note', '')), ''))
    returning * into d;
    insert into public.order_events (order_id, kind, meta)
    values (o.id, 'delivery', jsonb_build_object('to', 'planned', 'mode', v_mode, 'on', v_on, 'courier', v_courier));
  else
    update public.deliveries set
      mode = v_mode, planned_on = v_on, slot = case when v_van then nullif(p ->> 'slot', '') end,
      address = nullif(btrim(coalesce(p ->> 'address', '')), ''), city = nullif(btrim(coalesce(p ->> 'city', '')), ''),
      driver_id = v_driver, install = v_van and coalesce((p ->> 'install')::boolean, false),
      courier = v_courier, tracking = case when not v_van then nullif(btrim(coalesce(p ->> 'tracking', '')), '') end,
      tracking_url = case when not v_van then nullif(btrim(coalesce(p ->> 'tracking_url', '')), '') end,
      fee_c = case when v_van then 0 else coalesce(nullif(p ->> 'fee_c', '')::bigint, 0) end, cod_c = v_cod,
      note = nullif(btrim(coalesce(p ->> 'note', '')), '')
     where id = d.id
    returning * into d;
    if d.status = 'planned' then delete from public.delivery_items where delivery_id = d.id; end if;
  end if;
  if d.status = 'planned' then
    insert into public.delivery_items (delivery_id, item_id) select d.id, u from unnest(v_items) u on conflict do nothing;
  end if;
  return d.id;
end $$;

-- Move a delivery along: on its way (handed to the courier), delivered, or
-- cancelled. The order follows: on its way when a delivery leaves, delivered when
-- every mirror has arrived, back to the workshop's step when the only delivery on
-- its way is cancelled. A courier's cash on delivery is recorded as "held by the
-- courier" when the parcel arrives. Returns the order's step before and after.
create function public.delivery_step(p_id uuid, p_to public.delivery_status, p_signed_by text default null, p_signature text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.deliveries; o public.orders; nxt public.order_status; m record; cod bigint; pay uuid; who text;
begin
  perform public.check_team();
  select * into d from public.deliveries where id = p_id;
  if d.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into o from public.orders where id = d.order_id for update;
  select * into d from public.deliveries where id = p_id for update;
  if o.status = 'cancelled' and p_to <> 'cancelled' then raise exception 'order_cancelled' using errcode = 'P0001'; end if;
  nxt := o.status;
  who := nullif(btrim(coalesce(p_signed_by, '')), '');

  if p_to = 'out' then
    if d.status <> 'planned' then raise exception 'bad_move' using errcode = 'P0001'; end if;
    if o.status = 'on_hold' then raise exception 'order_on_hold' using errcode = 'P0001'; end if;
    update public.deliveries set status = 'out', out_at = now(), planned_on = coalesce(planned_on, public.today_local()) where id = d.id;
    if o.status in ('confirmed', 'in_production', 'ready') then nxt := 'out_for_delivery'; end if;

  elsif p_to = 'delivered' then
    if d.status not in ('planned', 'out') then raise exception 'bad_move' using errcode = 'P0001'; end if;
    if o.status = 'on_hold' then raise exception 'order_on_hold' using errcode = 'P0001'; end if;
    if p_signature is not null and (
         p_signature !~ ('^orders/' || o.id || '/[0-9a-f-]{36}\.png$')
         or not exists (select 1 from storage.objects where bucket_id = 'work' and name = p_signature)) then
      raise exception 'bad_signature' using errcode = 'P0001';
    end if;
    if d.cod_c > 0 then
      select * into m from public.order_money(o.id);
      cod := least(d.cod_c, o.agreed_c - m.paid_c - m.held_c);
      if cod > 0 then
        insert into public.payments (order_id, kind, method, amount_c, received_on, state, note)
        values (o.id, 'balance', 'cod', cod, public.today_local(), 'held_by_courier', left('Contre-remboursement, ' || d.courier, 500))
        returning id into pay;
        insert into public.order_events (order_id, kind, meta)
        values (o.id, 'payment', jsonb_build_object('payment', pay, 'kind', 'balance', 'method', 'cod', 'amount_c', cod, 'state', 'held_by_courier'));
      end if;
    end if;
    update public.deliveries
       set status = 'delivered', out_at = coalesce(out_at, now()), delivered_at = now(),
           planned_on = coalesce(planned_on, public.today_local()),
           signature_path = p_signature, signed_by = case when p_signature is not null then left(who, 80) end, cod_payment = pay
     where id = d.id;
    if not exists (select 1 from public.order_items i
                    where i.order_id = o.id and i.kind = 'item'
                      and not exists (select 1 from public.delivery_items di join public.deliveries x on x.id = di.delivery_id
                                       where di.item_id = i.id and x.status = 'delivered')) then
      if o.status in ('confirmed', 'in_production', 'ready', 'out_for_delivery') then nxt := 'delivered'; end if;
    elsif o.status in ('confirmed', 'in_production', 'ready') then
      nxt := 'out_for_delivery';
    end if;

  elsif p_to = 'cancelled' then
    if d.status not in ('planned', 'out') then raise exception 'bad_move' using errcode = 'P0001'; end if;
    update public.deliveries set status = 'cancelled', cancelled_at = now() where id = d.id;
    if o.status = 'out_for_delivery'
       and not exists (select 1 from public.deliveries where order_id = o.id and id <> d.id and status in ('out', 'delivered')) then
      nxt := case when exists (select 1 from public.production_steps where order_id = o.id and done_at is null)
                  then 'in_production' else 'ready' end;
    end if;

  else
    raise exception 'bad_move' using errcode = 'P0001';
  end if;

  insert into public.order_events (order_id, kind, meta)
  values (o.id, 'delivery', jsonb_build_object('to', p_to, 'mode', d.mode, 'courier', d.courier,
                                               'signed', p_signature is not null and p_to = 'delivered'));
  if nxt <> o.status then update public.orders set status = nxt where id = o.id; end if;
  return jsonb_build_object('number', o.number, 'from', o.status, 'to', nxt);
end $$;

-- A photo taken on arrival, uploaded by our server, now attached to its delivery.
create function public.add_delivery_photo(p_delivery uuid, p_path text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.deliveries; pid uuid;
begin
  perform public.check_team();
  select * into d from public.deliveries where id = p_delivery;
  if d.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if d.status = 'cancelled' then raise exception 'delivery_closed' using errcode = 'P0001'; end if;
  if p_path is null or p_path !~ ('^orders/' || d.order_id || '/[0-9a-f-]{36}\.(jpg|png|webp)$')
     or not exists (select 1 from storage.objects where bucket_id = 'work' and name = p_path) then
    raise exception 'bad_photo' using errcode = 'P0001';
  end if;
  insert into public.order_photos (order_id, delivery_id, path) values (d.order_id, d.id, p_path)
  on conflict (path) do nothing returning id into pid;
  if pid is not null then
    insert into public.order_events (order_id, kind, meta) values (d.order_id, 'photo', jsonb_build_object('delivery', true));
  end if;
  return pid;
end $$;

-- The client's page also shows how and when the order comes to them: the city
-- only, no address, no driver; the courier's tracking number and page.
create or replace function public.client_view(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare l public.client_links; r public.requests; c public.clients; q public.quotes; o public.orders; paid bigint := 0;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return null; end if;
  select * into l from public.client_links where token = p_token;
  if l.id is null then return null; end if;
  if l.request_id is not null then select * into r from public.requests where id = l.request_id; end if;
  select * into c from public.clients
   where id = coalesce(r.client_id, (select client_id from public.quotes where id = l.quote_id));
  o := public.link_order(l.id);
  if l.expires_at is not null and l.expires_at <= now() then
    return jsonb_build_object('state', 'expired', 'lang', c.lang, 'number', coalesce(o.number, r.number));
  end if;

  select * into q from public.quotes
   where id in (select public.link_quotes(l.id)) and status in ('accepted', 'sent', 'declined')
   order by (status = 'accepted') desc, (status = 'sent') desc, coalesce(sent_at, created_at) desc
   limit 1;
  if o.id is not null then select m.paid_c + m.held_c into paid from public.order_money(o.id) m; end if;

  return jsonb_build_object(
    'state', 'open',
    'lang', c.lang,
    'name', split_part(btrim(c.name), ' ', 1),
    'expires_at', l.expires_at,
    'request', case when r.id is not null then jsonb_build_object('number', r.number, 'at', r.created_at, 'design', r.design) end,
    'quote', case when q.id is not null then jsonb_build_object(
      'id', q.id, 'number', q.number, 'status', q.status, 'total_c', q.total_c, 'deposit_pct', q.deposit_pct,
      'valid_until', q.valid_until, 'expired', coalesce(q.valid_until < public.today_local(), false),
      'lead_time', q.lead_time, 'note', q.note, 'sent_at', q.sent_at, 'decided_at', q.decided_at,
      'lines', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'label', label, 'detail', detail, 'qty', qty,
                  'unit_c', unit_c, 'discount_c', discount_c, 'design', design) order by position), '[]'::jsonb)
                  from public.quote_lines where quote_id = q.id)) end,
    'order', case when o.id is not null then jsonb_build_object(
      'number', o.number, 'status', o.status, 'agreed_c', o.agreed_c, 'deposit_c', o.deposit_c,
      'paid_c', paid, 'due_on', o.due_on, 'lead_time', o.lead_time, 'at', o.created_at,
      'steps', (select coalesce(jsonb_agg(jsonb_build_object('to', e.meta ->> 'to', 'at', e.at) order by e.at), '[]'::jsonb)
                  from public.order_events e where e.order_id = o.id and e.kind = 'status'),
      'payments', (select coalesce(jsonb_agg(jsonb_build_object('kind', p.kind, 'method', p.method, 'amount_c', p.amount_c, 'on', p.received_on)
                  order by p.received_on, p.created_at), '[]'::jsonb)
                  from public.payments p where p.order_id = o.id and p.voided_at is null),
      'pay_link', (select pl.token from public.payment_links pl
                    where pl.order_id = o.id and pl.status = 'open' and pl.expires_at > now()
                    order by pl.created_at desc limit 1),
      'work', public.order_work(o.id, true),
      'photos', (select coalesce(jsonb_agg(jsonb_build_object('path', ph.path, 'step', ph.step, 'delivery', ph.delivery_id is not null,
                  'at', ph.created_at) order by ph.created_at), '[]'::jsonb)
                  from public.order_photos ph where ph.order_id = o.id and ph.shown),
      'deliveries', (select coalesce(jsonb_agg(jsonb_build_object(
                  'mode', d.mode, 'status', d.status, 'planned_on', d.planned_on, 'slot', d.slot, 'city', d.city,
                  'install', d.install, 'courier', d.courier, 'tracking', d.tracking, 'tracking_url', d.tracking_url,
                  'out_at', d.out_at, 'delivered_at', d.delivered_at) order by d.created_at), '[]'::jsonb)
                  from public.deliveries d where d.order_id = o.id and d.status <> 'cancelled')) end
  );
end $$;

-- The deliveries page: every delivery with its order and client.
create view public.delivery_list with (security_invoker = true) as
select d.id, d.order_id, d.mode, d.status, d.planned_on, d.slot, d.address, d.city, d.driver_id, d.install,
       d.courier, d.tracking, d.tracking_url, d.fee_c, d.cod_c, d.out_at, d.delivered_at, d.created_at, d.version,
       o.number, o.status as order_status, o.due_on, c.name as client_name, c.phone as client_phone, c.city as client_city,
       (select count(*) from public.delivery_items di where di.delivery_id = d.id)::integer as items_n
  from public.deliveries d
  join public.orders o on o.id = d.order_id
  join public.clients c on c.id = o.client_id;

-- Rights ------------------------------------------------------------------------------------
alter table public.deliveries enable row level security;
alter table public.delivery_items enable row level security;
create policy "team reads deliveries" on public.deliveries for select to authenticated using (public.is_team());
create policy "team reads delivery items" on public.delivery_items for select to authenticated using (public.is_team());
revoke all on public.deliveries, public.delivery_items, public.delivery_list from anon, authenticated;
grant select on public.deliveries, public.delivery_items, public.delivery_list to authenticated;

revoke execute on function public.items_free(uuid, uuid) from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array[
    'save_delivery(uuid, integer, uuid, jsonb)', 'delivery_step(uuid, public.delivery_status, text, text)',
    'add_delivery_photo(uuid, text)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
