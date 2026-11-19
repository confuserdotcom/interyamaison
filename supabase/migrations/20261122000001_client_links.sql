-- Phase 4: the client's private link (#21).
-- One link per thread: a request and all its quotes and its order, or, for a sale
-- made without a request, a first quote and its later versions. The link is a
-- long secret, made with the thread's first quote, so the quote message can carry
-- it. The client reads the thread through client_view() only: no staff names, no
-- internal notes, no cancel reasons. It stops working 90 days after delivery; the
-- manager can extend it, or give a new one (the old one then stops).

create table public.client_links (
  id uuid primary key default gen_random_uuid(),
  token text not null unique check (token ~ '^[0-9a-f]{64}$'),
  request_id uuid unique references public.requests (id) on delete restrict,
  -- the first quote of a sale without a request
  quote_id uuid unique references public.quotes (id) on delete restrict,
  -- null until delivery; then delivery + 90 days, or later when the manager extends it
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  check (num_nonnulls(request_id, quote_id) = 1)
);
create trigger client_links_version before update on public.client_links for each row execute function public.bump_version();
create trigger client_links_activity after insert or update or delete on public.client_links for each row execute function public.log_activity();

create function public.new_token() returns text
language sql volatile set search_path = '' as $$
  select replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
$$;

-- the first quote of a chain of versions
create function public.quote_root(p_quote uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  with recursive up (id, replaces, d) as (
    select id, replaces, 0 from public.quotes where id = p_quote
    union all
    select q.id, q.replaces, up.d + 1 from public.quotes q join up on q.id = up.replaces where up.d < 200
  )
  select id from up order by d desc limit 1
$$;

-- the link of the thread a quote belongs to
create function public.link_of_quote(p_quote uuid) returns public.client_links
language sql stable security definer set search_path = '' as $$
  select l.* from public.quotes q
    join public.client_links l
      on (q.request_id is not null and l.request_id = q.request_id)
      or (q.request_id is null and l.quote_id = public.quote_root(q.id))
   where q.id = p_quote
$$;

-- every quote of a link's thread
create function public.link_quotes(p_link uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select q.id from public.client_links l join public.quotes q on q.request_id = l.request_id
   where l.id = p_link and l.request_id is not null
  union all
  select q.id from public.client_links l
    join public.quotes r on r.id = l.quote_id
    join public.quotes q on q.client_id = r.client_id and q.request_id is null
   where l.id = p_link and l.quote_id is not null and public.quote_root(q.id) = l.quote_id
$$;

-- the thread's order (accepting one quote supersedes the others, so there is one)
create function public.link_order(p_link uuid) returns public.orders
language sql stable security definer set search_path = '' as $$
  select o.* from public.orders o where o.quote_id in (select public.link_quotes(p_link)) order by o.created_at desc limit 1
$$;

-- every new quote makes sure its thread has a link
create function public.link_new_quote() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.request_id is not null then
    insert into public.client_links (token, request_id) values (public.new_token(), new.request_id)
    on conflict (request_id) do nothing;
  else
    insert into public.client_links (token, quote_id) values (public.new_token(), public.quote_root(new.id))
    on conflict (quote_id) do nothing;
  end if;
  return null;
end $$;
create trigger quotes_link after insert on public.quotes for each row execute function public.link_new_quote();

-- quotes made before this migration
insert into public.client_links (token, request_id)
select public.new_token(), r from (select distinct request_id r from public.quotes where request_id is not null) x
on conflict (request_id) do nothing;
insert into public.client_links (token, quote_id)
select public.new_token(), r from (select distinct public.quote_root(id) r from public.quotes where request_id is null) x
on conflict (quote_id) do nothing;

-- delivered: the link keeps working 90 more days
create function public.link_expiry_on_delivery() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('delivered', 'done') and old.status not in ('delivered', 'done') and new.quote_id is not null then
    update public.client_links
       set expires_at = greatest(coalesce(expires_at, now()), now() + interval '90 days')
     where id = (public.link_of_quote(new.quote_id)).id;
  end if;
  return null;
end $$;
create trigger orders_link_expiry after update on public.orders for each row execute function public.link_expiry_on_delivery();

-- Accepting a quote: one core shared by the team's button and the client's -------------
create function public.accept_quote_core(p_id uuid, p_by text) returns text
language plpgsql security definer set search_path = '' as $$
declare q public.quotes; o public.orders;
begin
  select * into q from public.quotes where id = p_id for update;
  if q.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if q.status = 'accepted' then return (select number from public.orders where quote_id = q.id); end if;
  if q.status <> 'sent' then raise exception 'not_sent' using errcode = 'P0001'; end if;

  insert into public.orders (number, client_id, request_id, quote_id, agreed_c, deposit_c, lead_time)
  values (public.next_number('C'), q.client_id, q.request_id, q.id, q.total_c,
          -- rounded half up to the centime
          (q.total_c * q.deposit_pct + 50) / 100, q.lead_time)
  returning * into o;
  insert into public.order_items (order_id, position, kind, label, detail, qty, unit_c, discount_c, design)
  select o.id, position, kind, label, detail, qty, unit_c, discount_c, design from public.quote_lines where quote_id = q.id;

  update public.quotes set status = 'accepted', decided_at = now() where id = q.id;
  -- the thread's other open quotes are now history
  if q.request_id is not null then
    update public.quotes set status = 'superseded' where request_id = q.request_id and id <> q.id and status in ('draft', 'sent');
    update public.requests set status = 'won' where id = q.request_id;
    insert into public.request_events (request_id, kind, meta)
    values (q.request_id, 'quote', jsonb_build_object('action', 'accepted', 'number', q.number, 'order', o.number, 'by', p_by));
  else
    update public.quotes set status = 'superseded'
     where client_id = q.client_id and request_id is null and id <> q.id and status in ('draft', 'sent')
       and public.quote_root(id) = public.quote_root(q.id);
  end if;
  insert into public.order_events (order_id, kind, meta) values (o.id, 'created', jsonb_build_object('quote', q.number, 'by', p_by));
  return o.number;
end $$;

create or replace function public.accept_quote(p_id uuid, p_version integer) returns text
language plpgsql security definer set search_path = '' as $$
declare q public.quotes;
begin
  perform public.check_team();
  select * into q from public.quotes where id = p_id for update;
  if q.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if q.status = 'accepted' then return (select number from public.orders where quote_id = q.id); end if;
  if q.status <> 'sent' then raise exception 'not_sent' using errcode = 'P0001'; end if;
  if q.version <> p_version then raise exception 'stale' using errcode = 'P0001'; end if;
  return public.accept_quote_core(q.id, 'team');
end $$;

-- Payment links: one core shared by the team and the client's "pay" button -------------
create function public.create_payment_link_core(p_order uuid, p_kind public.pay_kind, p_amount bigint, p_days integer, p_by text)
returns text
language plpgsql security definer set search_path = '' as $$
declare o public.orders; m record; tok text; n integer;
begin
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
  tok := public.new_token();
  insert into public.payment_links (order_id, kind, amount_c, token, oid, expires_at)
  values (o.id, p_kind, p_amount, tok, o.number || '-' || n, now() + make_interval(days => p_days));
  insert into public.order_events (order_id, kind, meta)
  values (o.id, 'pay_link', jsonb_build_object('kind', p_kind, 'amount_c', p_amount, 'oid', o.number || '-' || n, 'by', p_by));
  return tok;
end $$;

create or replace function public.create_payment_link(p_order uuid, p_kind public.pay_kind, p_amount bigint, p_days integer default 7)
returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform public.check_team();
  return public.create_payment_link_core(p_order, p_kind, p_amount, p_days, 'team');
end $$;

-- The client's side ------------------------------------------------------------------------
-- an open link by its token, or nothing
create function public.open_link(p_token text) returns public.client_links
language sql stable security definer set search_path = '' as $$
  select * from public.client_links
   where p_token ~ '^[0-9a-f]{64}$' and token = p_token and (expires_at is null or expires_at > now())
$$;

-- What the client's page shows. Null for a wrong token; {state: expired} once closed.
create function public.client_view(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare l public.client_links; r public.requests; c public.clients; q public.quotes; o public.orders; paid bigint := 0;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return null; end if;
  select * into l from public.client_links where token = p_token;
  if l.id is null then return null; end if;
  if l.request_id is not null then select * into r from public.requests where id = l.request_id; end if;
  select * into c from public.clients
   where id = coalesce(r.client_id, (select client_id from public.quotes where id = l.quote_id));
  o := public.link_order(l.id);
  if l.expires_at is not null and l.expires_at <= now() then
    return jsonb_build_object('state', 'expired', 'lang', c.lang, 'number', coalesce(o.number, r.number));
  end if;

  -- the quote the client sees: the accepted one, else the latest sent, else the latest refused
  select * into q from public.quotes
   where id in (select public.link_quotes(l.id)) and status in ('accepted', 'sent', 'declined')
   order by (status = 'accepted') desc, (status = 'sent') desc, coalesce(sent_at, created_at) desc
   limit 1;
  if o.id is not null then select m.paid_c + m.held_c into paid from public.order_money(o.id) m; end if;

  return jsonb_build_object(
    'state', 'open',
    'lang', c.lang,
    -- the first name only: the page greets, it doesn't print an identity
    'name', split_part(btrim(c.name), ' ', 1),
    'expires_at', l.expires_at,
    'request', case when r.id is not null then jsonb_build_object('number', r.number, 'at', r.created_at, 'design', r.design) end,
    'quote', case when q.id is not null then jsonb_build_object(
      'id', q.id, 'number', q.number, 'status', q.status, 'total_c', q.total_c, 'deposit_pct', q.deposit_pct,
      'valid_until', q.valid_until, 'expired', coalesce(q.valid_until < public.today_local(), false),
      'lead_time', q.lead_time, 'note', q.note, 'sent_at', q.sent_at, 'decided_at', q.decided_at,
      'lines', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'label', label, 'detail', detail, 'qty', qty,
                  'unit_c', unit_c, 'discount_c', discount_c, 'design', design) order by position), '[]'::jsonb)
                  from public.quote_lines where quote_id = q.id)) end,
    'order', case when o.id is not null then jsonb_build_object(
      'number', o.number, 'status', o.status, 'agreed_c', o.agreed_c, 'deposit_c', o.deposit_c,
      -- cash a courier holds is paid, from the client's side
      'paid_c', paid, 'due_on', o.due_on, 'lead_time', o.lead_time, 'at', o.created_at,
      'steps', (select coalesce(jsonb_agg(jsonb_build_object('to', e.meta ->> 'to', 'at', e.at) order by e.at), '[]'::jsonb)
                  from public.order_events e where e.order_id = o.id and e.kind = 'status'),
      'payments', (select coalesce(jsonb_agg(jsonb_build_object('kind', p.kind, 'method', p.method, 'amount_c', p.amount_c, 'on', p.received_on)
                  order by p.received_on, p.created_at), '[]'::jsonb)
                  from public.payments p where p.order_id = o.id and p.voided_at is null),
      'pay_link', (select pl.token from public.payment_links pl
                    where pl.order_id = o.id and pl.status = 'open' and pl.expires_at > now()
                    order by pl.created_at desc limit 1)) end
  );
end $$;

-- the client accepts the quote on their link
create function public.client_accept(p_token text, p_quote uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare l public.client_links; q public.quotes;
begin
  l := public.open_link(p_token);
  if l.id is null then raise exception 'link_closed' using errcode = 'P0001'; end if;
  if p_quote is null or p_quote not in (select public.link_quotes(l.id)) then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into q from public.quotes where id = p_quote for update;
  if q.status = 'accepted' then return (select number from public.orders where quote_id = q.id); end if;
  if q.status <> 'sent' then raise exception 'not_sent' using errcode = 'P0001'; end if;
  if q.valid_until is not null and q.valid_until < public.today_local() then raise exception 'expired' using errcode = 'P0001'; end if;
  return public.accept_quote_core(q.id, 'client');
end $$;

-- the client's "pay by card" button: the deposit still due, else the balance. An open
-- link for that same amount is reused, so tapping twice makes one link.
create function public.client_pay(p_token text) returns text
language plpgsql security definer set search_path = '' as $$
declare l public.client_links; o public.orders; m record; left_c bigint; dep_c bigint; k public.pay_kind; a bigint; tok text;
begin
  l := public.open_link(p_token);
  if l.id is null then raise exception 'link_closed' using errcode = 'P0001'; end if;
  o := public.link_order(l.id);
  if o.id is null then raise exception 'no_order' using errcode = 'P0001'; end if;
  if o.status = 'cancelled' then raise exception 'order_cancelled' using errcode = 'P0001'; end if;
  select * into m from public.order_money(o.id);
  left_c := o.agreed_c - m.paid_c - m.held_c;
  if left_c <= 0 then raise exception 'nothing_left' using errcode = 'P0001'; end if;
  dep_c := greatest(o.deposit_c - m.paid_c - m.held_c, 0);
  k := case when dep_c > 0 then 'deposit' else 'balance' end;
  a := case when dep_c > 0 then dep_c else left_c end;
  select token into tok from public.payment_links
   where order_id = o.id and status = 'open' and expires_at > now() + interval '1 hour' and kind = k and amount_c = a
   order by created_at desc limit 1;
  if tok is not null then return tok; end if;
  return public.create_payment_link_core(o.id, k, a, 7, 'client');
end $$;

-- The team's side ---------------------------------------------------------------------------
-- the link of a quote or of an order, for the admin pages
create function public.client_link_for(p_quote uuid, p_order uuid) returns table (id uuid, token text, expires_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare qid uuid := p_quote; l public.client_links;
begin
  perform public.check_team();
  if qid is null then select o.quote_id into qid from public.orders o where o.id = p_order; end if;
  if qid is null then return; end if;
  l := public.link_of_quote(qid);
  if l.id is null then return; end if;
  return query select l.id, l.token, l.expires_at;
end $$;

-- manager: keep a delivered client's link open longer
create function public.extend_client_link(p_link uuid, p_days integer) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare l public.client_links; t timestamptz;
begin
  perform public.check_team();
  if not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;
  if p_days is null or p_days < 1 or p_days > 365 then raise exception 'bad_days' using errcode = 'P0001'; end if;
  select * into l from public.client_links where id = p_link for update;
  if l.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if l.expires_at is null then return null; end if;
  update public.client_links set expires_at = greatest(l.expires_at, now()) + make_interval(days => p_days)
   where id = l.id returning expires_at into t;
  return t;
end $$;

-- manager: a link that went to the wrong person stops; the thread gets a new one
create function public.reset_client_link(p_link uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare tok text;
begin
  perform public.check_team();
  if not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;
  update public.client_links set token = public.new_token() where id = p_link returning token into tok;
  if tok is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  return tok;
end $$;

-- Rights ------------------------------------------------------------------------------------
alter table public.client_links enable row level security;
create policy "team reads client links" on public.client_links for select to authenticated using (public.is_team());
revoke all on public.client_links from anon, authenticated;
grant select (id, token, request_id, quote_id, expires_at, created_at) on public.client_links to authenticated;

-- internal helpers
do $$
declare f text;
begin
  foreach f in array array[
    'new_token()', 'quote_root(uuid)', 'link_of_quote(uuid)', 'link_quotes(uuid)', 'link_order(uuid)', 'open_link(text)',
    'accept_quote_core(uuid, text)', 'create_payment_link_core(uuid, public.pay_kind, bigint, integer, text)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['client_view(text)', 'client_accept(text, uuid)', 'client_pay(text)'] loop
    execute format('revoke execute on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
  foreach f in array array['client_link_for(uuid, uuid)', 'extend_client_link(uuid, integer)', 'reset_client_link(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- our server finds a thread's link when it sends a stage e-mail
grant execute on function public.link_of_quote(uuid) to service_role;
