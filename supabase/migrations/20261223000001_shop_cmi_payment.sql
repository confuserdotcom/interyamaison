-- Web-shop card payments recorded in one locked step (CON-192, ADR 0018).
--
-- Before: /api/cmi/boutique read shop_orders.paid, checked it, then wrote paid = old + amount in
-- three separate calls. Two payments on the same order at once (deposit and balance, two tabs)
-- read the same `paid` and the second write erased the first, although CMI took both. The write's
-- error was not checked either, so a failed write still told CMI to take the money.
--
-- Now the route calls record_shop_cmi_payment, built like record_cmi_payment
-- (20261121000002_payment_links.sql): the order row is locked, a transaction CMI already sent is
-- answered 'already', the amount is checked against what is left, and the event and the new
-- `paid` are written in the same transaction. Shop amounts stay whole dirhams until CON-210.

create function public.record_shop_cmi_payment(p_ref text, p_amount_c bigint, p_external_id text) returns text
language plpgsql security definer set search_path = '' as $$
declare o public.shop_orders; amount integer; new_paid integer;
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
  new_paid := o.paid + amount;
  update public.shop_orders set
    paid = new_paid,
    payment_status = case when new_paid >= o.total then 'paid' else 'deposit_paid' end::public.shop_payment_status,
    -- status only moves forward: the balance arriving on an order in production keeps it there
    status = case when o.status in ('new', 'confirmed') and new_paid >= o.deposit then 'deposit_paid'::public.shop_order_status else o.status end
  where id = o.id;
  return 'recorded';
end $$;

-- The daily check (cron): orders whose `paid` is below what CMI took for them. `paid` can rightly be
-- above the card total (cash or transfer typed by staff), never below it.
create function public.shop_cmi_short() returns table (ref text, paid integer, card_c bigint)
language sql stable security definer set search_path = '' as $$
  select o.ref, o.paid, c.card_c
    from public.shop_orders o
    join (select e.detail->>'oid' as oid, sum((e.detail->>'amount_c')::bigint) as card_c
            from public.integration_events e
           where e.service = 'cmi' and e.ok and e.detail->>'shop' = '1' and e.detail->>'amount_c' ~ '^[0-9]+$'
           group by 1) c on c.oid = o.ref
   where o.paid::bigint * 100 < c.card_c
$$;

revoke execute on function public.record_shop_cmi_payment(text, bigint, text) from public, anon, authenticated;
grant execute on function public.record_shop_cmi_payment(text, bigint, text) to service_role;
revoke execute on function public.shop_cmi_short() from public, anon, authenticated;
grant execute on function public.shop_cmi_short() to service_role;
