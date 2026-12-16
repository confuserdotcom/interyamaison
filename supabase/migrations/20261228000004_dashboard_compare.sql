-- The dashboard compares money to collect and late orders with the period before, and gives the
-- median first reply (CON-240). Three new fields; everything else is as before. The app shows no
-- change until they are there, so this can reach the live database after the code.
-- Remote databases need the owner's yes.

create or replace function public.dashboard(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $function$
declare
  tz constant text := 'Africa/Casablanca';
  t0 timestamptz;
  t1 timestamptz;
  today date := (now() at time zone tz)::date;
  span integer;
  bucket text;
  r jsonb := '{}';
  -- the last day the period has seen: its end, or today while it runs
  d_end date;
  te timestamptz;
begin
  if not public.can('reports.read') then raise exception 'manager_only' using errcode = 'P0001'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 3660 then
    raise exception 'bad_period' using errcode = 'P0001';
  end if;
  t0 := p_from::timestamp at time zone tz;
  t1 := (p_to + 1)::timestamp at time zone tz;
  span := p_to - p_from + 1;
  d_end := least(p_to, today);
  te := (d_end + 1)::timestamp at time zone tz;
  bucket := case when span <= 31 then 'day' when span <= 190 then 'week' else 'month' end;

  -- money ---------------------------------------------------------------------------------
  r := r || jsonb_build_object('money', (
    select jsonb_build_object(
      'quoted_c', (select coalesce(sum(q.total_c), 0) from public.quotes q
                    where q.sent_at >= t0 and q.sent_at < t1 and q.status <> 'superseded'),
      'quotes', (select count(*) from public.quotes q
                  where q.sent_at >= t0 and q.sent_at < t1 and q.status <> 'superseded'),
      'confirmed_c', (select coalesce(sum(o.agreed_c), 0) from public.orders o
                       where o.created_at >= t0 and o.created_at < t1 and o.status <> 'cancelled'),
      'orders', (select count(*) from public.orders o
                  where o.created_at >= t0 and o.created_at < t1 and o.status <> 'cancelled'),
      'received_c', (select coalesce(sum(case when p.kind = 'refund' then -p.amount_c else p.amount_c end), 0)
                       from public.payments p
                      where p.voided_at is null and p.state = 'received' and p.received_on between p_from and p_to),
      -- now, whatever the period: cash a courier still holds, and what open orders still owe
      'held_c', (select coalesce(sum(p.amount_c), 0) from public.payments p
                  where p.voided_at is null and p.state = 'held_by_courier' and p.kind <> 'refund'),
      'to_collect_c', (select coalesce(sum(greatest(o.agreed_c - m.paid_c - m.held_c, 0)), 0)
                         from public.orders o cross join lateral public.order_money(o.id) m
                        where o.status <> 'cancelled'),
      -- the same, as it stood at the end of the period (CON-240), so two periods can be compared.
      -- Worked out from order dates, cancellations and payment days. Not knowable: a price changed
      -- later (today's agreed price is used) and when a courier passed cash on (it counts from the
      -- day it was received, as today's figure does).
      'to_collect_end_c', (select coalesce(sum(greatest(o.agreed_c - coalesce(pd.c, 0), 0)), 0)
                             from public.orders o
                             left join lateral (select sum(case when p.kind = 'refund' then -p.amount_c else p.amount_c end) as c
                                                  from public.payments p
                                                 where p.order_id = o.id and p.received_on <= d_end
                                                   and (p.voided_at is null or p.voided_at >= te)) pd on true
                            where o.created_at < te and (o.cancelled_at is null or o.cancelled_at >= te)),
      'by_method', (select coalesce(jsonb_agg(jsonb_build_object('method', x.method, 'c', x.c) order by x.c desc), '[]')
                      from (select p.method::text as method,
                                   sum(case when p.kind = 'refund' then -p.amount_c else p.amount_c end) as c
                              from public.payments p
                             where p.voided_at is null and p.state = 'received' and p.received_on between p_from and p_to
                             group by p.method) x)
    )));

  -- funnel: requests that came in during the period, and how far each one went -----------------
  r := r || jsonb_build_object('funnel', (
    select jsonb_build_object(
      'requests', count(*),
      'configurator', count(*) filter (where q.source = 'configurator'),
      'replied', count(*) filter (where q.first_reply_at is not null),
      'quoted', count(*) filter (where exists (select 1 from public.quotes x where x.request_id = q.id and x.sent_at is not null)),
      'ordered', count(*) filter (where exists (select 1 from public.orders o where o.request_id = q.id and o.status <> 'cancelled')),
      'delivered', count(*) filter (where exists (select 1 from public.orders o where o.request_id = q.id and o.status in ('delivered', 'done')))
    )
    from public.requests q
   where q.created_at >= t0 and q.created_at < t1 and q.status <> 'spam' and q.duplicate_of is null));

  -- speed --------------------------------------------------------------------------------------
  r := r || jsonb_build_object('speed', jsonb_build_object(
    'reply_h', (select round(avg(extract(epoch from q.first_reply_at - q.created_at)) / 3600, 1)
                  from public.requests q
                 where q.created_at >= t0 and q.created_at < t1 and q.first_reply_at is not null and q.status <> 'spam'),
    'reply_24h', (select count(*) filter (where q.first_reply_at - q.created_at <= interval '24 hours')
                    from public.requests q
                   where q.created_at >= t0 and q.created_at < t1 and q.first_reply_at is not null and q.status <> 'spam'),
    'replied', (select count(*) from public.requests q
                 where q.created_at >= t0 and q.created_at < t1 and q.first_reply_at is not null and q.status <> 'spam'),
    -- the median: one very late reply does not move it (CON-240)
    'reply_med_h', (select round((percentile_cont(0.5) within group (order by extract(epoch from q.first_reply_at - q.created_at)) / 3600)::numeric, 1)
                      from public.requests q
                     where q.created_at >= t0 and q.created_at < t1 and q.first_reply_at is not null and q.status <> 'spam'),
    'quote_d', (select round(avg(extract(epoch from f.sent - q.created_at)) / 86400, 1)
                  from public.requests q
                  cross join lateral (select min(x.sent_at) as sent from public.quotes x where x.request_id = q.id) f
                 where q.created_at >= t0 and q.created_at < t1 and f.sent is not null),
    'delivery_d', (select round(avg(extract(epoch from d.at - o.created_at)) / 86400, 1)
                     from public.orders o
                     cross join lateral (select min(x.delivered_at) as at from public.deliveries x
                                          where x.order_id = o.id and x.status = 'delivered') d
                    where d.at >= t0 and d.at < t1),
    -- how many were late at the end of the period (CON-240): promised before that day, not cancelled
    -- and not delivered by then. Not knowable: a promised date changed later (today's is used), and
    -- when an order marked delivered by hand, with no delivery, reached the client: those are left out.
    'late_end', (select count(*) from public.orders o
                  where o.due_on < d_end and o.created_at < te and (o.cancelled_at is null or o.cancelled_at >= te)
                    and not exists (select 1 from public.deliveries x where x.order_id = o.id and x.status = 'delivered' and x.delivered_at < te)
                    and not (o.status in ('delivered', 'done')
                             and not exists (select 1 from public.deliveries x where x.order_id = o.id and x.status = 'delivered'))),
    'late', (select coalesce(jsonb_agg(jsonb_build_object('number', o.number, 'client', c.name, 'due_on', o.due_on, 'status', o.status)
                                       order by o.due_on), '[]')
               from public.orders o join public.clients c on c.id = o.client_id
              where o.due_on < today and o.status in ('confirmed', 'in_production', 'ready', 'out_for_delivery', 'on_hold'))
  ));

  -- what sells: the configurator designs in orders taken in the period, and those asked for -------
  r := r || jsonb_build_object('sells', (
    with sold as (
      select i.design -> 'spec' as s, i.qty * greatest(coalesce((i.design -> 'spec' ->> 'qty')::integer, 1), 1) as n
        from public.order_items i join public.orders o on o.id = i.order_id
       where o.created_at >= t0 and o.created_at < t1 and o.status <> 'cancelled'
         and i.kind = 'item' and jsonb_typeof(i.design -> 'spec') = 'object'
    ), asked as (
      select q.design -> 'spec' as s, greatest(coalesce((q.design -> 'spec' ->> 'qty')::integer, 1), 1) as n
        from public.requests q
       where q.created_at >= t0 and q.created_at < t1 and q.status <> 'spam'
         and jsonb_typeof(q.design -> 'spec') = 'object'
    ), facts as (
      select 'sold' as basis, k.dim, k.val, s.n from sold s
       cross join lateral (values
         ('shape', s.s ->> 'shape'), ('frame', s.s ->> 'frame'), ('glass', s.s ->> 'glass'),
         ('led', s.s ->> 'led'),
         ('size', case
            when greatest((s.s ->> 'width')::numeric, (s.s ->> 'height')::numeric) < 60 then 'lt60'
            when greatest((s.s ->> 'width')::numeric, (s.s ->> 'height')::numeric) < 90 then '60-90'
            when greatest((s.s ->> 'width')::numeric, (s.s ->> 'height')::numeric) < 120 then '90-120'
            when greatest((s.s ->> 'width')::numeric, (s.s ->> 'height')::numeric) < 160 then '120-160'
            else 'ge160' end),
         ('option', case when (s.s ->> 'bevel')::boolean then 'bevel' end),
         ('option', case when (s.s ->> 'antifog')::boolean then 'antifog' end),
         ('option', case when coalesce(s.s ->> 'led', 'none') <> 'none' then 'led' end)) k(dim, val)
      union all
      select 'asked', k.dim, k.val, a.n from asked a
       cross join lateral (values
         ('shape', a.s ->> 'shape'), ('frame', a.s ->> 'frame'), ('glass', a.s ->> 'glass'),
         ('led', a.s ->> 'led'),
         ('size', case
            when greatest((a.s ->> 'width')::numeric, (a.s ->> 'height')::numeric) < 60 then 'lt60'
            when greatest((a.s ->> 'width')::numeric, (a.s ->> 'height')::numeric) < 90 then '60-90'
            when greatest((a.s ->> 'width')::numeric, (a.s ->> 'height')::numeric) < 120 then '90-120'
            when greatest((a.s ->> 'width')::numeric, (a.s ->> 'height')::numeric) < 160 then '120-160'
            else 'ge160' end),
         ('option', case when (a.s ->> 'bevel')::boolean then 'bevel' end),
         ('option', case when (a.s ->> 'antifog')::boolean then 'antifog' end),
         ('option', case when coalesce(a.s ->> 'led', 'none') <> 'none' then 'led' end)) k(dim, val)
    ), totals as (
      select f.dim, f.val, sum(f.n) filter (where f.basis = 'sold') as sold, sum(f.n) filter (where f.basis = 'asked') as asked
        from facts f where f.val is not null
       group by f.dim, f.val
    )
    select jsonb_build_object(
      'items', coalesce((select jsonb_agg(jsonb_build_object('dim', t.dim, 'key', t.val, 'sold', coalesce(t.sold, 0), 'asked', coalesce(t.asked, 0))
                                          order by t.dim, coalesce(t.sold, 0) desc, coalesce(t.asked, 0) desc, t.val)
                           from totals t), '[]'),
      'clients', (select coalesce(jsonb_agg(jsonb_build_object('kind', x.kind, 'orders', x.n, 'c', x.c) order by x.kind), '[]')
                    from (select c.kind::text as kind, count(*) as n, sum(o.agreed_c) as c
                            from public.orders o join public.clients c on c.id = o.client_id
                           where o.created_at >= t0 and o.created_at < t1 and o.status <> 'cancelled'
                           group by c.kind) x),
      'cities', (select coalesce(jsonb_agg(jsonb_build_object('city', x.city, 'orders', x.n, 'c', x.c) order by x.city), '[]')
                   from (select case when lower(btrim(coalesce(q.city, c.city, ''))) = 'oujda' then 'oujda'
                                     when btrim(coalesce(q.city, c.city, '')) = '' then 'unknown'
                                     else 'other' end as city,
                                count(*) as n, sum(o.agreed_c) as c
                           from public.orders o join public.clients c on c.id = o.client_id
                           left join public.requests q on q.id = o.request_id
                          where o.created_at >= t0 and o.created_at < t1 and o.status <> 'cancelled'
                          group by 1) x)
    )));

  -- where requests come from --------------------------------------------------------------------
  r := r || jsonb_build_object('sources', (
    select coalesce(jsonb_agg(jsonb_build_object('source', x.source, 'requests', x.n, 'ordered', x.ordered) order by x.n desc, x.source), '[]')
      from (select q.source::text as source, count(*) as n,
                   count(*) filter (where exists (select 1 from public.orders o where o.request_id = q.id and o.status <> 'cancelled')) as ordered
              from public.requests q
             where q.created_at >= t0 and q.created_at < t1 and q.status <> 'spam' and q.duplicate_of is null
             group by q.source) x));

  -- staff: who answered, and how fast they gave the first answer ---------------------------------
  r := r || jsonb_build_object('staff', (
    with firsts as (
      select distinct on (e.request_id) e.request_id, e.actor, e.at, q.created_at
        from public.request_events e join public.requests q on q.id = e.request_id
       where e.kind in ('whatsapp', 'call', 'email')
       order by e.request_id, e.at
    )
    select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.full_name, 'role', x.role, 'replies', x.replies,
                                                 'requests', x.requests, 'first', x.first, 'reply_h', x.reply_h)
                              order by x.replies desc, x.full_name), '[]')
      from (select p.id, p.full_name, p.role::text as role,
                   (select count(*) from public.request_events e
                     where e.actor = p.id and e.kind in ('whatsapp', 'call', 'email') and e.at >= t0 and e.at < t1) as replies,
                   (select count(distinct e.request_id) from public.request_events e
                     where e.actor = p.id and e.kind in ('whatsapp', 'call', 'email') and e.at >= t0 and e.at < t1) as requests,
                   (select count(*) from firsts f where f.actor = p.id and f.at >= t0 and f.at < t1) as first,
                   (select round(avg(extract(epoch from f.at - f.created_at)) / 3600, 1)
                      from firsts f where f.actor = p.id and f.at >= t0 and f.at < t1) as reply_h
              from public.profiles p
             where p.active) x
     where x.replies > 0 or x.first > 0));

  -- stock: below minimum now; material cost and margin of the orders taken in the period ---------
  r := r || jsonb_build_object('stock', (
    select jsonb_build_object(
      'low', (select coalesce(jsonb_agg(jsonb_build_object('name', l.name, 'available', l.available, 'min', l.min_qty, 'unit', l.unit)
                                        order by l.name), '[]')
                from public.material_list l where l.low),
      'sales_c', coalesce(sum(o.agreed_c), 0),
      'cost_c', coalesce(sum(c.cost_c), 0),
      'unpriced', coalesce(sum(c.missing), 0),
      'costed', count(*) filter (where c.cost_c > 0),
      'orders', count(o.id)
    )
      from public.orders o
      cross join lateral (
        select coalesce(sum(round(rv.qty * coalesce(rv.cost_c, m.cost_c)))::bigint, 0) as cost_c,
               count(*) filter (where coalesce(rv.cost_c, m.cost_c) = 0)::integer as missing
          from public.reservations rv join public.materials m on m.id = rv.material_id
         where rv.order_id = o.id and rv.state in ('reserved', 'used')) c
     where o.created_at >= t0 and o.created_at < t1 and o.status <> 'cancelled'));

  -- over time: requests in, orders taken, money received -----------------------------------------
  r := r || jsonb_build_object('bucket', bucket, 'series', (
    with b as (
      select g::date as d
        from generate_series(date_trunc(bucket, p_from::timestamp), p_to::timestamp, ('1 ' || bucket)::interval) g
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'from', b.d,
             'requests', (select count(*) from public.requests q
                           where q.status <> 'spam' and q.duplicate_of is null
                             and (q.created_at at time zone tz)::date >= greatest(b.d, p_from)
                             and (q.created_at at time zone tz)::date < (b.d + ('1 ' || bucket)::interval)::date
                             and (q.created_at at time zone tz)::date <= p_to),
             'orders', (select count(*) from public.orders o
                         where o.status <> 'cancelled'
                           and (o.created_at at time zone tz)::date >= greatest(b.d, p_from)
                           and (o.created_at at time zone tz)::date < (b.d + ('1 ' || bucket)::interval)::date
                           and (o.created_at at time zone tz)::date <= p_to),
             'received_c', (select coalesce(sum(case when p.kind = 'refund' then -p.amount_c else p.amount_c end), 0)
                              from public.payments p
                             where p.voided_at is null and p.state = 'received'
                               and p.received_on >= greatest(b.d, p_from)
                               and p.received_on < (b.d + ('1 ' || bucket)::interval)::date
                               and p.received_on <= p_to)
           ) order by b.d), '[]')
      from b));

  r := r || jsonb_build_object(
    'from', p_from, 'to', p_to, 'today', today,
    'demo', exists (select 1 from public.clients c where c.demo));
  return r;
end $function$;
