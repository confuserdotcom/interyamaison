-- Demo data: a manager loads a realistic set of clients, requests, quotes, orders and stock
-- to show the panel, then removes all of it in one step before real use.
-- Only three kinds of rows carry the flag: clients, suppliers and materials. Everything that
-- hangs off a demo client (requests, quotes, orders, payments, deliveries, visits, links,
-- photos, reservations) is demo too, so nothing else needs a column.

alter table public.clients add column demo boolean not null default false;
alter table public.suppliers add column demo boolean not null default false;
alter table public.materials add column demo boolean not null default false;

-- materials and their list keep column-level grants (cost_c is hidden from staff)
grant select (demo) on public.materials to authenticated;

/** flag the rows a demo load just made (manager only) */
create function public.mark_demo(p_clients uuid[], p_suppliers uuid[], p_materials uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;
  update public.clients set demo = true where id = any(coalesce(p_clients, '{}'));
  update public.suppliers set demo = true where id = any(coalesce(p_suppliers, '{}'));
  update public.materials set demo = true where id = any(coalesce(p_materials, '{}'));
end $$;

/** how much demo data is in the panel now (manager only) */
create function public.demo_state() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  if not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'clients', (select count(*) from public.clients where demo),
    'orders', (select count(*) from public.orders o join public.clients c on c.id = o.client_id where c.demo),
    'materials', (select count(*) from public.materials where demo),
    'suppliers', (select count(*) from public.suppliers where demo)
  );
end $$;

/** remove every demo row and what hangs off it, in one transaction (manager only).
    Returns the order and visit ids, so the caller can remove their photos from storage. */
create function public.purge_demo() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c uuid[]; r uuid[]; q uuid[]; o uuid[]; a uuid[]; d uuid[]; m uuid[]; s uuid[];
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
    else dc.last end, 0)
  where dc.kind in ('C', 'DV');

  return jsonb_build_object('clients', n_clients, 'orders', n_orders, 'order_ids', to_jsonb(o), 'visit_ids', to_jsonb(a),
                            'materials', cardinality(m), 'suppliers', cardinality(s));
end $$;

revoke all on function public.mark_demo(uuid[], uuid[], uuid[]) from public, anon;
revoke all on function public.demo_state() from public, anon;
revoke all on function public.purge_demo() from public, anon;
grant execute on function public.mark_demo(uuid[], uuid[], uuid[]) to authenticated;
grant execute on function public.demo_state() to authenticated;
grant execute on function public.purge_demo() to authenticated;
