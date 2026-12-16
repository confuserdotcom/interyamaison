-- Web orders: the contract step of CON-210 (CON-228, ADR 0022).
--
-- 20261226000001 added the centime columns (`subtotal_c` … `paid_c`), moved every function to them
-- and kept the old whole-dirham columns in step with a trigger, so a site deployed before it kept
-- working. Every deployed version now reads and writes only the centime columns (main since #272),
-- so the old columns, the trigger that synced them and the whole-dirham limits go.
-- Remote databases need the owner's yes.

-- 1. nothing syncs the old columns any more -------------------------------------------------------
drop trigger shop_orders_money_sync on public.shop_orders;
drop function public.shop_orders_money_sync();
drop function public.shop_money_pick(text, boolean, integer, bigint, integer, bigint, bigint);

-- 2. the old columns go; the trigger filled deposit and paid with 0, a default does it now --------
alter table public.shop_orders
  drop column subtotal,
  drop column delivery,
  drop column total,
  drop column deposit,
  drop column paid,
  alter column deposit_c set default 0,
  alter column paid_c set default 0;

comment on column public.shop_orders.total_c is 'Order total in centimes (CON-210, CON-228).';

-- 3. an amount with centimes is a real amount now: the whole-dirham limits are lifted -------------
alter table public.payments drop constraint payments_shop_whole_dirhams;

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
  if p_amount_c is null or p_amount_c <= 0 then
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
  if p_amount_c is null or p_amount_c <= 0 then raise exception 'bad_amount' using errcode = 'P0001'; end if;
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
