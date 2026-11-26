-- Card payment links (CMI) ----------------------------------------------------------------
-- The team makes a link for an amount; the client pays it on the site through CMI;
-- CMI's signed call records the payment. The amount paid is checked against the link,
-- never taken from the call alone. Switched off until the CMI keys are set.

create type public.link_status as enum ('open', 'paid', 'cancelled');

create table public.payment_links (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  kind public.pay_kind not null check (kind in ('deposit', 'balance', 'other')),
  amount_c bigint not null check (amount_c > 0 and amount_c <= 100000000),
  -- the secret in the client's link: 64 hex characters, never guessable
  token text not null unique check (token ~ '^[0-9a-f]{64}$'),
  -- the order id CMI sees and shows in its own dashboard: C-2026-0003-2
  oid text not null unique check (oid ~ '^[A-Za-z0-9-]{1,64}$'),
  status public.link_status not null default 'open',
  expires_at timestamptz not null,
  payment_id uuid unique references public.payments (id) on delete restrict,
  paid_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  check ((status = 'paid') = (payment_id is not null and paid_at is not null)),
  check ((status = 'cancelled') = (cancelled_at is not null))
);
create index payment_links_order on public.payment_links (order_id, created_at desc);
create trigger payment_links_activity after insert or update or delete on public.payment_links for each row execute function public.log_activity();

-- a new link for what is left (or part of it); an older open link of the order is closed,
-- so the client never has two to pay
create function public.create_payment_link(p_order uuid, p_kind public.pay_kind, p_amount bigint, p_days integer default 7)
returns text
language plpgsql security definer set search_path = '' as $$
declare o public.orders; m record; tok text; n integer;
begin
  perform public.check_team();
  if p_kind not in ('deposit', 'balance', 'other') then raise exception 'bad_kind' using errcode = 'P0001'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'bad_amount' using errcode = 'P0001'; end if;
  if p_days is null or p_days < 1 or p_days > 30 then raise exception 'bad_days' using errcode = 'P0001'; end if;
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if o.status = 'cancelled' then raise exception 'order_cancelled' using errcode = 'P0001'; end if;
  select * into m from public.order_money(o.id);
  if p_amount > o.agreed_c - m.paid_c - m.held_c then
    raise exception 'over_left' using errcode = 'P0001', detail = (o.agreed_c - m.paid_c - m.held_c)::text;
  end if;
  update public.payment_links set status = 'cancelled', cancelled_at = now() where order_id = o.id and status = 'open';
  select count(*) + 1 into n from public.payment_links where order_id = o.id;
  tok := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.payment_links (order_id, kind, amount_c, token, oid, expires_at)
  values (o.id, p_kind, p_amount, tok, o.number || '-' || n, now() + make_interval(days => p_days));
  insert into public.order_events (order_id, kind, meta)
  values (o.id, 'pay_link', jsonb_build_object('kind', p_kind, 'amount_c', p_amount, 'oid', o.number || '-' || n));
  return tok;
end $$;

create function public.cancel_payment_link(p_link uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.payment_links;
begin
  perform public.check_team();
  select * into l from public.payment_links where id = p_link for update;
  if l.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if l.status <> 'open' then return; end if;
  update public.payment_links set status = 'cancelled', cancelled_at = now() where id = l.id;
  insert into public.order_events (order_id, kind, meta)
  values (l.order_id, 'pay_link_cancel', jsonb_build_object('oid', l.oid, 'amount_c', l.amount_c));
end $$;

-- what the client's pay page shows, for whoever holds the link (the client)
create function public.payment_link_view(p_token text)
returns table (status text, kind public.pay_kind, amount_c bigint, oid text, order_number text, lang text,
               client_name text, client_email text, client_phone text)
language sql stable security definer set search_path = '' as $$
  select case when l.status = 'open' and (l.expires_at < now() or o.status = 'cancelled') then 'expired' else l.status::text end,
         l.kind, l.amount_c, l.oid, o.number, c.lang, c.name, c.email, c.phone
    from public.payment_links l
    join public.orders o on o.id = l.order_id
    join public.clients c on c.id = o.client_id
   where p_token ~ '^[0-9a-f]{64}$' and l.token = p_token
$$;

-- CMI's signed call, after the server checked the signature: records the payment once.
-- 'recorded' the first time, 'already' when CMI calls again for the same transaction.
create function public.record_cmi_payment(p_oid text, p_amount bigint, p_external_id text) returns text
language plpgsql security definer set search_path = '' as $$
declare l public.payment_links; pid uuid;
begin
  if nullif(btrim(coalesce(p_external_id, '')), '') is null then raise exception 'bad_external_id' using errcode = 'P0001'; end if;
  select * into l from public.payment_links where oid = p_oid for update;
  if l.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if exists (select 1 from public.payments where external_id = p_external_id) then return 'already'; end if;
  if l.status = 'paid' then raise exception 'link_paid' using errcode = 'P0001'; end if;
  -- the amount comes from the link, never from the call: a different amount is refused
  if p_amount is distinct from l.amount_c then
    raise exception 'amount_mismatch' using errcode = 'P0001', detail = l.amount_c::text;
  end if;
  -- money taken on a link closed meanwhile is still the client's money: recorded, and the
  -- timeline says so, so the manager can refund it
  insert into public.payments (order_id, kind, method, amount_c, received_on, state, external_id, note)
  values (l.order_id, l.kind, 'cmi', l.amount_c, public.today_local(), 'received', p_external_id,
          case when l.status = 'cancelled' then 'Payé sur un lien annulé' end)
  returning id into pid;
  update public.payment_links set status = 'paid', payment_id = pid, paid_at = now(), cancelled_at = null where id = l.id;
  insert into public.order_events (order_id, kind, meta)
  values (l.order_id, 'payment', jsonb_build_object('payment', pid, 'kind', l.kind, 'method', 'cmi', 'amount_c', l.amount_c,
          'state', 'received', 'oid', l.oid, 'late', l.status = 'cancelled'));
  return 'recorded';
end $$;

alter table public.payment_links enable row level security;
create policy "team reads payment links" on public.payment_links for select to authenticated using (public.is_team());
revoke all on public.payment_links from anon, authenticated;
grant select (id, order_id, kind, amount_c, token, oid, status, expires_at, payment_id, paid_at, cancelled_at, created_at, created_by)
  on public.payment_links to authenticated;

revoke execute on function public.create_payment_link(uuid, public.pay_kind, bigint, integer) from public, anon;
grant execute on function public.create_payment_link(uuid, public.pay_kind, bigint, integer) to authenticated;
revoke execute on function public.cancel_payment_link(uuid) from public, anon;
grant execute on function public.cancel_payment_link(uuid) to authenticated;
revoke execute on function public.payment_link_view(text) from public;
grant execute on function public.payment_link_view(text) to anon, authenticated;
revoke execute on function public.record_cmi_payment(text, bigint, text) from public, anon, authenticated;
grant execute on function public.record_cmi_payment(text, bigint, text) to service_role;
