-- Phase 6a: materials, suppliers, stock moves, reservations from orders, cost and margin.
-- on_hand changes only through stock_moves. A confirmed order reserves its materials;
-- the "cut" step uses them; cancelling releases what is still reserved.

create type public.material_kind as enum ('glass', 'frame', 'led', 'driver', 'antifog', 'mount', 'fixing', 'packaging', 'other');
create type public.stock_unit as enum ('m2', 'm', 'piece');
create type public.move_kind as enum ('receive', 'use', 'adjust', 'count', 'unuse');
create type public.reservation_state as enum ('reserved', 'used', 'released');

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  phone text check (phone is null or char_length(phone) <= 40),
  email text check (email is null or char_length(email) <= 200),
  lead_days integer check (lead_days is null or lead_days between 0 and 365),
  note text check (note is null or char_length(note) <= 500),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create trigger suppliers_version before update on public.suppliers for each row execute function public.bump_version();
create trigger suppliers_activity after insert or update or delete on public.suppliers for each row execute function public.log_activity();

create table public.materials (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  kind public.material_kind not null,
  -- glass: clear/bronze/smoked; frame: brass/oak/walnut/black; mount: wall/floor
  variant text check (variant is null or variant ~ '^[a-z0-9-]{1,40}$'),
  unit public.stock_unit not null,
  cost_c bigint not null default 0 check (cost_c between 0 and 100000000),
  supplier_id uuid references public.suppliers (id) on delete set null,
  min_qty numeric(12, 3) not null default 0 check (min_qty between 0 and 100000),
  on_hand numeric(12, 3) not null default 0 check (on_hand between -100000 and 1000000),
  note text check (note is null or char_length(note) <= 500),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
-- a design finds its material by kind and variant: one active material each
create unique index materials_match on public.materials (kind, coalesce(variant, '')) where active;
create trigger materials_version before update on public.materials for each row execute function public.bump_version();
create trigger materials_activity after insert or update or delete on public.materials for each row execute function public.log_activity();

create table public.stock_moves (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materials (id) on delete restrict,
  kind public.move_kind not null,
  qty numeric(12, 3) not null check (qty <> 0),
  cost_c bigint check (cost_c is null or cost_c between 0 and 100000000),
  reason text check (reason is null or char_length(reason) <= 300),
  order_id uuid references public.orders (id) on delete restrict,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  check (kind not in ('adjust', 'count') or reason is not null)
);
create index stock_moves_material on public.stock_moves (material_id, created_at desc);

create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  item_id uuid references public.order_items (id) on delete restrict,
  material_id uuid not null references public.materials (id) on delete restrict,
  qty numeric(12, 3) not null check (qty > 0 and qty <= 100000),
  state public.reservation_state not null default 'reserved',
  by_hand boolean not null default false,
  -- the material's cost when used, for the order's margin
  cost_c bigint,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index reservations_order on public.reservations (order_id);
create index reservations_material on public.reservations (material_id) where state = 'reserved';
create trigger reservations_activity after insert or update or delete on public.reservations for each row execute function public.log_activity();

-- Moves --------------------------------------------------------------------------------------
create function public.apply_move(p_material uuid, p_kind public.move_kind, p_qty numeric, p_cost bigint, p_reason text, p_order uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.stock_moves (material_id, kind, qty, cost_c, reason, order_id)
  values (p_material, p_kind, p_qty, p_cost, nullif(btrim(coalesce(p_reason, '')), ''), p_order);
  update public.materials set on_hand = on_hand + p_qty where id = p_material;
end $$;
revoke execute on function public.apply_move(uuid, public.move_kind, numeric, bigint, text, uuid) from public, anon, authenticated;

-- receive (+), adjust (+/-, with a reason), count (the number on the shelf, with a reason)
create function public.move_stock(p_material uuid, p_version integer, p_kind text, p_qty numeric, p_cost bigint, p_reason text)
returns integer language plpgsql security definer set search_path = '' as $$
declare m public.materials; d numeric; r text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.check_team();
  select * into m from public.materials where id = p_material for update;
  if m.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if m.version <> p_version then raise exception 'stale' using errcode = 'P0001'; end if;
  if p_qty is null or abs(p_qty) > 100000 then raise exception 'bad_qty' using errcode = 'P0001'; end if;
  if r is not null and char_length(r) > 300 then raise exception 'bad_reason' using errcode = 'P0001'; end if;
  case p_kind
    when 'receive' then
      if p_qty <= 0 then raise exception 'bad_qty' using errcode = 'P0001'; end if;
      if p_cost is not null and (p_cost < 0 or p_cost > 100000000) then raise exception 'bad_cost' using errcode = 'P0001'; end if;
      perform public.apply_move(m.id, 'receive', p_qty, p_cost, r, null);
      -- a known purchase price becomes the material's cost (manager sees it)
      if p_cost is not null and p_cost > 0 then update public.materials set cost_c = p_cost where id = m.id; end if;
    when 'adjust' then
      if p_qty = 0 then raise exception 'bad_qty' using errcode = 'P0001'; end if;
      if r is null then raise exception 'reason_needed' using errcode = 'P0001'; end if;
      perform public.apply_move(m.id, 'adjust', p_qty, null, r, null);
    when 'count' then
      if p_qty < 0 then raise exception 'bad_qty' using errcode = 'P0001'; end if;
      d := p_qty - m.on_hand;
      if d = 0 then return m.version; end if;
      if r is null then raise exception 'reason_needed' using errcode = 'P0001'; end if;
      perform public.apply_move(m.id, 'count', d, null, r, null);
    else raise exception 'bad_kind' using errcode = 'P0001';
  end case;
  return (select version from public.materials where id = m.id);
end $$;

create function public.save_supplier(p_id uuid, p_version integer, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s public.suppliers; v_id uuid;
begin
  perform public.check_team();
  if not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;
  if nullif(btrim(coalesce(p ->> 'name', '')), '') is null then raise exception 'name_needed' using errcode = 'P0001'; end if;
  if p_id is null then
    insert into public.suppliers (name, phone, email, lead_days, note)
    values (btrim(p ->> 'name'), nullif(btrim(coalesce(p ->> 'phone', '')), ''), nullif(btrim(coalesce(p ->> 'email', '')), ''),
            nullif(p ->> 'lead_days', '')::integer, nullif(btrim(coalesce(p ->> 'note', '')), ''))
    returning id into v_id;
    return v_id;
  end if;
  select * into s from public.suppliers where id = p_id for update;
  if s.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if s.version <> p_version then raise exception 'stale' using errcode = 'P0001'; end if;
  update public.suppliers set name = btrim(p ->> 'name'), phone = nullif(btrim(coalesce(p ->> 'phone', '')), ''),
         email = nullif(btrim(coalesce(p ->> 'email', '')), ''), lead_days = nullif(p ->> 'lead_days', '')::integer,
         note = nullif(btrim(coalesce(p ->> 'note', '')), ''), active = coalesce((p ->> 'active')::boolean, true)
   where id = s.id;
  return s.id;
exception when invalid_text_representation or numeric_value_out_of_range then
  raise exception 'bad_supplier' using errcode = 'P0001';
end $$;

-- a new material starts with what is on the shelf (a "count" move)
create function public.save_material(p_id uuid, p_version integer, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m public.materials; v_id uuid; start numeric;
begin
  perform public.check_team();
  if not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;
  if nullif(btrim(coalesce(p ->> 'name', '')), '') is null then raise exception 'name_needed' using errcode = 'P0001'; end if;
  if p_id is null then
    start := coalesce(nullif(p ->> 'on_hand', '')::numeric, 0);
    if start < 0 or start > 100000 then raise exception 'bad_qty' using errcode = 'P0001'; end if;
    insert into public.materials (name, kind, variant, unit, cost_c, supplier_id, min_qty, note)
    values (btrim(p ->> 'name'), (p ->> 'kind')::public.material_kind, nullif(p ->> 'variant', ''), (p ->> 'unit')::public.stock_unit,
            coalesce(nullif(p ->> 'cost_c', '')::bigint, 0), nullif(p ->> 'supplier_id', '')::uuid,
            coalesce(nullif(p ->> 'min_qty', '')::numeric, 0), nullif(btrim(coalesce(p ->> 'note', '')), ''))
    returning id into v_id;
    if start > 0 then perform public.apply_move(v_id, 'count', start, null, 'Stock de départ', null); end if;
    return v_id;
  end if;
  select * into m from public.materials where id = p_id for update;
  if m.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if m.version <> p_version then raise exception 'stale' using errcode = 'P0001'; end if;
  -- kind and unit are fixed once moves exist: the numbers would change meaning
  if exists (select 1 from public.stock_moves where material_id = m.id)
     and ((p ->> 'kind') is distinct from m.kind::text or (p ->> 'unit') is distinct from m.unit::text) then
    raise exception 'unit_fixed' using errcode = 'P0001';
  end if;
  update public.materials set name = btrim(p ->> 'name'), kind = (p ->> 'kind')::public.material_kind,
         variant = nullif(p ->> 'variant', ''), unit = (p ->> 'unit')::public.stock_unit,
         cost_c = coalesce(nullif(p ->> 'cost_c', '')::bigint, 0), supplier_id = nullif(p ->> 'supplier_id', '')::uuid,
         min_qty = coalesce(nullif(p ->> 'min_qty', '')::numeric, 0), note = nullif(btrim(coalesce(p ->> 'note', '')), ''),
         active = coalesce((p ->> 'active')::boolean, true)
   where id = m.id;
  return m.id;
exception
  when unique_violation then raise exception 'material_taken' using errcode = 'P0001';
  when invalid_text_representation or numeric_value_out_of_range or check_violation or foreign_key_violation then
    raise exception 'bad_material' using errcode = 'P0001';
end $$;

-- Reservations -------------------------------------------------------------------------------
-- p_needs: [{item, kind, variant, qty}] worked out by lib/stock/bom.ts. Replaces the order's
-- automatic reserved rows; used rows and rows added by hand stay. Returns what has no material.
create function public.reserve_order(p_order uuid, p_needs jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.orders; n jsonb; mid uuid; missing jsonb := '[]'::jsonb; q numeric;
begin
  -- the team, or the server right after a client accepted on their link
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then perform public.check_team(); end if;
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if o.status in ('cancelled', 'delivered', 'done') then raise exception 'order_closed' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_needs) <> 'array' or jsonb_array_length(p_needs) > 200 then raise exception 'bad_needs' using errcode = 'P0001'; end if;
  delete from public.reservations where order_id = o.id and state = 'reserved' and not by_hand;
  for n in select * from jsonb_array_elements(p_needs) loop
    q := (n ->> 'qty')::numeric;
    if q is null or q <= 0 or q > 100000 then raise exception 'bad_needs' using errcode = 'P0001'; end if;
    -- an item whose material is already used (cut) is not reserved again
    if (n ->> 'item') is not null and exists (
      select 1 from public.reservations where item_id = (n ->> 'item')::uuid and state = 'used') then continue; end if;
    if (n ->> 'item') is not null and not exists (
      select 1 from public.order_items where id = (n ->> 'item')::uuid and order_id = o.id) then
      raise exception 'bad_needs' using errcode = 'P0001';
    end if;
    select id into mid from public.materials
     where active and kind = (n ->> 'kind')::public.material_kind and coalesce(variant, '') = coalesce(n ->> 'variant', '');
    if mid is null then
      missing := missing || jsonb_build_object('kind', n ->> 'kind', 'variant', n ->> 'variant', 'qty', q);
    else
      insert into public.reservations (order_id, item_id, material_id, qty) values (o.id, (n ->> 'item')::uuid, mid, q);
    end if;
  end loop;
  return missing;
exception when invalid_text_representation then
  raise exception 'bad_needs' using errcode = 'P0001';
end $$;

-- add or remove a material on an order by hand (items measured on site, spare parts)
create function public.reserve_by_hand(p_order uuid, p_material uuid, p_qty numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  perform public.check_team();
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if o.status in ('cancelled', 'delivered', 'done') then raise exception 'order_closed' using errcode = 'P0001'; end if;
  if p_qty is null or p_qty <= 0 or p_qty > 100000 then raise exception 'bad_qty' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.materials where id = p_material and active) then raise exception 'not_found' using errcode = 'P0001'; end if;
  insert into public.reservations (order_id, material_id, qty, by_hand) values (o.id, p_material, p_qty, true);
end $$;

create function public.drop_reservation(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.reservations;
begin
  perform public.check_team();
  select * into r from public.reservations where id = p_id for update;
  if r.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if r.state <> 'reserved' then raise exception 'already_used' using errcode = 'P0001'; end if;
  delete from public.reservations where id = r.id;
end $$;

-- the cut step done: the item's materials (and the order's hand-added ones on its first cut)
-- leave the shelf; undone: they come back
create function public.use_on_cut() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r public.reservations;
begin
  if new.step <> 'cut' or (old.done_at is null) = (new.done_at is null) then return new; end if;
  if new.done_at is not null then
    for r in select * from public.reservations
              where order_id = new.order_id and state = 'reserved' and (item_id = new.item_id or (item_id is null and by_hand))
              for update loop
      update public.reservations set state = 'used', updated_at = now(),
             cost_c = (select cost_c from public.materials where id = r.material_id) where id = r.id;
      perform public.apply_move(r.material_id, 'use', -r.qty, null, null, r.order_id);
    end loop;
  else
    for r in select * from public.reservations
              where order_id = new.order_id and state = 'used' and item_id = new.item_id for update loop
      update public.reservations set state = 'reserved', updated_at = now(), cost_c = null where id = r.id;
      perform public.apply_move(r.material_id, 'unuse', r.qty, null, null, r.order_id);
    end loop;
  end if;
  return new;
end $$;
create trigger production_steps_stock after update of done_at on public.production_steps
  for each row execute function public.use_on_cut();

create function public.release_on_cancel() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    update public.reservations set state = 'released', updated_at = now() where order_id = new.id and state = 'reserved';
  end if;
  return new;
end $$;
create trigger orders_stock after update of status on public.orders
  for each row execute function public.release_on_cancel();

revoke execute on function public.use_on_cut() from public, anon, authenticated;
revoke execute on function public.release_on_cancel() from public, anon, authenticated;

-- Cost and margin (manager only) -------------------------------------------------------------
create function public.order_cost(p_order uuid, out cost_c bigint, out missing integer)
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;
  select coalesce(sum(round(r.qty * coalesce(r.cost_c, m.cost_c)))::bigint, 0),
         count(*) filter (where coalesce(r.cost_c, m.cost_c) = 0)::integer
    into cost_c, missing
    from public.reservations r join public.materials m on m.id = r.material_id
   where r.order_id = p_order and r.state in ('reserved', 'used');
end $$;

create function public.material_costs() returns table (id uuid, cost_c bigint)
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;
  return query select m.id, m.cost_c from public.materials m;
end $$;

-- Lists --------------------------------------------------------------------------------------
create view public.material_list with (security_invoker = true) as
select m.id, m.name, m.kind, m.variant, m.unit, m.supplier_id, m.min_qty, m.on_hand, m.note, m.active, m.version, m.updated_at,
       s.name as supplier_name, s.phone as supplier_phone, s.lead_days,
       coalesce(r.reserved, 0) as reserved,
       m.on_hand - coalesce(r.reserved, 0) as available,
       m.active and m.on_hand - coalesce(r.reserved, 0) < m.min_qty as low
  from public.materials m
  left join public.suppliers s on s.id = m.supplier_id
  left join lateral (select sum(qty) as reserved from public.reservations x where x.material_id = m.id and x.state = 'reserved') r on true;

create view public.reservation_list with (security_invoker = true) as
select r.id, r.order_id, r.item_id, r.material_id, r.qty, r.state, r.by_hand, r.created_at,
       m.name as material_name, m.kind, m.variant, m.unit, i.label as item_label, o.number
  from public.reservations r
  join public.materials m on m.id = r.material_id
  join public.orders o on o.id = r.order_id
  left join public.order_items i on i.id = r.item_id;

create view public.move_list with (security_invoker = true) as
select v.id, v.material_id, v.kind, v.qty, v.reason, v.created_at, v.created_by,
       p.full_name as by_name, o.number
  from public.stock_moves v
  left join public.profiles p on p.id = v.created_by
  left join public.orders o on o.id = v.order_id;

-- Rights -------------------------------------------------------------------------------------
alter table public.suppliers enable row level security;
alter table public.materials enable row level security;
alter table public.stock_moves enable row level security;
alter table public.reservations enable row level security;
create policy "team reads suppliers" on public.suppliers for select to authenticated using (public.is_team());
create policy "team reads materials" on public.materials for select to authenticated using (public.is_team());
create policy "team reads moves" on public.stock_moves for select to authenticated using (public.is_team());
create policy "team reads reservations" on public.reservations for select to authenticated using (public.is_team());
revoke all on public.suppliers, public.materials, public.stock_moves, public.reservations,
              public.material_list, public.reservation_list, public.move_list from anon, authenticated;
grant select on public.suppliers, public.stock_moves, public.material_list, public.reservation_list, public.move_list to authenticated;
-- cost prices stay with the manager: every column but cost_c
grant select (id, name, kind, variant, unit, supplier_id, min_qty, on_hand, note, active, created_at, created_by, version, updated_at, updated_by)
  on public.materials to authenticated;
grant select (id, order_id, item_id, material_id, qty, state, by_hand, created_at, created_by, updated_at)
  on public.reservations to authenticated;

do $$
declare f text;
begin
  foreach f in array array[
    'move_stock(uuid, integer, text, numeric, bigint, text)', 'save_supplier(uuid, integer, jsonb)',
    'save_material(uuid, integer, jsonb)', 'reserve_order(uuid, jsonb)', 'reserve_by_hand(uuid, uuid, numeric)',
    'drop_reservation(uuid)', 'order_cost(uuid)', 'material_costs()'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
