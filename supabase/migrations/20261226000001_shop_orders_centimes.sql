-- Web orders keep their money in centimes, like the atelier (CON-210, ADR 0022, audit decision 6).
--
-- Before: shop_orders held subtotal, delivery, total, deposit and paid in whole dirhams (integer),
-- while orders, payments and payment_links hold centimes (bigint, `_c`). Every place where the two
-- met multiplied or divided by 100 by hand.
--
-- This is the expand step: the five `_c` columns are added and filled, a trigger keeps the old and
-- the new columns in step while both exist (so the site deployed before this change keeps working
-- during a deploy or after a rollback), and every database function moves to the `_c` columns.
-- The old columns, the trigger and the whole-dirham checks go in the contract step, a later
-- migration, once no deployed code reads the old columns.

-- 1. the new columns, filled from the old ones ---------------------------------------------------
alter table public.shop_orders
  add column subtotal_c bigint,
  add column delivery_c bigint,
  add column total_c bigint,
  add column deposit_c bigint,
  add column paid_c bigint;

-- the fill is not an edit: no new version (an open admin page would be told it is stale) and no
-- activity row per order
alter table public.shop_orders disable trigger shop_orders_version, disable trigger shop_orders_activity;
update public.shop_orders set
  subtotal_c = subtotal::bigint * 100,
  delivery_c = delivery::bigint * 100,
  total_c = total::bigint * 100,
  deposit_c = deposit::bigint * 100,
  paid_c = paid::bigint * 100;
alter table public.shop_orders enable trigger shop_orders_version, enable trigger shop_orders_activity;

alter table public.shop_orders
  alter column subtotal_c set not null,
  alter column delivery_c set not null,
  alter column total_c set not null,
  alter column deposit_c set not null,
  alter column paid_c set not null,
  -- the trigger below fills an amount nobody wrote; a default on either side would look like a
  -- written value and disagree with the other side
  alter column deposit drop default,
  alter column paid drop default,
  -- the trigger always fills the old columns from the new ones, so code written after this change
  -- need not write them (and the generated types do not ask it to)
  alter column subtotal drop not null,
  alter column delivery drop not null,
  alter column total drop not null,
  alter column deposit drop not null,
  alter column paid drop not null;

comment on column public.shop_orders.total_c is 'Order total in centimes (CON-210). The dirham column `total` is kept in step until the contract step drops it.';

-- 2. the old and the new columns stay in step ----------------------------------------------------
-- Given one amount's old (dirhams) and new (centimes) values before and after the write, the
-- centimes to keep. Whichever side was written wins; both written and disagreeing is refused.
create function public.shop_money_pick(p_name text, p_insert boolean, p_was integer, p_was_c bigint,
                                       p_now integer, p_now_c bigint, p_default_c bigint)
returns bigint
language plpgsql immutable set search_path = '' as $$
declare
  moved boolean := case when p_insert then p_now is not null else p_now is distinct from p_was end;
  moved_c boolean := case when p_insert then p_now_c is not null else p_now_c is distinct from p_was_c end;
  v bigint;
begin
  if moved and moved_c then
    if p_now_c is distinct from p_now::bigint * 100 then
      raise exception 'money_disagrees' using errcode = 'P0001',
        detail = format('%s=%s, %s_c=%s', p_name, p_now, p_name, p_now_c);
    end if;
    v := p_now_c;
  elsif moved_c then v := p_now_c;
  elsif moved then v := p_now::bigint * 100;
  elsif p_insert then v := p_default_c;
  else v := p_now_c;
  end if;
  -- the dirham column cannot hold centimes, and code from before CON-210 may still read it
  if v % 100 <> 0 then
    raise exception 'centimes_not_yet' using errcode = 'P0001', detail = format('%s_c=%s', p_name, v);
  end if;
  return v;
end $$;
revoke execute on function public.shop_money_pick(text, boolean, integer, bigint, integer, bigint, bigint) from public, anon, authenticated;

-- security definer: staff (authenticated) update orders, and shop_money_pick is not theirs to call
create function public.shop_orders_money_sync() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ins boolean := tg_op = 'INSERT';
begin
  -- on insert OLD is null and shop_money_pick does not read the `was` values
  new.subtotal_c := public.shop_money_pick('subtotal', ins, old.subtotal, old.subtotal_c, new.subtotal, new.subtotal_c, null);
  new.delivery_c := public.shop_money_pick('delivery', ins, old.delivery, old.delivery_c, new.delivery, new.delivery_c, null);
  new.total_c := public.shop_money_pick('total', ins, old.total, old.total_c, new.total, new.total_c, null);
  new.deposit_c := public.shop_money_pick('deposit', ins, old.deposit, old.deposit_c, new.deposit, new.deposit_c, 0);
  new.paid_c := public.shop_money_pick('paid', ins, old.paid, old.paid_c, new.paid, new.paid_c, 0);
  new.subtotal := (new.subtotal_c / 100)::integer;
  new.delivery := (new.delivery_c / 100)::integer;
  new.total := (new.total_c / 100)::integer;
  new.deposit := (new.deposit_c / 100)::integer;
  new.paid := (new.paid_c / 100)::integer;
  return new;
end $$;
revoke execute on function public.shop_orders_money_sync() from public, anon, authenticated;
create trigger shop_orders_money_sync before insert or update on public.shop_orders
  for each row execute function public.shop_orders_money_sync();

-- 3. the ledger moves paid_c ---------------------------------------------------------------------
create or replace function public.payments_shop_paid() returns trigger
language plpgsql security definer set search_path = '' as $$
declare delta bigint := 0;
begin
  if new.shop_order_id is null then return new; end if;
  if tg_op = 'INSERT' and new.voided_at is null then
    delta := case when new.kind = 'refund' then -new.amount_c else new.amount_c end;
  elsif tg_op = 'UPDATE' and old.voided_at is null and new.voided_at is not null then
    delta := case when new.kind = 'refund' then new.amount_c else -new.amount_c end;
  end if;
  if delta <> 0 then
    update public.shop_orders set paid_c = paid_c + delta where id = new.shop_order_id;
  end if;
  return new;
end $$;

create or replace function public.shop_after_payment(p_shop uuid) returns void
language sql security definer set search_path = '' as $$
  update public.shop_orders set
    payment_status = case when paid_c >= total_c then 'paid' when paid_c > 0 then 'deposit_paid' else 'unpaid' end::public.shop_payment_status,
    status = case when status in ('new', 'confirmed') and paid_c >= deposit_c and paid_c > 0 then 'deposit_paid'::public.shop_order_status else status end
  where id = p_shop
$$;

-- 4. the card callback and staff payments compare centimes with centimes --------------------------
create or replace function public.record_shop_cmi_payment(p_ref text, p_amount_c bigint, p_external_id text) returns text
language plpgsql security definer set search_path = '' as $$
declare o public.shop_orders; atelier uuid; pid uuid; k public.pay_kind;
begin
  if nullif(btrim(coalesce(p_external_id, '')), '') is null then raise exception 'bad_external_id' using errcode = 'P0001'; end if;
  select * into o from public.shop_orders where ref = p_ref for update;
  if o.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  -- CMI calls again for a transaction it already sent: taken once, counted once
  if exists (select 1 from public.integration_events where service = 'cmi' and external_id = p_external_id and ok) then
    return 'already';
  end if;
  -- refusing keeps the pre-authorisation uncaptured, so a cancelled order takes no money
  if o.status = 'cancelled' then raise exception 'cancelled' using errcode = 'P0001'; end if;
  -- web orders are whole dirhams until the contract step of CON-210: a call with centimes is not one we asked for
  if p_amount_c is null or p_amount_c <= 0 or p_amount_c % 100 <> 0 then
    raise exception 'bad_amount' using errcode = 'P0001', detail = coalesce(p_amount_c::text, '');
  end if;
  if p_amount_c > o.total_c - o.paid_c then
    raise exception 'over_left' using errcode = 'P0001', detail = (o.total_c - o.paid_c)::text;
  end if;
  insert into public.integration_events (service, direction, kind, ok, external_id, detail)
  values ('cmi', 'in', 'payment', true, p_external_id,
          jsonb_build_object('shop', '1', 'oid', p_ref, 'amount_c', p_amount_c::text));
  -- already an atelier order: the money lands there too, in the same row
  select id into atelier from public.orders where shop_order_id = o.id;
  k := case when o.paid_c < o.deposit_c then 'deposit' else 'balance' end;
  insert into public.payments (order_id, shop_order_id, kind, method, amount_c, received_on, state, external_id, created_by)
  values (atelier, o.id, k, 'cmi', p_amount_c, public.today_local(), 'received', p_external_id, null)
  returning id into pid;
  if atelier is not null then
    insert into public.order_events (order_id, kind, actor, meta)
    values (atelier, 'payment', null, jsonb_build_object('payment', pid, 'kind', k, 'method', 'cmi', 'amount_c', p_amount_c, 'state', 'received',
                                               'web', true, 'oid', p_ref));
  end if;
  perform public.shop_after_payment(o.id);
  return 'recorded';
end $$;

create or replace function public.record_shop_payment(p_ref text, p_method public.pay_method, p_amount_c bigint, p_on date, p_note text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare o public.shop_orders; pid uuid;
begin
  perform public.check_can('payments.write');
  if p_method = 'cmi' then raise exception 'bad_method' using errcode = 'P0001'; end if;
  if p_amount_c is null or p_amount_c <= 0 or p_amount_c % 100 <> 0 then raise exception 'bad_amount' using errcode = 'P0001'; end if;
  if p_on is null or p_on > public.today_local() + 1 then raise exception 'future_date' using errcode = 'P0001'; end if;
  select * into o from public.shop_orders where ref = p_ref for update;
  if o.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if o.status = 'cancelled' then raise exception 'order_cancelled' using errcode = 'P0001'; end if;
  -- once converted, the atelier order is where money is recorded
  if exists (select 1 from public.orders where shop_order_id = o.id) then raise exception 'converted' using errcode = 'P0001'; end if;
  if p_amount_c > o.total_c - o.paid_c then
    raise exception 'over_left' using errcode = 'P0001', detail = (o.total_c - o.paid_c)::text;
  end if;
  -- the money is in the atelier's hands when staff record it, cash on delivery included
  insert into public.payments (shop_order_id, kind, method, amount_c, received_on, state, note)
  values (o.id, case when o.paid_c < o.deposit_c then 'deposit' else 'balance' end::public.pay_kind,
          p_method, p_amount_c, p_on, 'received', left(nullif(btrim(coalesce(p_note, '')), ''), 500))
  returning id into pid;
  perform public.shop_after_payment(o.id);
  return pid;
end $$;

-- 5. the daily check returns centimes on both sides (the return type changes: drop, then create) ----
drop function public.shop_cmi_short();
create function public.shop_cmi_short() returns table (ref text, paid_c bigint, card_c bigint)
language sql stable security definer set search_path = '' as $$
  select o.ref, o.paid_c, c.card_c
    from public.shop_orders o
    join (select e.detail->>'oid' as oid, sum((e.detail->>'amount_c')::bigint) as card_c
            from public.integration_events e
           where e.service = 'cmi' and e.ok and e.detail->>'shop' = '1' and e.detail->>'amount_c' ~ '^[0-9]+$'
           group by 1) c on c.oid = o.ref
   where o.paid_c < c.card_c
$$;
revoke execute on function public.shop_cmi_short() from public, anon, authenticated;
grant execute on function public.shop_cmi_short() to service_role;

create or replace function public.shop_unrecorded_c(p_shop uuid) returns bigint
language sql stable set search_path = '' as $$
  select greatest(so.paid_c - coalesce((
           select sum(case when p.kind = 'refund' then -p.amount_c else p.amount_c end)
             from public.payments p where p.shop_order_id = so.id and p.voided_at is null), 0), 0)
    from public.shop_orders so where so.id = p_shop
$$;

-- 6. converting a web order reads centimes -----------------------------------------------------------
-- The lines (`unit`, `was` in shop_orders.lines) stay whole dirhams: they are the cart as the shop
-- priced it (priceFor works in dirhams), so they are still multiplied by 100 here.
create or replace function public.convert_shop_order(p_ref text, p_version integer, p_phone text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  so public.shop_orders;
  v_client uuid;
  v_email text;
  v_lines_c bigint;
  o public.orders;
begin
  perform public.check_can('sales.write');

  select * into so from public.shop_orders where ref = p_ref for update;
  if so.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;

  -- already converted: the same atelier order, whatever the page's version
  select * into o from public.orders where shop_order_id = so.id;
  if o.id is not null then return o.number; end if;

  if so.version <> p_version then raise exception 'stale' using errcode = 'P0001'; end if;
  if so.status = 'cancelled' then raise exception 'cancelled' using errcode = 'P0001'; end if;

  -- the stored lines must add up to the stored total, or a person must look first
  select coalesce(sum((l ->> 'qty')::bigint * (l ->> 'unit')::bigint), 0) * 100 into v_lines_c
    from jsonb_array_elements(so.lines) l;
  if jsonb_array_length(so.lines) = 0 or v_lines_c <> so.subtotal_c or so.subtotal_c + so.delivery_c <> so.total_c then
    raise exception 'totals_mismatch' using errcode = 'P0001';
  end if;

  -- the client: by phone, else by e-mail, else a new one (as submit_request does)
  v_email := lower(nullif(btrim(coalesce(so.email, '')), ''));
  if p_phone is not null then
    if p_phone !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'bad_phone' using errcode = '22023'; end if;
    insert into public.clients (name, phone, email, city, lang)
    values (so.customer_name, p_phone, v_email, so.city, so.lang)
    on conflict (phone) do nothing
    returning id into v_client;
    if v_client is null then
      select id into v_client from public.clients where phone = p_phone for update;
      update public.clients set email = v_email where id = v_client and email is null and v_email is not null;
    end if;
  elsif v_email is not null then
    select id into v_client from public.clients where lower(email) = v_email and phone is null
     order by created_at desc limit 1 for update;
    if v_client is null then
      insert into public.clients (name, email, city, lang) values (so.customer_name, v_email, so.city, so.lang)
      returning id into v_client;
    end if;
  else
    raise exception 'no_contact' using errcode = 'P0001';
  end if;

  insert into public.orders (number, client_id, agreed_c, deposit_c, note, shop_order_id)
  values (public.next_number('C'), v_client, so.total_c, least(so.deposit_c, so.total_c),
          left('Commande web ' || so.ref || '.' || coalesce(E'\n' || nullif(btrim(so.staff_note), ''), ''), 2000), so.id)
  returning * into o;

  -- one item per web line, then the delivery; the design keeps what the website knew about the piece
  insert into public.order_items (order_id, position, kind, label, detail, qty, unit_c, discount_c, design)
  select o.id, l.n::integer, 'item', left(l.v ->> 'title', 200),
         nullif(concat_ws(' · ', nullif(l.v ->> 'detail', ''),
                          case when (l.v ->> 'estimate')::boolean then 'estimation web : prix à confirmer' end), ''),
         (l.v ->> 'qty')::integer, greatest(coalesce((l.v ->> 'was')::bigint, 0), (l.v ->> 'unit')::bigint) * 100,
         (l.v ->> 'qty')::bigint * (greatest(coalesce((l.v ->> 'was')::bigint, 0), (l.v ->> 'unit')::bigint) - (l.v ->> 'unit')::bigint) * 100,
         nullif(jsonb_strip_nulls(jsonb_build_object(
           'shop_line', l.v ->> 'id', 'slug', l.v -> 'slug', 'variant', l.v -> 'variant', 'finish', l.v -> 'finish',
           'config', l.v -> 'config', 'upload', l.v -> 'upload', 'image', l.v -> 'image', 'promo', l.v -> 'promo')), '{}'::jsonb)
    from jsonb_array_elements(so.lines) with ordinality as l(v, n);
  if so.delivery_c > 0 then
    insert into public.order_items (order_id, position, kind, label, qty, unit_c)
    values (o.id, jsonb_array_length(so.lines) + 1, 'delivery', 'Livraison (' || so.zone || ')', 1, so.delivery_c);
  end if;

  update public.payments set order_id = o.id where shop_order_id = so.id and order_id is null;
  insert into public.order_events (order_id, kind, meta)
  values (o.id, 'created', jsonb_build_object('shop_order', so.ref, 'by', 'team', 'web_paid_c', so.paid_c,
          'web_unrecorded_c', public.shop_unrecorded_c(so.id)));
  return o.number;
end $$;

-- 7. promotion results in centimes (the return type changes: drop, then create) ----------------------
drop function public.promotion_results();
create function public.promotion_results()
returns table (promotion_id uuid, orders integer, pieces integer, sales_c bigint, discount_c bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.can('catalogue.write') or public.can('reports.read')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  -- the lines keep the cart's whole dirhams (`unit`, `promo.off`); the sums are turned into centimes
  return query
    select (l -> 'promo' ->> 'id')::uuid,
           count(distinct o.id)::integer,
           sum((l ->> 'qty')::numeric)::integer,
           round(sum((l ->> 'unit')::numeric * (l ->> 'qty')::numeric) * 100)::bigint,
           round(sum((l -> 'promo' ->> 'off')::numeric * (l ->> 'qty')::numeric) * 100)::bigint
    from public.shop_orders o
    cross join lateral jsonb_array_elements(case when jsonb_typeof(o.lines) = 'array' then o.lines else '[]'::jsonb end) l
    where o.status <> 'cancelled'
      and l -> 'promo' ->> 'id' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    group by 1;
end $$;
revoke all on function public.promotion_results() from public, anon;
grant execute on function public.promotion_results() to authenticated;
