-- CON-310 step 5: a demo that ends by itself, and cannot leave anything behind.
--
-- The owner loads a week of practice work (Réglages, Démo), says when the demo ends, and at that
-- time every demo row goes, with its history and photos: the next real request, quote or order
-- number follows the last real one. "Terminer la démo" ends it at once.
--
-- The removal was four layers, one per feature that came after it (purchases, reviews, gallery),
-- each checking that a manager with the two-step code called it. Two later tables were missing:
-- an after-sales case or an invoice on a demo order blocked the whole removal ("on delete
-- restrict"). Here it becomes one function with every table, called by two doors: a manager, and
-- the scheduler once the end has passed. Nothing impersonates anyone.
--
-- An invoice uses a legal number that must never have a gap, and a card link takes real money:
-- neither may be made for a demo order. E-mails need nothing: demo addresses end in .example,
-- which can never be delivered, and the automations already skip demo clients.

create table public.demo_run (
  id smallint primary key default 1 check (id = 1),
  loaded_at timestamptz not null default now(),
  ends_at timestamptz not null,
  set_by uuid references public.profiles (id) on delete set null
);
comment on table public.demo_run is 'When the loaded demo ends (CON-310). One row while a demo with an end is loaded; removed with the demo.';
alter table public.demo_run enable row level security;
create policy "the team reads when the demo ends" on public.demo_run for select to authenticated using (public.is_team());
revoke all on public.demo_run from anon, authenticated;
grant select on public.demo_run to authenticated;

-- every demo row and what hangs off it, in one transaction; no permission check of its own:
-- only the two functions below call it
create function public.demo_purge_rows() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c uuid[]; r uuid[]; q uuid[]; o uuid[]; a uuid[]; d uuid[]; m uuid[]; s uuid[]; p uuid[];
  n_orders integer; n_clients integer;
  k uuid[]; rv uuid[]; g uuid[];
begin
  if exists (select 1 from public.invoices i join public.orders o on o.id = i.order_id join public.clients c on c.id = o.client_id where c.demo) then
    -- made before invoices refused demo orders: a legal number, never removed by a script
    raise exception 'demo_invoiced' using errcode = 'P0001', hint = 'A demo order has an invoice: cancel it with a credit note, then end the demo.';
  end if;

  -- after-sales cases, reviews and gallery photos on demo orders (their files sit in the order's folder)
  select coalesce(array_agg(k0.id), '{}') into k from public.aftersales_cases k0
    join public.orders o on o.id = k0.order_id join public.clients c on c.id = o.client_id where c.demo;
  delete from public.aftersales_cases where id = any(k);
  delete from public.activity where table_name = 'aftersales_cases' and row_id = any(select x::text from unnest(k) x);
  select coalesce(array_agg(r0.id), '{}') into rv from public.reviews r0 join public.clients c on c.id = r0.client_id where c.demo;
  delete from public.reviews where id = any(rv);
  delete from public.activity where table_name = 'reviews' and row_id = any(select x::text from unnest(rv) x);
  select coalesce(array_agg(g0.id), '{}') into g from public.gallery_photos g0
    join public.orders o on o.id = g0.order_id join public.clients c on c.id = o.client_id where c.demo;
  delete from public.gallery_photos where id = any(g);
  delete from public.activity where table_name = 'gallery_photos' and row_id = any(select x::text from unnest(g) x);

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


  delete from public.demo_run where true;
  return jsonb_build_object('clients', n_clients, 'orders', n_orders, 'order_ids', to_jsonb(o), 'visit_ids', to_jsonb(a),
                            'materials', cardinality(m), 'suppliers', cardinality(s));
end $$;
revoke all on function public.demo_purge_rows() from public, anon, authenticated;

-- the old layers go; the manager's door keeps its name, so the admin's call does not change
drop function public.purge_demo();
drop function public.purge_demo_reviews();
drop function public.purge_demo_core();

create function public.purge_demo() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;
  return public.demo_purge_rows();
end $$;
revoke all on function public.purge_demo() from public, anon;
grant execute on function public.purge_demo() to authenticated;

-- when the demo ends: from ten minutes to thirty days ahead, and only while a demo is loaded
create function public.set_demo_end(p_ends_at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.clients where demo) then raise exception 'no_demo' using errcode = 'P0001'; end if;
  if p_ends_at < now() + interval '10 minutes' or p_ends_at > now() + interval '30 days' then
    raise exception 'demo_end_range' using errcode = 'P0001';
  end if;
  insert into public.demo_run (id, ends_at, set_by) values (1, p_ends_at, auth.uid())
    on conflict (id) do update set ends_at = excluded.ends_at, set_by = excluded.set_by;
end $$;
revoke all on function public.set_demo_end(timestamptz) from public, anon;
grant execute on function public.set_demo_end(timestamptz) to authenticated;

-- the scheduler's door: removes the demo once its end has passed, else nothing (null)
create function public.end_expired_demo() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.demo_run where ends_at <= now()) then return null; end if;
  return public.demo_purge_rows();
end $$;
revoke all on function public.end_expired_demo() from public, anon, authenticated;
grant execute on function public.end_expired_demo() to service_role;

-- no invoice and no card link for a demo order
create function public.refuse_demo_order() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.orders o join public.clients c on c.id = o.client_id where o.id = new.order_id and c.demo) then
    raise exception 'demo_order' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger invoices_not_for_demo before insert on public.invoices for each row execute function public.refuse_demo_order();
create trigger payment_links_not_for_demo before insert on public.payment_links for each row execute function public.refuse_demo_order();
