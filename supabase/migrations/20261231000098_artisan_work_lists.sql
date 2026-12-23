-- The artisan sees the work and the deliveries, never the money (CON-435).
-- `production_board` and `delivery_list` read `orders`, which the artisan may not read, so both came
-- back empty. `orders` and `order_items` hold prices, so they stay closed: three functions hand out
-- the columns the two pages show and nothing else. The views, and what every other role reads
-- through them, do not change.

-- the same orders as `production_board`; `client_city` is for a ready order nobody planned yet
create function public.workshop_orders()
returns table (id uuid, number text, status public.order_status, due_on date, created_at timestamptz, version integer,
               client_name text, client_city text, steps_n integer, done_n integer, items_n integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_can('production.work');
  return query
    select o.id, o.number, o.status, o.due_on, o.created_at, o.version, c.name, c.city,
           (select count(*) from public.production_steps s where s.order_id = o.id)::integer,
           (select count(*) from public.production_steps s where s.order_id = o.id and s.done_at is not null)::integer,
           (select count(*) from public.order_items i where i.order_id = o.id and i.kind = 'item')::integer
      from public.orders o join public.clients c on c.id = o.client_id
     where o.status in ('confirmed', 'in_production', 'ready', 'on_hold');
end $$;

-- what those orders are made of: the words and the design's type, no quantity and no price
create function public.workshop_lines()
returns table (id uuid, order_id uuid, label text, shape text, spec_kind text, query text, config_type text, slug text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_can('production.work');
  return query
    select i.id, i.order_id, i.label, i.design -> 'spec' ->> 'shape', i.design -> 'spec' ->> 'kind', i.design ->> 'query',
           i.design -> 'config' ->> 'type', i.design ->> 'slug'
      from public.order_items i join public.orders o on o.id = i.order_id
     where i.kind = 'item' and o.status in ('confirmed', 'in_production', 'ready', 'on_hold');
end $$;

-- the same trips as `delivery_list`, without the fee and the cash to collect. The client's phone is
-- there while the delivery is still to make, and not afterwards.
create function public.workshop_deliveries()
returns table (id uuid, order_id uuid, number text, client_name text, client_phone text, mode public.delivery_mode,
               status public.delivery_status, planned_on date, slot text, city text, client_city text, driver_id uuid,
               install boolean, courier text, tracking text, tracking_url text, items_n integer, delivered_at timestamptz,
               created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_can('deliveries.read');
  return query
    select d.id, d.order_id, o.number, c.name, case when d.status in ('planned', 'out') then c.phone end, d.mode,
           d.status, d.planned_on, d.slot, d.city, c.city, d.driver_id, d.install, d.courier, d.tracking, d.tracking_url,
           (select count(*) from public.delivery_items x where x.delivery_id = d.id)::integer, d.delivered_at, d.created_at
      from public.deliveries d join public.orders o on o.id = d.order_id join public.clients c on c.id = o.client_id;
end $$;

revoke execute on function public.workshop_orders(), public.workshop_lines(), public.workshop_deliveries() from public, anon;
grant execute on function public.workshop_orders(), public.workshop_lines(), public.workshop_deliveries() to authenticated;

-- The table itself showed an artisan the fee, the cash to collect, the note and who signed. The team
-- keeps its own policies ("team reads deliveries", "team reads delivery items").
drop policy "artisan reads deliveries" on public.deliveries;
drop policy "artisan reads delivery_items" on public.delivery_items;

-- The clients' reviews, with their names and what they wrote before anything is published, were open to
-- every role. The page that shows them needs `sales.read`; now the table does too. That is everyone but
-- the artisan.
alter policy "team reads reviews" on public.reviews using ((select public.can('sales.read')));
