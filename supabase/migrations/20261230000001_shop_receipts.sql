-- A client's proof of payment on a web order (CON-298, ADR 0027).
--
-- A bank transfer, CashPlus or Wafacash leaves a paper receipt or a screenshot. The client sends it
-- from the order page; a person compares it with the money that really arrived, then confirms or
-- refuses. An upload never marks anything as paid: only confirm_shop_receipt writes a payment, and
-- only for someone allowed to record payments. Adds only: nothing that exists changes meaning.

create table public.shop_receipts (
  id uuid primary key default gen_random_uuid(),
  shop_order_id uuid not null references public.shop_orders (id) on delete cascade,
  -- where the object lives in the private 'receipts' bucket; claimed once
  path text not null unique check (path ~ '^rcp/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|heic|pdf)$'),
  mime text not null check (char_length(mime) <= 80),
  size integer not null check (size > 0),
  -- what the page asked for when it was sent, so the team compares the receipt with that figure
  expected_c bigint not null check (expected_c > 0),
  status text not null default 'waiting' check (status in ('waiting', 'confirmed', 'refused')),
  -- why it was refused: the client reads it on the order page
  reason text check (reason is null or char_length(reason) between 1 and 300),
  payment_id uuid references public.payments (id) on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references public.profiles (id) on delete set null,
  check ((status = 'waiting') = (decided_at is null)),
  check (status <> 'refused' or reason is not null)
);
create index shop_receipts_order on public.shop_receipts (shop_order_id, created_at);
-- one at a time: the next receipt waits for the answer to this one
create unique index shop_receipts_one_waiting on public.shop_receipts (shop_order_id) where status = 'waiting';

alter table public.shop_receipts enable row level security;
create policy "team reads receipts" on public.shop_receipts for select to authenticated using ((select public.can('sales.read')));
revoke all on public.shop_receipts from anon, authenticated;
grant select on public.shop_receipts to authenticated;

-- Private bucket: the server hands out one upload link per receipt, and short links to the team.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('receipts', 'receipts', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
    on conflict (id) do nothing;
  end if;
end $$;

-- The order page sends a receipt. The server only (the visitor is not signed in): it has checked the
-- reference, held back scripts and read the file's first bytes. The order decides the rest.
create function public.add_shop_receipt(p_ref text, p_path text, p_mime text, p_size integer)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare o public.shop_orders; rid uuid; due bigint;
begin
  select * into o from public.shop_orders where ref = p_ref for update;
  if o.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if o.status = 'cancelled' then raise exception 'order_cancelled' using errcode = 'P0001'; end if;
  if o.payment_method::text not in ('transfer', 'cashplus', 'wafacash') then raise exception 'bad_method' using errcode = 'P0001'; end if;
  if o.paid_c >= o.total_c then raise exception 'already_paid' using errcode = 'P0001'; end if;
  if exists (select 1 from public.shop_receipts where shop_order_id = o.id and status = 'waiting') then
    raise exception 'one_waiting' using errcode = 'P0001';
  end if;
  if (select count(*) from public.shop_receipts where shop_order_id = o.id) >= 10 then
    raise exception 'too_many' using errcode = 'P0001';
  end if;
  -- the same figure as the order page (lib/shop/dueNow.ts): the deposit first, then what is left
  due := case when o.deposit_c > 0 and o.paid_c < o.deposit_c then least(o.deposit_c, o.total_c) - o.paid_c else o.total_c - o.paid_c end;
  insert into public.shop_receipts (shop_order_id, path, mime, size, expected_c)
  values (o.id, p_path, p_mime, p_size, due) returning id into rid;
  return rid;
end $$;
revoke execute on function public.add_shop_receipt(text, text, text, integer) from public, anon, authenticated;
grant execute on function public.add_shop_receipt(text, text, text, integer) to service_role;

-- A person saw the money arrive: one ledger row (ADR 0020), and the receipt points at it.
-- Once the web order is an atelier order the row lands there too, as a card payment does.
create function public.confirm_shop_receipt(p_id uuid, p_amount_c bigint, p_on date)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare r public.shop_receipts; o public.shop_orders; atelier uuid; atelier_left bigint; pid uuid; k public.pay_kind; way text;
begin
  perform public.check_can('payments.write');
  if p_amount_c is null or p_amount_c <= 0 then raise exception 'bad_amount' using errcode = 'P0001'; end if;
  if p_on is null or p_on > public.today_local() then raise exception 'future_date' using errcode = 'P0001'; end if;
  select so.* into o from public.shop_orders so join public.shop_receipts x on x.shop_order_id = so.id where x.id = p_id for update of so;
  if o.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into r from public.shop_receipts where id = p_id for update;
  if r.status <> 'waiting' then raise exception 'receipt_decided' using errcode = 'P0001'; end if;
  if o.status = 'cancelled' then raise exception 'order_cancelled' using errcode = 'P0001'; end if;
  if p_amount_c > o.total_c - o.paid_c then
    raise exception 'over_left' using errcode = 'P0001', detail = (o.total_c - o.paid_c)::text;
  end if;
  select id, agreed_c into atelier, atelier_left from public.orders where shop_order_id = o.id for update;
  if atelier is not null then
    -- money typed straight into the atelier order counts too: never more than what is left there
    select atelier_left - m.paid_c - m.held_c into atelier_left from public.order_money(atelier) m;
    if p_amount_c > atelier_left then
      raise exception 'over_left' using errcode = 'P0001', detail = atelier_left::text;
    end if;
  end if;
  k := case when o.paid_c < o.deposit_c then 'deposit' else 'balance' end;
  way := case o.payment_method::text when 'cashplus' then 'CashPlus' when 'wafacash' then 'Wafacash' else 'Virement' end;
  insert into public.payments (order_id, shop_order_id, kind, method, amount_c, received_on, state, note)
  values (atelier, o.id, k, 'transfer', p_amount_c, p_on, 'received', way || ', reçu du client vérifié')
  returning id into pid;
  if atelier is not null then
    insert into public.order_events (order_id, kind, meta)
    values (atelier, 'payment', jsonb_build_object('payment', pid, 'kind', k, 'method', 'transfer', 'amount_c', p_amount_c, 'state', 'received', 'web', true));
  end if;
  update public.shop_receipts set status = 'confirmed', payment_id = pid, decided_at = now(), decided_by = auth.uid() where id = r.id;
  perform public.shop_after_payment(o.id);
  return pid;
end $$;
revoke execute on function public.confirm_shop_receipt(uuid, bigint, date) from public, anon;
grant execute on function public.confirm_shop_receipt(uuid, bigint, date) to authenticated;

create function public.refuse_shop_receipt(p_id uuid, p_reason text)
returns void
language plpgsql security definer set search_path = '' as $$
declare st text;
begin
  perform public.check_can('payments.write');
  if nullif(btrim(coalesce(p_reason, '')), '') is null then raise exception 'reason_needed' using errcode = 'P0001'; end if;
  select status into st from public.shop_receipts where id = p_id for update;
  if st is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if st <> 'waiting' then raise exception 'receipt_decided' using errcode = 'P0001'; end if;
  update public.shop_receipts set status = 'refused', reason = left(btrim(p_reason), 300), decided_at = now(), decided_by = auth.uid() where id = p_id;
end $$;
revoke execute on function public.refuse_shop_receipt(uuid, text) from public, anon;
grant execute on function public.refuse_shop_receipt(uuid, text) to authenticated;

-- An upload whose second step never came is swept like the others, a day later.
create or replace function public.orphan_files(p_bucket text, p_limit integer default 200, p_older interval default interval '1 day')
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where p_bucket in ('work', 'request-files', 'receipts')
    and o.bucket_id = p_bucket
    and o.created_at < now() - greatest(coalesce(p_older, interval '1 day'), interval '0')
    and case p_bucket
      when 'work' then
        not exists (select 1 from public.order_photos x where x.path = o.name)
        and not exists (select 1 from public.deliveries x where x.signature_path = o.name)
        and not exists (select 1 from public.appointment_photos x where x.path = o.name)
        and not exists (select 1 from public.aftersales_cases x where o.name = any (x.photos))
      when 'request-files' then
        not exists (select 1 from public.request_files x where x.path = o.name)
      when 'receipts' then
        not exists (select 1 from public.shop_receipts x where x.path = o.name)
    end
  order by o.created_at
  limit least(greatest(coalesce(p_limit, 200), 1), 1000)
$$;
comment on function public.orphan_files(text, integer, interval) is
  'Files in work, request-files or receipts that no row points to, a day or more after upload. Cron only.';
