-- Phase 6b: purchase orders to suppliers, receiving them into stock, and a stock count.
-- BC-2026-0001: the manager writes a purchase order, sends it (PDF by WhatsApp or e-mail),
-- and the team receives what arrives, all at once or in parts. Receiving writes "receive"
-- moves, so on_hand still changes only through stock_moves. Unit costs stay with the manager.

create type public.purchase_status as enum ('draft', 'sent', 'partial', 'received', 'cancelled');

create table public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  supplier_id uuid not null references public.suppliers (id) on delete restrict,
  status public.purchase_status not null default 'draft',
  expected_on date,
  note text check (note is null or char_length(note) <= 500),
  sent_at timestamptz,
  received_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index purchase_orders_supplier on public.purchase_orders (supplier_id);
create trigger purchase_orders_version before update on public.purchase_orders for each row execute function public.bump_version();
create trigger purchase_orders_activity after insert or update or delete on public.purchase_orders for each row execute function public.log_activity();

create table public.purchase_lines (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchase_orders (id) on delete cascade,
  material_id uuid not null references public.materials (id) on delete restrict,
  position integer not null default 0,
  qty numeric(12, 3) not null check (qty > 0 and qty <= 100000),
  unit_cost_c bigint check (unit_cost_c is null or unit_cost_c between 0 and 100000000),
  received_qty numeric(12, 3) not null default 0 check (received_qty between 0 and 1000000)
);
create index purchase_lines_purchase on public.purchase_lines (purchase_id, position);
create index purchase_lines_material on public.purchase_lines (material_id);
create trigger purchase_lines_activity after insert or update or delete on public.purchase_lines for each row execute function public.log_activity();

-- Writing -----------------------------------------------------------------------------------
-- p: {supplier_id, expected_on, note, lines: [{material, qty, cost_c}]}. A draft only; its lines
-- are replaced whole. Returns the number.
create function public.save_purchase(p_id uuid, p_version integer, p jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare po public.purchase_orders; v_sup uuid; l jsonb; i integer := 0; q numeric; c bigint; v_id uuid; v_num text;
begin
  perform public.check_team();
  if not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;
  v_sup := nullif(p ->> 'supplier_id', '')::uuid;
  if v_sup is null or not exists (select 1 from public.suppliers where id = v_sup) then raise exception 'supplier_needed' using errcode = 'P0001'; end if;
  if jsonb_typeof(p -> 'lines') <> 'array' or jsonb_array_length(p -> 'lines') = 0 then raise exception 'lines_needed' using errcode = 'P0001'; end if;
  if jsonb_array_length(p -> 'lines') > 100 then raise exception 'bad_lines' using errcode = 'P0001'; end if;
  if char_length(coalesce(p ->> 'note', '')) > 500 then raise exception 'bad_purchase' using errcode = 'P0001'; end if;

  if p_id is null then
    v_num := public.next_number('BC');
    insert into public.purchase_orders (number, supplier_id, expected_on, note)
    values (v_num, v_sup, nullif(p ->> 'expected_on', '')::date, nullif(btrim(coalesce(p ->> 'note', '')), ''))
    returning id into v_id;
  else
    select * into po from public.purchase_orders where id = p_id for update;
    if po.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
    if po.version <> p_version then raise exception 'stale' using errcode = 'P0001'; end if;
    if po.status <> 'draft' then raise exception 'not_draft' using errcode = 'P0001'; end if;
    update public.purchase_orders set supplier_id = v_sup, expected_on = nullif(p ->> 'expected_on', '')::date,
           note = nullif(btrim(coalesce(p ->> 'note', '')), ''), updated_at = now(), updated_by = auth.uid()
     where id = po.id;
    delete from public.purchase_lines where purchase_id = po.id;
    v_id := po.id; v_num := po.number;
  end if;

  for l in select * from jsonb_array_elements(p -> 'lines') loop
    q := (l ->> 'qty')::numeric;
    c := nullif(l ->> 'cost_c', '')::bigint;
    if q is null or q <= 0 or q > 100000 then raise exception 'bad_qty' using errcode = 'P0001'; end if;
    if c is not null and (c < 0 or c > 100000000) then raise exception 'bad_cost' using errcode = 'P0001'; end if;
    if not exists (select 1 from public.materials where id = (l ->> 'material')::uuid and active) then
      raise exception 'bad_lines' using errcode = 'P0001';
    end if;
    insert into public.purchase_lines (purchase_id, material_id, position, qty, unit_cost_c)
    values (v_id, (l ->> 'material')::uuid, i, q, c);
    i := i + 1;
  end loop;
  return v_num;
exception when invalid_text_representation or numeric_value_out_of_range or datetime_field_overflow or invalid_datetime_format then
  raise exception 'bad_purchase' using errcode = 'P0001';
end $$;

-- the draft went to the supplier (WhatsApp, e-mail, or printed)
create function public.send_purchase(p_id uuid, p_version integer) returns void
language plpgsql security definer set search_path = '' as $$
declare po public.purchase_orders;
begin
  perform public.check_team();
  if not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;
  select * into po from public.purchase_orders where id = p_id for update;
  if po.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if po.version <> p_version then raise exception 'stale' using errcode = 'P0001'; end if;
  if po.status = 'sent' then return; end if;
  if po.status <> 'draft' then raise exception 'not_draft' using errcode = 'P0001'; end if;
  update public.purchase_orders set status = 'sent', sent_at = now(), updated_at = now(), updated_by = auth.uid() where id = po.id;
end $$;

-- what arrived: p_lines [{line, qty}]. Each becomes a receive move at the line's cost; a known
-- cost becomes the material's cost. The whole team can receive (cost stays hidden from staff).
create function public.receive_purchase(p_id uuid, p_version integer, p_lines jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare po public.purchase_orders; pl public.purchase_lines; l jsonb; q numeric; any_qty boolean := false; st public.purchase_status;
begin
  perform public.check_team();
  select * into po from public.purchase_orders where id = p_id for update;
  if po.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if po.version <> p_version then raise exception 'stale' using errcode = 'P0001'; end if;
  if po.status not in ('draft', 'sent', 'partial') then raise exception 'purchase_closed' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) > 100 then raise exception 'bad_lines' using errcode = 'P0001'; end if;

  for l in select * from jsonb_array_elements(p_lines) loop
    q := nullif(l ->> 'qty', '')::numeric;
    if q is null or q = 0 then continue; end if;
    if q < 0 or q > 100000 then raise exception 'bad_qty' using errcode = 'P0001'; end if;
    select * into pl from public.purchase_lines where id = (l ->> 'line')::uuid and purchase_id = po.id for update;
    if pl.id is null then raise exception 'bad_lines' using errcode = 'P0001'; end if;
    perform public.apply_move(pl.material_id, 'receive', q, pl.unit_cost_c, 'Bon ' || po.number, null);
    if pl.unit_cost_c is not null and pl.unit_cost_c > 0 then
      update public.materials set cost_c = pl.unit_cost_c where id = pl.material_id;
    end if;
    update public.purchase_lines set received_qty = received_qty + q where id = pl.id;
    any_qty := true;
  end loop;
  if not any_qty then raise exception 'nothing_received' using errcode = 'P0001'; end if;

  st := case when exists (select 1 from public.purchase_lines where purchase_id = po.id and received_qty < qty)
             then 'partial' else 'received' end;
  update public.purchase_orders set status = st, sent_at = coalesce(sent_at, now()),
         received_at = case when st = 'received' then now() else received_at end,
         updated_at = now(), updated_by = auth.uid()
   where id = po.id;
  return st::text;
exception when invalid_text_representation or numeric_value_out_of_range then
  raise exception 'bad_lines' using errcode = 'P0001';
end $$;

-- the rest will not come (or the order was a mistake); what was received stays in stock
create function public.cancel_purchase(p_id uuid, p_version integer) returns void
language plpgsql security definer set search_path = '' as $$
declare po public.purchase_orders;
begin
  perform public.check_team();
  if not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;
  select * into po from public.purchase_orders where id = p_id for update;
  if po.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if po.version <> p_version then raise exception 'stale' using errcode = 'P0001'; end if;
  if po.status not in ('draft', 'sent', 'partial') then raise exception 'purchase_closed' using errcode = 'P0001'; end if;
  update public.purchase_orders set status = 'cancelled', updated_at = now(), updated_by = auth.uid() where id = po.id;
end $$;

-- line costs for the manager (staff never reads unit_cost_c)
create function public.purchase_costs(p_id uuid) returns table (id uuid, unit_cost_c bigint)
language plpgsql security definer stable set search_path = '' as $$
begin
  if not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;
  return query select pl.id, pl.unit_cost_c from public.purchase_lines pl where pl.purchase_id = p_id;
end $$;

-- Count -------------------------------------------------------------------------------------
-- a count session from the phone: p_counts [{material, qty}] is what is on the shelf now.
-- Each difference becomes a "count" move with the one reason. Returns the differences.
create function public.count_stock(p_counts jsonb, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l jsonb; m public.materials; q numeric; d numeric; r text := nullif(btrim(coalesce(p_reason, '')), ''); out jsonb := '[]'::jsonb;
begin
  perform public.check_team();
  if r is null then raise exception 'reason_needed' using errcode = 'P0001'; end if;
  if char_length(r) > 300 then raise exception 'bad_reason' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_counts) <> 'array' or jsonb_array_length(p_counts) = 0 then raise exception 'nothing_counted' using errcode = 'P0001'; end if;
  if jsonb_array_length(p_counts) > 500 then raise exception 'bad_qty' using errcode = 'P0001'; end if;
  for l in select * from jsonb_array_elements(p_counts) loop
    q := (l ->> 'qty')::numeric;
    if q is null or q < 0 or q > 100000 then raise exception 'bad_qty' using errcode = 'P0001'; end if;
    select * into m from public.materials where id = (l ->> 'material')::uuid and active for update;
    if m.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
    d := q - m.on_hand;
    if d <> 0 then
      perform public.apply_move(m.id, 'count', d, null, r, null);
      out := out || jsonb_build_object('material', m.id, 'name', m.name, 'unit', m.unit, 'was', m.on_hand, 'now', q, 'diff', d);
    end if;
  end loop;
  return out;
exception when invalid_text_representation or numeric_value_out_of_range then
  raise exception 'bad_qty' using errcode = 'P0001';
end $$;

-- Lists -------------------------------------------------------------------------------------
create view public.purchase_list with (security_invoker = true) as
select po.id, po.number, po.supplier_id, po.status, po.expected_on, po.note, po.sent_at, po.received_at,
       po.created_at, po.version, s.name as supplier_name, s.phone as supplier_phone, s.email as supplier_email, s.lead_days,
       (select count(*) from public.purchase_lines pl where pl.purchase_id = po.id)::integer as lines
  from public.purchase_orders po
  join public.suppliers s on s.id = po.supplier_id;

create view public.purchase_line_list with (security_invoker = true) as
select pl.id, pl.purchase_id, pl.material_id, pl.position, pl.qty, pl.received_qty,
       m.name as material_name, m.kind, m.variant, m.unit
  from public.purchase_lines pl
  join public.materials m on m.id = pl.material_id;

-- Rights ------------------------------------------------------------------------------------
alter table public.purchase_orders enable row level security;
alter table public.purchase_lines enable row level security;
create policy "team reads purchases" on public.purchase_orders for select to authenticated using (public.is_team());
create policy "team reads purchase lines" on public.purchase_lines for select to authenticated using (public.is_team());
revoke all on public.purchase_orders, public.purchase_lines, public.purchase_list, public.purchase_line_list from anon, authenticated;
grant select on public.purchase_orders, public.purchase_list, public.purchase_line_list to authenticated;
grant select (id, purchase_id, material_id, position, qty, received_qty) on public.purchase_lines to authenticated;

do $$
declare f text;
begin
  foreach f in array array[
    'save_purchase(uuid, integer, jsonb)', 'send_purchase(uuid, integer)', 'receive_purchase(uuid, integer, jsonb)',
    'cancel_purchase(uuid, integer)', 'purchase_costs(uuid)', 'count_stock(jsonb, text)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Demo: purchase orders made with demo suppliers or materials go with them; BC numbering follows.
create or replace function public.purge_demo() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c uuid[]; r uuid[]; q uuid[]; o uuid[]; a uuid[]; d uuid[]; m uuid[]; s uuid[]; p uuid[];
  n_orders integer; n_clients integer;
begin
  if not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;

  select coalesce(array_agg(id), '{}') into c from public.clients where demo;
  select coalesce(array_agg(id), '{}') into r from public.requests where client_id = any(c);
  select coalesce(array_agg(id), '{}') into q from public.quotes where client_id = any(c) or request_id = any(r);
  select coalesce(array_agg(id), '{}') into o from public.orders where client_id = any(c) or quote_id = any(q) or request_id = any(r);
  select coalesce(array_agg(id), '{}') into a from public.appointments where client_id = any(c) or request_id = any(r);
  select coalesce(array_agg(id), '{}') into d from public.deliveries where order_id = any(o);
  select coalesce(array_agg(id), '{}') into m from public.materials where demo;
  select coalesce(array_agg(id), '{}') into s from public.suppliers where demo;
  -- purchase orders to a demo supplier, or for a demo material
  select coalesce(array_agg(id), '{}') into p from public.purchase_orders po
   where po.supplier_id = any(s) or exists (select 1 from public.purchase_lines pl where pl.purchase_id = po.id and pl.material_id = any(m));
  n_orders := cardinality(o); n_clients := cardinality(c);

  -- every row about to go, so its history goes with it
  create temp table pg_temp.demo_rows (table_name text, row_id text) on commit drop;
  insert into pg_temp.demo_rows
    select 'clients', x::text from unnest(c) x
    union all select 'requests', x::text from unnest(r) x
    union all select 'quotes', x::text from unnest(q) x
    union all select 'orders', x::text from unnest(o) x
    union all select 'appointments', x::text from unnest(a) x
    union all select 'deliveries', x::text from unnest(d) x
    union all select 'materials', x::text from unnest(m) x
    union all select 'suppliers', x::text from unnest(s) x
    union all select 'quote_lines', id::text from public.quote_lines where quote_id = any(q)
    union all select 'order_items', id::text from public.order_items where order_id = any(o)
    union all select 'payments', id::text from public.payments where order_id = any(o)
    union all select 'payment_links', id::text from public.payment_links where order_id = any(o)
    union all select 'production_steps', id::text from public.production_steps where order_id = any(o)
    union all select 'order_photos', id::text from public.order_photos where order_id = any(o)
    union all select 'order_events', id::text from public.order_events where order_id = any(o)
    union all select 'request_events', id::text from public.request_events where request_id = any(r)
    union all select 'client_links', id::text from public.client_links where request_id = any(r) or quote_id = any(q)
    union all select 'appointment_photos', id::text from public.appointment_photos where appointment_id = any(a)
    union all select 'purchase_orders', x::text from unnest(p) x
    union all select 'purchase_lines', id::text from public.purchase_lines where purchase_id = any(p)
    union all select 'reservations', id::text from public.reservations where order_id = any(o) or material_id = any(m);

  -- stock: a demo order may have used a real material; give it back before its moves go
  update public.materials mt set on_hand = mt.on_hand - x.qty
  from (select material_id, sum(qty) qty from public.stock_moves
        where order_id = any(o) and not (material_id = any(m)) group by material_id) x
  where mt.id = x.material_id;
  delete from public.reservations where order_id = any(o) or material_id = any(m);
  delete from public.stock_moves where order_id = any(o) or material_id = any(m);

  -- orders and what hangs off them, children first
  delete from public.delivery_items where delivery_id = any(d);
  delete from public.deliveries where id = any(d);
  delete from public.payment_links where order_id = any(o);
  delete from public.order_photos where order_id = any(o);
  delete from public.production_steps where order_id = any(o);
  delete from public.order_events where order_id = any(o);
  delete from public.payments where order_id = any(o);
  delete from public.order_items where order_id = any(o);
  delete from public.client_links where request_id = any(r) or quote_id = any(q);
  delete from public.orders where id = any(o);

  -- quotes point at the quote they replace: unhook them before they go
  update public.quotes set replaces = null where id = any(q) and replaces is not null;
  delete from public.quotes where id = any(q);

  delete from public.appointment_photos where appointment_id = any(a);
  delete from public.appointments where id = any(a);
  update public.requests set duplicate_of = null where duplicate_of = any(r) and not (id = any(r));
  delete from public.requests where id = any(r);
  delete from public.clients where id = any(c);

  update public.materials set supplier_id = null where supplier_id = any(s) and not (id = any(m));
  delete from public.purchase_orders where id = any(p);
  delete from public.materials where id = any(m);
  delete from public.suppliers where id = any(s);

  -- history of the removed rows, including the delete records just written
  delete from public.activity ac using pg_temp.demo_rows x where ac.table_name = x.table_name and ac.row_id = x.row_id;

  -- numbering: the next real request, quote or order follows the last one that remains
  update public.request_counters rc set last = coalesce((
    select max(split_part(number, '-', 3)::integer) from public.requests where split_part(number, '-', 2)::integer = rc.year), 0)
  where true; -- every year's counter (pg_safeupdate wants a WHERE)
  update public.doc_counters dc set last = coalesce(case dc.kind
    when 'C' then (select max(split_part(number, '-', 3)::integer) from public.orders where split_part(number, '-', 2)::integer = dc.year)
    when 'DV' then (select max(split_part(number, '-', 3)::integer) from public.quotes where split_part(number, '-', 2)::integer = dc.year)
    when 'BC' then (select max(split_part(number, '-', 3)::integer) from public.purchase_orders where split_part(number, '-', 2)::integer = dc.year)
    else dc.last end, 0)
  where dc.kind in ('C', 'DV', 'BC');

  return jsonb_build_object('clients', n_clients, 'orders', n_orders, 'order_ids', to_jsonb(o), 'visit_ids', to_jsonb(a),
                            'materials', cardinality(m), 'suppliers', cardinality(s));
end $$;
