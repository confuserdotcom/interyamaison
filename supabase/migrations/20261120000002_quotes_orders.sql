-- Phase 3: quotes, orders and payments.
-- Anything that changes several rows at once (save a quote with its lines,
-- send, accept, record a payment, cancel) is one function here, so a failed
-- call never leaves half a record. The team only reads these tables directly;
-- the few direct writes (an order's status, a note) are column-granted.
-- Money is always whole centimes (bigint).

create type public.quote_status as enum ('draft', 'sent', 'accepted', 'declined', 'superseded');
create type public.line_kind as enum ('item', 'delivery', 'install', 'other');
create type public.order_status as enum ('confirmed', 'in_production', 'ready', 'out_for_delivery', 'delivered', 'done', 'on_hold', 'cancelled');
create type public.pay_kind as enum ('deposit', 'balance', 'other', 'refund');
create type public.pay_method as enum ('transfer', 'cash', 'card_terminal', 'cheque', 'cod', 'cmi');
create type public.pay_state as enum ('received', 'held_by_courier');
create type public.order_event_kind as enum (
  'created', 'note', 'whatsapp', 'call', 'email', 'status', 'due', 'payment', 'payment_void', 'courier_paid', 'price', 'cancel'
);

-- Numbers ----------------------------------------------------------------------------
-- DV-2026-0001 (quotes), C-2026-0001 (orders): a counter row per kind and year,
-- locked by the upsert inside the caller's transaction, so no number is skipped.
create table public.doc_counters (
  kind text not null,
  year integer not null,
  last integer not null,
  primary key (kind, year)
);

create function public.next_number(p_kind text) returns text
language plpgsql security definer set search_path = '' as $$
declare y integer := extract(year from now() at time zone 'Africa/Casablanca'); n integer;
begin
  insert into public.doc_counters as c (kind, year, last) values (p_kind, y, 1)
  on conflict (kind, year) do update set last = c.last + 1
  returning last into n;
  return p_kind || '-' || y || '-' || lpad(n::text, 4, '0');
end $$;

-- today in Oujda: what "valid until" and payment dates are measured against
create function public.today_local() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Africa/Casablanca')::date $$;

-- Quotes -----------------------------------------------------------------------------
create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  client_id uuid not null references public.clients (id) on delete restrict,
  request_id uuid references public.requests (id) on delete restrict,
  -- the quote this one is a new version of; the old one stays readable
  replaces uuid references public.quotes (id) on delete restrict,
  status public.quote_status not null default 'draft',
  lang text not null default 'fr' check (lang in ('fr', 'en', 'ar')),
  valid_until date,
  lead_time text check (char_length(lead_time) <= 80),
  deposit_pct integer not null default 50 check (deposit_pct between 0 and 100),
  note text check (char_length(note) <= 2000),
  total_c bigint not null default 0 check (total_c >= 0),
  sent_at timestamptz,
  sent_by text check (sent_by in ('whatsapp', 'email', 'other')),
  decided_at timestamptz,
  decline_reason text check (char_length(decline_reason) <= 500),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index quotes_request on public.quotes (request_id, created_at);
create index quotes_client on public.quotes (client_id, created_at desc);
create index quotes_status on public.quotes (status, created_at desc);
create unique index quotes_one_draft_per_version on public.quotes (replaces) where status = 'draft';

create trigger quotes_version before update on public.quotes for each row execute function public.bump_version();
create trigger quotes_activity after insert or update or delete on public.quotes for each row execute function public.log_activity();

create table public.quote_lines (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes (id) on delete cascade,
  position integer not null check (position between 1 and 50),
  kind public.line_kind not null default 'item',
  label text not null check (char_length(label) between 1 and 160),
  detail text check (char_length(detail) <= 1000),
  qty integer not null default 1 check (qty between 1 and 999),
  -- up to 1 000 000 MAD a piece
  unit_c bigint not null check (unit_c between 0 and 100000000),
  -- a discount on the whole line, in centimes; only the manager gives one
  discount_c bigint not null default 0 check (discount_c >= 0),
  design jsonb check (design is null or (jsonb_typeof(design) = 'object' and pg_column_size(design) < 8000)),
  check (discount_c <= qty * unit_c),
  unique (quote_id, position)
);
create trigger quote_lines_activity after insert or update or delete on public.quote_lines for each row execute function public.log_activity();

-- Orders -----------------------------------------------------------------------------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  client_id uuid not null references public.clients (id) on delete restrict,
  request_id uuid references public.requests (id) on delete restrict,
  quote_id uuid unique references public.quotes (id) on delete restrict,
  status public.order_status not null default 'confirmed',
  -- frozen when the quote is accepted; only the manager changes it, with a reason
  agreed_c bigint not null check (agreed_c >= 0),
  deposit_c bigint not null check (deposit_c >= 0),
  lead_time text check (char_length(lead_time) <= 80),
  due_on date,
  note text check (char_length(note) <= 2000),
  cancelled_at timestamptz,
  cancel_reason text check (char_length(cancel_reason) <= 500),
  deposit_outcome text check (deposit_outcome in ('kept', 'refunded', 'credit')),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  check (deposit_c <= agreed_c),
  check ((status = 'cancelled') = (cancelled_at is not null))
);
create index orders_status on public.orders (status, created_at desc);
create index orders_client on public.orders (client_id, created_at desc);

create trigger orders_version before update on public.orders for each row execute function public.bump_version();
create trigger orders_activity after insert or update or delete on public.orders for each row execute function public.log_activity();

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  position integer not null,
  kind public.line_kind not null,
  label text not null,
  detail text,
  qty integer not null,
  unit_c bigint not null,
  discount_c bigint not null default 0,
  design jsonb,
  unique (order_id, position)
);
create trigger order_items_activity after insert or update or delete on public.order_items for each row execute function public.log_activity();

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  kind public.pay_kind not null,
  method public.pay_method not null,
  amount_c bigint not null check (amount_c > 0 and amount_c <= 100000000),
  received_on date not null,
  -- cash on delivery: the courier holds it until they pay the atelier
  state public.pay_state not null default 'received',
  passed_on date,
  note text check (char_length(note) <= 500),
  -- the payment service's own id, so a repeated call records nothing twice
  external_id text unique,
  voided_at timestamptz,
  void_reason text check (char_length(void_reason) <= 500),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  check (state = 'received' or method = 'cod'),
  check (kind <> 'refund' or state = 'received'),
  check ((voided_at is null) = (void_reason is null))
);
create index payments_order on public.payments (order_id, created_at);
create trigger payments_activity after insert or update or delete on public.payments for each row execute function public.log_activity();

create table public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete restrict,
  at timestamptz not null default now(),
  actor uuid default auth.uid() references public.profiles (id) on delete set null,
  kind public.order_event_kind not null,
  body text check (char_length(body) <= 4000),
  meta jsonb
);
create index order_events_order on public.order_events (order_id, at);
create trigger order_events_activity after insert or update or delete on public.order_events for each row execute function public.log_activity();

-- Money of an order: received (refunds subtract), held by a courier, still to pay
-- (runs with the caller's rights: payments it can't read count as nothing)
create function public.order_money(p_order uuid, out paid_c bigint, out held_c bigint)
language sql stable set search_path = '' as $$
  select coalesce(sum(case when p.kind = 'refund' then -p.amount_c when p.state = 'received' then p.amount_c else 0 end), 0)::bigint,
         coalesce(sum(case when p.kind <> 'refund' and p.state = 'held_by_courier' then p.amount_c else 0 end), 0)::bigint
    from public.payments p
   where p.order_id = p_order and p.voided_at is null
$$;

-- Order changes write themselves into its timeline ---------------------------------------
create function public.log_order_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status and new.status <> 'cancelled' then
    insert into public.order_events (order_id, kind, meta)
    values (new.id, 'status', jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  if new.due_on is distinct from old.due_on then
    insert into public.order_events (order_id, kind, meta)
    values (new.id, 'due', jsonb_build_object('from', old.due_on, 'to', new.due_on));
  end if;
  return null;
end $$;
create trigger orders_changes after update on public.orders for each row execute function public.log_order_change();

-- Cancelling, and leaving "cancelled", only go through cancel_order() (manager):
-- the team's direct update can move every other step. Not security definer on
-- purpose: inside our own functions current_user is their owner, not the caller.
create function public.guard_order_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon')
     and (new.status = 'cancelled' or old.status = 'cancelled')
     and new.status is distinct from old.status then
    raise exception 'cancel_manager' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger orders_guard before update on public.orders for each row execute function public.guard_order_status();

-- Quote functions ------------------------------------------------------------------------
create function public.check_team() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_team() then raise exception 'forbidden' using errcode = '42501'; end if;
end $$;

-- writes a quote's lines from JSON: [{id?, kind, label, detail, qty, unit_c, discount_c, design}]
create function public.put_quote_lines(p_quote uuid, p_lines jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare t bigint;
begin
  if jsonb_typeof(coalesce(p_lines, '[]'::jsonb)) <> 'array' then raise exception 'bad_lines' using errcode = 'P0001'; end if;
  if jsonb_array_length(coalesce(p_lines, '[]'::jsonb)) > 50 then raise exception 'too_many_lines' using errcode = 'P0001'; end if;
  delete from public.quote_lines where quote_id = p_quote;
  insert into public.quote_lines (id, quote_id, position, kind, label, detail, qty, unit_c, discount_c, design)
  select coalesce(nullif(l ->> 'id', '')::uuid, gen_random_uuid()), p_quote, i::integer,
         coalesce(nullif(l ->> 'kind', ''), 'item')::public.line_kind,
         btrim(l ->> 'label'), nullif(btrim(coalesce(l ->> 'detail', '')), ''),
         coalesce((l ->> 'qty')::integer, 1), (l ->> 'unit_c')::bigint, coalesce((l ->> 'discount_c')::bigint, 0),
         nullif(l -> 'design', 'null'::jsonb)
    from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) with ordinality as x (l, i);
  select coalesce(sum(qty * unit_c - discount_c), 0) into t from public.quote_lines where quote_id = p_quote;
  update public.quotes set total_c = t where id = p_quote;
  return t;
end $$;

-- a new draft, from a request (its client) or from a client's card (a showroom sale)
create function public.create_quote(p_client uuid, p_request uuid, p_lines jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare r public.requests; c public.clients; q public.quotes;
begin
  perform public.check_team();
  if p_request is not null then
    select * into r from public.requests where id = p_request;
    if r.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
    p_client := r.client_id;
  end if;
  select * into c from public.clients where id = p_client;
  if c.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;

  insert into public.quotes (number, client_id, request_id, lang, valid_until)
  values (public.next_number('DV'), c.id, r.id, coalesce(r.lang, c.lang), public.today_local() + 30)
  returning * into q;
  -- a new quote starts without discounts: those are the manager's, line by line
  perform public.put_quote_lines(q.id, (
    select coalesce(jsonb_agg(l - 'discount_c' - 'id'), '[]'::jsonb) from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) l
  ));
  if r.id is not null then
    insert into public.request_events (request_id, kind, meta)
    values (r.id, 'quote', jsonb_build_object('action', 'draft', 'number', q.number));
  end if;
  return q.number;
end $$;

-- Saves a draft with all its lines. Refused when someone saved it in between
-- ('stale') or when it has left the draft stage. Staff keep the manager's
-- discounts as they are; giving or changing one needs the manager.
create function public.save_quote(p_id uuid, p_version integer, p jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare q public.quotes; v integer;
begin
  perform public.check_team();
  select * into q from public.quotes where id = p_id for update;
  if q.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if q.status <> 'draft' then raise exception 'not_draft' using errcode = 'P0001'; end if;
  if q.version <> p_version then raise exception 'stale' using errcode = 'P0001'; end if;

  if not public.is_manager() and exists (
    select 1 from jsonb_array_elements(coalesce(p -> 'lines', '[]'::jsonb)) l
     where coalesce((l ->> 'discount_c')::bigint, 0) > 0
       and not exists (
         select 1 from public.quote_lines o
          where o.quote_id = q.id and o.id::text = l ->> 'id' and o.discount_c = (l ->> 'discount_c')::bigint)
  ) then
    raise exception 'discount_manager' using errcode = 'P0001';
  end if;

  perform public.put_quote_lines(q.id, p -> 'lines');
  update public.quotes set
    valid_until = nullif(p ->> 'valid_until', '')::date,
    lead_time = nullif(btrim(coalesce(p ->> 'lead_time', '')), ''),
    deposit_pct = coalesce((p ->> 'deposit_pct')::integer, q.deposit_pct),
    note = nullif(btrim(coalesce(p ->> 'note', '')), '')
  where id = q.id
  returning version into v;
  return v;
end $$;

-- Marks a draft sent (or notes that a sent quote went out again). The request
-- moves to "Devis envoyé", and sending counts as a reply.
create function public.send_quote(p_id uuid, p_version integer, p_channel text) returns void
language plpgsql security definer set search_path = '' as $$
declare q public.quotes; n integer;
begin
  perform public.check_team();
  if p_channel not in ('whatsapp', 'email', 'other') then raise exception 'bad_channel' using errcode = 'P0001'; end if;
  select * into q from public.quotes where id = p_id for update;
  if q.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;

  if q.status = 'sent' then
    if q.request_id is not null then
      insert into public.request_events (request_id, kind, meta)
      values (q.request_id, 'quote', jsonb_build_object('action', 'resent', 'number', q.number, 'channel', p_channel));
    end if;
    return;
  end if;
  if q.status <> 'draft' then raise exception 'not_draft' using errcode = 'P0001'; end if;
  if q.version <> p_version then raise exception 'stale' using errcode = 'P0001'; end if;
  select count(*) into n from public.quote_lines where quote_id = q.id;
  if n = 0 or q.total_c = 0 then raise exception 'empty_quote' using errcode = 'P0001'; end if;
  if q.valid_until is not null and q.valid_until < public.today_local() then raise exception 'expired' using errcode = 'P0001'; end if;

  update public.quotes set status = 'sent', sent_at = now(), sent_by = p_channel where id = q.id;
  if q.replaces is not null then
    update public.quotes set status = 'superseded' where id = q.replaces and status = 'sent';
  end if;
  if q.request_id is not null then
    update public.requests set status = 'quoted', first_reply_at = coalesce(first_reply_at, now())
     where id = q.request_id and status in ('new', 'waiting');
    update public.requests set first_reply_at = now() where id = q.request_id and first_reply_at is null;
    insert into public.request_events (request_id, kind, meta)
    values (q.request_id, 'quote', jsonb_build_object('action', 'sent', 'number', q.number, 'channel', p_channel));
  end if;
end $$;

-- A new version of a sent or refused quote: a copy as a draft, the old one kept.
-- Tapping twice gives the same draft.
create function public.revise_quote(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare q public.quotes; d public.quotes;
begin
  perform public.check_team();
  select * into q from public.quotes where id = p_id for update;
  if q.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into d from public.quotes where replaces = q.id and status = 'draft';
  if d.id is not null then return d.number; end if;
  if q.status not in ('sent', 'declined') then raise exception 'not_revisable' using errcode = 'P0001'; end if;

  insert into public.quotes (number, client_id, request_id, replaces, lang, valid_until, lead_time, deposit_pct, note)
  values (public.next_number('DV'), q.client_id, q.request_id, q.id, q.lang, public.today_local() + 30, q.lead_time, q.deposit_pct, q.note)
  returning * into d;
  insert into public.quote_lines (quote_id, position, kind, label, detail, qty, unit_c, discount_c, design)
  select d.id, position, kind, label, detail, qty, unit_c, discount_c, design from public.quote_lines where quote_id = q.id;
  update public.quotes set total_c = q.total_c where id = d.id;
  if q.request_id is not null then
    insert into public.request_events (request_id, kind, meta)
    values (q.request_id, 'quote', jsonb_build_object('action', 'revised', 'number', d.number, 'from', q.number));
  end if;
  return d.number;
end $$;

-- The client says yes: the quote becomes an order with its price frozen. A
-- second tap returns the same order.
create function public.accept_quote(p_id uuid, p_version integer) returns text
language plpgsql security definer set search_path = '' as $$
declare q public.quotes; o public.orders;
begin
  perform public.check_team();
  select * into q from public.quotes where id = p_id for update;
  if q.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if q.status = 'accepted' then return (select number from public.orders where quote_id = q.id); end if;
  if q.status <> 'sent' then raise exception 'not_sent' using errcode = 'P0001'; end if;
  if q.version <> p_version then raise exception 'stale' using errcode = 'P0001'; end if;

  insert into public.orders (number, client_id, request_id, quote_id, agreed_c, deposit_c, lead_time)
  values (public.next_number('C'), q.client_id, q.request_id, q.id, q.total_c,
          -- rounded half up to the centime
          (q.total_c * q.deposit_pct + 50) / 100, q.lead_time)
  returning * into o;
  insert into public.order_items (order_id, position, kind, label, detail, qty, unit_c, discount_c, design)
  select o.id, position, kind, label, detail, qty, unit_c, discount_c, design from public.quote_lines where quote_id = q.id;

  update public.quotes set status = 'accepted', decided_at = now() where id = q.id;
  -- the request's other open quotes are now history
  if q.request_id is not null then
    update public.quotes set status = 'superseded' where request_id = q.request_id and id <> q.id and status in ('draft', 'sent');
    update public.requests set status = 'won' where id = q.request_id;
    insert into public.request_events (request_id, kind, meta)
    values (q.request_id, 'quote', jsonb_build_object('action', 'accepted', 'number', q.number, 'order', o.number));
  end if;
  insert into public.order_events (order_id, kind, meta) values (o.id, 'created', jsonb_build_object('quote', q.number));
  return o.number;
end $$;

create function public.decline_quote(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare q public.quotes;
begin
  perform public.check_team();
  select * into q from public.quotes where id = p_id for update;
  if q.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if q.status <> 'sent' then raise exception 'not_sent' using errcode = 'P0001'; end if;
  update public.quotes set status = 'declined', decided_at = now(), decline_reason = nullif(btrim(coalesce(p_reason, '')), '')
   where id = q.id;
  if q.request_id is not null then
    insert into public.request_events (request_id, kind, body, meta)
    values (q.request_id, 'quote', nullif(btrim(coalesce(p_reason, '')), ''), jsonb_build_object('action', 'declined', 'number', q.number));
  end if;
end $$;

-- Payments -------------------------------------------------------------------------------
-- Records money received (or, manager only, money given back). The amount can't
-- go past what is still to pay; cash on delivery stays "with the courier".
create function public.record_payment(
  p_order uuid, p_kind public.pay_kind, p_method public.pay_method, p_amount bigint, p_on date, p_note text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare o public.orders; m record; pid uuid; st public.pay_state;
begin
  perform public.check_team();
  if p_kind = 'refund' and not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;
  if p_method = 'cmi' then raise exception 'bad_method' using errcode = 'P0001'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'bad_amount' using errcode = 'P0001'; end if;
  if p_on is null or p_on > public.today_local() + 1 then raise exception 'future_date' using errcode = 'P0001'; end if;
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if o.status = 'cancelled' and p_kind <> 'refund' then raise exception 'order_cancelled' using errcode = 'P0001'; end if;
  select * into m from public.order_money(o.id);
  if p_kind <> 'refund' and p_amount > o.agreed_c - m.paid_c - m.held_c then
    raise exception 'over_left' using errcode = 'P0001', detail = (o.agreed_c - m.paid_c - m.held_c)::text;
  end if;
  if p_kind = 'refund' and p_amount > m.paid_c then
    raise exception 'over_paid' using errcode = 'P0001', detail = m.paid_c::text;
  end if;
  st := case when p_method = 'cod' and p_kind <> 'refund' then 'held_by_courier' else 'received' end;
  insert into public.payments (order_id, kind, method, amount_c, received_on, state, note)
  values (o.id, p_kind, p_method, p_amount, p_on, st, nullif(btrim(coalesce(p_note, '')), ''))
  returning id into pid;
  insert into public.order_events (order_id, kind, meta)
  values (o.id, 'payment', jsonb_build_object('payment', pid, 'kind', p_kind, 'method', p_method, 'amount_c', p_amount, 'state', st));
  return pid;
end $$;

-- the courier handed over the cash they collected
create function public.courier_paid(p_payment uuid, p_on date) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.payments;
begin
  perform public.check_team();
  select * into p from public.payments where id = p_payment for update;
  if p.id is null or p.voided_at is not null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p.state <> 'held_by_courier' then return; end if;
  if p_on is null or p_on > public.today_local() + 1 then raise exception 'future_date' using errcode = 'P0001'; end if;
  update public.payments set state = 'received', passed_on = p_on where id = p.id;
  insert into public.order_events (order_id, kind, meta)
  values (p.order_id, 'courier_paid', jsonb_build_object('payment', p.id, 'amount_c', p.amount_c));
end $$;

-- a payment recorded by mistake: struck out with a reason, never deleted (manager)
create function public.void_payment(p_payment uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.payments;
begin
  perform public.check_team();
  if not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;
  if nullif(btrim(coalesce(p_reason, '')), '') is null then raise exception 'reason_needed' using errcode = 'P0001'; end if;
  select * into p from public.payments where id = p_payment for update;
  if p.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p.voided_at is not null then return; end if;
  if p.method = 'cmi' then raise exception 'bad_method' using errcode = 'P0001'; end if;
  update public.payments set voided_at = now(), void_reason = btrim(p_reason) where id = p.id;
  insert into public.order_events (order_id, kind, body, meta)
  values (p.order_id, 'payment_void', btrim(p_reason), jsonb_build_object('payment', p.id, 'amount_c', p.amount_c, 'kind', p.kind));
end $$;

-- Manager: change the agreed price, with a reason that goes in the history
create function public.change_price(p_order uuid, p_version integer, p_amount bigint, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders; m record;
begin
  perform public.check_team();
  if not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;
  if nullif(btrim(coalesce(p_reason, '')), '') is null then raise exception 'reason_needed' using errcode = 'P0001'; end if;
  if p_amount is null or p_amount < 0 or p_amount > 100000000 then raise exception 'bad_amount' using errcode = 'P0001'; end if;
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if o.status = 'cancelled' then raise exception 'order_cancelled' using errcode = 'P0001'; end if;
  if o.version <> p_version then raise exception 'stale' using errcode = 'P0001'; end if;
  select * into m from public.order_money(o.id);
  if p_amount < m.paid_c + m.held_c then
    raise exception 'below_paid' using errcode = 'P0001', detail = (m.paid_c + m.held_c)::text;
  end if;
  update public.orders set agreed_c = p_amount, deposit_c = least(deposit_c, p_amount) where id = o.id;
  insert into public.order_events (order_id, kind, body, meta)
  values (o.id, 'price', btrim(p_reason), jsonb_build_object('from', o.agreed_c, 'to', p_amount));
end $$;

-- Manager: cancel, saying why and what happens to the money already paid
create function public.cancel_order(p_order uuid, p_version integer, p_reason text, p_outcome text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders; m record;
begin
  perform public.check_team();
  if not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;
  if nullif(btrim(coalesce(p_reason, '')), '') is null then raise exception 'reason_needed' using errcode = 'P0001'; end if;
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if o.status = 'cancelled' then return; end if;
  if o.version <> p_version then raise exception 'stale' using errcode = 'P0001'; end if;
  select * into m from public.order_money(o.id);
  if m.paid_c + m.held_c > 0 and (p_outcome is null or p_outcome not in ('kept', 'refunded', 'credit')) then
    raise exception 'outcome_needed' using errcode = 'P0001';
  end if;
  update public.orders set status = 'cancelled', cancelled_at = now(), cancel_reason = btrim(p_reason),
         deposit_outcome = case when m.paid_c + m.held_c > 0 then p_outcome end
   where id = o.id;
  insert into public.order_events (order_id, kind, body, meta)
  values (o.id, 'cancel', btrim(p_reason), jsonb_build_object('outcome', case when m.paid_c + m.held_c > 0 then p_outcome end, 'paid_c', m.paid_c + m.held_c));
end $$;

-- Lists ----------------------------------------------------------------------------------
create view public.order_list with (security_invoker = true) as
select o.id, o.number, o.status, o.agreed_c, o.deposit_c, o.due_on, o.created_at, o.request_id,
       c.id as client_id, c.name as client_name, c.phone as client_phone, c.email as client_email,
       m.paid_c, m.held_c, o.agreed_c - m.paid_c - m.held_c as left_c
  from public.orders o
  join public.clients c on c.id = o.client_id
  cross join lateral public.order_money(o.id) m;

create view public.quote_list with (security_invoker = true) as
select q.id, q.number, q.status, q.total_c, q.valid_until, q.sent_at, q.created_at, q.request_id,
       c.id as client_id, c.name as client_name, c.phone as client_phone, c.email as client_email
  from public.quotes q join public.clients c on c.id = q.client_id;

-- Rights ---------------------------------------------------------------------------------
alter table public.doc_counters enable row level security;
alter table public.quotes enable row level security;
alter table public.quote_lines enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.order_events enable row level security;

create policy "team reads quotes" on public.quotes for select to authenticated using (public.is_team());
create policy "team reads quote lines" on public.quote_lines for select to authenticated using (public.is_team());
create policy "team reads orders" on public.orders for select to authenticated using (public.is_team());
create policy "team moves orders" on public.orders for update to authenticated using (public.is_team()) with check (public.is_team());
create policy "team reads order items" on public.order_items for select to authenticated using (public.is_team());
create policy "team reads payments" on public.payments for select to authenticated using (public.is_team());
create policy "team reads order timeline" on public.order_events for select to authenticated using (public.is_team());
create policy "team writes order notes and replies" on public.order_events for insert to authenticated
  with check (public.is_team() and actor = auth.uid() and kind in ('note', 'whatsapp', 'call', 'email'));

revoke all on public.doc_counters, public.quotes, public.quote_lines, public.orders, public.order_items,
  public.payments, public.order_events, public.order_list, public.quote_list from anon, authenticated;
grant select on public.quotes, public.quote_lines, public.orders, public.order_items, public.payments,
  public.order_events, public.order_list, public.quote_list to authenticated;
grant update (status, due_on, note) on public.orders to authenticated;
grant insert (order_id, kind, body) on public.order_events to authenticated;

-- internal helpers: nobody calls them from outside
revoke execute on function public.next_number(text) from public, anon, authenticated;
revoke execute on function public.put_quote_lines(uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.order_money(uuid) from public, anon;
grant execute on function public.order_money(uuid) to authenticated;
revoke execute on function public.check_team() from public, anon;
grant execute on function public.check_team() to authenticated;

-- the team's actions: each one checks the caller itself
do $$
declare f text;
begin
  foreach f in array array[
    'create_quote(uuid, uuid, jsonb)', 'save_quote(uuid, integer, jsonb)', 'send_quote(uuid, integer, text)',
    'revise_quote(uuid)', 'accept_quote(uuid, integer)', 'decline_quote(uuid, text)',
    'record_payment(uuid, public.pay_kind, public.pay_method, bigint, date, text)', 'courier_paid(uuid, date)',
    'void_payment(uuid, text)', 'change_price(uuid, integer, bigint, text)', 'cancel_order(uuid, integer, text, text)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
