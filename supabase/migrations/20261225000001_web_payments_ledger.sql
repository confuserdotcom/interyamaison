-- Web payments are rows in the atelier payments ledger (CON-52, ADR 0020, audit decision 1).
--
-- Before: a web order's money was one number, shop_orders.paid, with no method, date or reference.
-- The dashboard reads `payments` only, so web card money was invisible there, and converting a web
-- order asked staff to type that money again in the atelier order.
--
-- Now every payment on a web order is a `payments` row with shop_order_id set. Converting the web
-- order links those rows to the atelier order (never copies them), so nothing is counted twice.
-- shop_orders.paid stays as the running total the shop pages read, but only the ledger moves it.

-- 1. the ledger accepts web orders ------------------------------------------------------------
alter table public.payments
  alter column order_id drop not null,
  add column shop_order_id uuid references public.shop_orders (id) on delete restrict,
  add constraint payments_has_order check (order_id is not null or shop_order_id is not null),
  -- web orders are whole dirhams until CON-210 moves them to centimes
  add constraint payments_shop_whole_dirhams check (shop_order_id is null or amount_c % 100 = 0);
create index payments_shop_order on public.payments (shop_order_id, created_at) where shop_order_id is not null;

-- 2. backfill, before the trigger exists (so `paid`, which already holds this money, is not raised
-- again): card payments CMI already sent, for web orders not yet converted. Converted orders are
-- left alone: staff may already have typed that money in the atelier order.
insert into public.payments (shop_order_id, kind, method, amount_c, received_on, state, note, external_id, created_by, created_at)
select so.id,
       case when sum((e.detail->>'amount_c')::bigint) over w - (e.detail->>'amount_c')::bigint < so.deposit::bigint * 100
            then 'deposit' else 'balance' end::public.pay_kind,
       'cmi', (e.detail->>'amount_c')::bigint, (e.at at time zone 'Africa/Casablanca')::date, 'received',
       'Carte en ligne (CMI), reprise du registre', e.external_id, null, e.at
  from public.integration_events e
  join public.shop_orders so on so.ref = e.detail->>'oid'
 where e.service = 'cmi' and e.ok and e.detail->>'shop' = '1' and e.detail->>'amount_c' ~ '^[0-9]+$'
   and (e.detail->>'amount_c')::bigint > 0 and (e.detail->>'amount_c')::bigint % 100 = 0
   and e.external_id is not null
   and not exists (select 1 from public.orders o where o.shop_order_id = so.id)
   and not exists (select 1 from public.payments p where p.external_id = e.external_id)
window w as (partition by so.id order by e.at, e.id);

-- 3. only the ledger moves shop_orders.paid ----------------------------------------------------
-- A new web row adds its amount; voiding it takes the amount back (a refund row the other way).
-- Same transaction as the row, and `paid = paid + x` is atomic under the row lock it takes.
create function public.payments_shop_paid() returns trigger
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
    update public.shop_orders set paid = paid + (delta / 100)::integer where id = new.shop_order_id;
  end if;
  return new;
end $$;
revoke execute on function public.payments_shop_paid() from public, anon, authenticated;
create trigger payments_shop_paid after insert or update of voided_at on public.payments
  for each row execute function public.payments_shop_paid();

-- staff record money through record_shop_payment, never by typing the total or the payment status
revoke update (paid, payment_status) on public.shop_orders from authenticated;

-- 4. what follows a payment on a web order: payment status, and the step moves forward only -----
create function public.shop_after_payment(p_shop uuid) returns void
language sql security definer set search_path = '' as $$
  update public.shop_orders set
    payment_status = case when paid >= total then 'paid' when paid > 0 then 'deposit_paid' else 'unpaid' end::public.shop_payment_status,
    status = case when status in ('new', 'confirmed') and paid >= deposit and paid > 0 then 'deposit_paid'::public.shop_order_status else status end
  where id = p_shop
$$;
revoke execute on function public.shop_after_payment(uuid) from public, anon, authenticated;

-- 5. the card callback writes a ledger row (replaces 20261223000001's version) ----------------
create or replace function public.record_shop_cmi_payment(p_ref text, p_amount_c bigint, p_external_id text) returns text
language plpgsql security definer set search_path = '' as $$
declare o public.shop_orders; amount integer; atelier uuid; pid uuid; k public.pay_kind;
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
  -- shop amounts are whole dirhams: a call with centimes is not one we asked for
  if p_amount_c is null or p_amount_c <= 0 or p_amount_c % 100 <> 0 then
    raise exception 'bad_amount' using errcode = 'P0001', detail = coalesce(p_amount_c::text, '');
  end if;
  amount := (p_amount_c / 100)::integer;
  if amount > o.total - o.paid then
    raise exception 'over_left' using errcode = 'P0001', detail = (o.total - o.paid)::text;
  end if;
  insert into public.integration_events (service, direction, kind, ok, external_id, detail)
  values ('cmi', 'in', 'payment', true, p_external_id,
          jsonb_build_object('shop', '1', 'oid', p_ref, 'amount_c', p_amount_c::text));
  -- already an atelier order: the money lands there too, in the same row
  select id into atelier from public.orders where shop_order_id = o.id;
  k := case when o.paid < o.deposit then 'deposit' else 'balance' end;
  insert into public.payments (order_id, shop_order_id, kind, method, amount_c, received_on, state, external_id, created_by)
  values (atelier, o.id, k,
          'cmi', p_amount_c, public.today_local(), 'received', p_external_id, null)
  returning id into pid;
  if atelier is not null then
    insert into public.order_events (order_id, kind, actor, meta)
    values (atelier, 'payment', null, jsonb_build_object('payment', pid, 'kind', k, 'method', 'cmi', 'amount_c', p_amount_c, 'state', 'received',
                                               'web', true, 'oid', p_ref));
  end if;
  perform public.shop_after_payment(o.id);
  return 'recorded';
end $$;

-- 6. staff record cash, transfer, cheque, terminal or cash on delivery on a web order -----------
create function public.record_shop_payment(p_ref text, p_method public.pay_method, p_amount_c bigint, p_on date, p_note text)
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
  if p_amount_c > (o.total - o.paid)::bigint * 100 then
    raise exception 'over_left' using errcode = 'P0001', detail = ((o.total - o.paid)::bigint * 100)::text;
  end if;
  -- the money is in the atelier's hands when staff record it, cash on delivery included
  insert into public.payments (shop_order_id, kind, method, amount_c, received_on, state, note)
  values (o.id, case when o.paid < o.deposit then 'deposit' else 'balance' end::public.pay_kind,
          p_method, p_amount_c, p_on, 'received', left(nullif(btrim(coalesce(p_note, '')), ''), 500))
  returning id into pid;
  perform public.shop_after_payment(o.id);
  return pid;
end $$;
revoke execute on function public.record_shop_payment(text, public.pay_method, bigint, date, text) from public, anon;
grant execute on function public.record_shop_payment(text, public.pay_method, bigint, date, text) to authenticated;

-- 7. void: a web row without an atelier order has no order event; the trigger lowers `paid` -----
create or replace function pg_temp.swap52(p_fn regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare src text := pg_get_functiondef(p_fn);
begin
  if position(p_old in src) = 0 then raise exception '%: text to replace not found', p_fn; end if;
  execute replace(src, p_old, p_new);
end $$;

select pg_temp.swap52('public.void_payment(uuid, text)',
  '  insert into public.order_events (order_id, kind, body, meta)
  values (p.order_id, ''payment_void'', btrim(p_reason), jsonb_build_object(''payment'', p.id, ''amount_c'', p.amount_c, ''kind'', p.kind));',
  '  if p.order_id is not null then
    insert into public.order_events (order_id, kind, body, meta)
    values (p.order_id, ''payment_void'', btrim(p_reason), jsonb_build_object(''payment'', p.id, ''amount_c'', p.amount_c, ''kind'', p.kind));
  end if;
  if p.shop_order_id is not null then perform public.shop_after_payment(p.shop_order_id); end if;');

-- 8. money in `paid` that no row explains: typed by hand before this ledger (method, date unknown)
create function public.shop_unrecorded_c(p_shop uuid) returns bigint
language sql stable set search_path = '' as $$
  select greatest(so.paid::bigint * 100 - coalesce((
           select sum(case when p.kind = 'refund' then -p.amount_c else p.amount_c end)
             from public.payments p where p.shop_order_id = so.id and p.voided_at is null), 0), 0)
    from public.shop_orders so where so.id = p_shop
$$;
revoke execute on function public.shop_unrecorded_c(uuid) from public, anon;
grant execute on function public.shop_unrecorded_c(uuid) to authenticated;

-- 9. converting links the web rows to the atelier order; money with no row is named, not invented
select pg_temp.swap52('public.convert_shop_order(text, integer, text)',
  '  insert into public.order_events (order_id, kind, meta)
  values (o.id, ''created'', jsonb_build_object(''shop_order'', so.ref, ''by'', ''team'', ''web_paid_c'', so.paid::bigint * 100));',
  '  update public.payments set order_id = o.id where shop_order_id = so.id and order_id is null;
  insert into public.order_events (order_id, kind, meta)
  values (o.id, ''created'', jsonb_build_object(''shop_order'', so.ref, ''by'', ''team'', ''web_paid_c'', so.paid::bigint * 100,
          ''web_unrecorded_c'', public.shop_unrecorded_c(so.id)));');

