-- Phase 5a: production.
-- Each mirror of an order (an order item of kind "item") gets its workshop steps,
-- chosen from its design: no LED step without LED, no anti-fog step without it,
-- no frame step for a frameless mirror. Staff tick steps on their phone; the first
-- tick puts the order in production and the last one makes it ready, so the
-- client's link moves without anyone touching the order's step by hand.
-- Workshop photos sit in a private storage bucket; only our server hands out
-- short-lived links to them, to the team and, for the photos it may see, the client.

create type public.step_kind as enum ('cut', 'frame', 'glass', 'led', 'antifog', 'check', 'pack');

create table public.production_steps (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  item_id uuid not null references public.order_items (id) on delete restrict,
  step public.step_kind not null,
  done_at timestamptz,
  done_by uuid references public.profiles (id) on delete set null,
  unique (item_id, step)
);
create index production_steps_order on public.production_steps (order_id);
create trigger production_steps_activity after insert or update or delete on public.production_steps for each row execute function public.log_activity();

create table public.order_photos (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  item_id uuid references public.order_items (id) on delete restrict,
  step public.step_kind,
  path text not null unique check (path ~ '^orders/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  -- the client sees it on the link unless the team hides it
  shown boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null
);
create index order_photos_order on public.order_photos (order_id);
create trigger order_photos_activity after insert or update or delete on public.order_photos for each row execute function public.log_activity();

-- The steps a design needs, in workshop order. A line typed by hand (no design)
-- gets the common steps; the team can add or remove any of them.
create function public.steps_for(p_design jsonb) returns public.step_kind[]
language sql immutable set search_path = '' as $$
  select array_remove(array[
    'cut'::public.step_kind,
    case when coalesce(p_design #>> '{spec,frame}', '') <> 'none' then 'frame'::public.step_kind end,
    'glass'::public.step_kind,
    case when coalesce(p_design #>> '{spec,led}', 'none') <> 'none' then 'led'::public.step_kind end,
    case when coalesce((p_design #>> '{spec,antifog}')::boolean, false) then 'antifog'::public.step_kind end,
    'check'::public.step_kind,
    'pack'::public.step_kind
  ], null)
$$;

create function public.item_steps() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'item' then
    insert into public.production_steps (order_id, item_id, step)
    select new.order_id, new.id, s from unnest(public.steps_for(new.design)) s
    on conflict do nothing;
  end if;
  return null;
end $$;
create trigger order_items_steps after insert on public.order_items for each row execute function public.item_steps();

-- orders made before this migration, still in the workshop
insert into public.production_steps (order_id, item_id, step)
select i.order_id, i.id, s
  from public.order_items i
  join public.orders o on o.id = i.order_id
  cross join lateral unnest(public.steps_for(i.design)) s
 where i.kind = 'item' and o.status in ('confirmed', 'in_production', 'on_hold')
on conflict do nothing;

-- An order's work: its mirrors and their steps, in workshop order.
create function public.order_work(p_order uuid, p_client boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', case when p_client then null else i.id end,
           'label', i.label, 'qty', i.qty,
           'steps', (select coalesce(jsonb_agg(jsonb_build_object(
                       'id', case when p_client then null else s.id end,
                       'step', s.step, 'done_at', s.done_at,
                       'done_by', case when p_client then null else s.done_by end) order by s.step), '[]'::jsonb)
                       from public.production_steps s where s.item_id = i.id))
           order by i.position), '[]'::jsonb)
    from public.order_items i
   where i.order_id = p_order and i.kind = 'item'
$$;

-- Tick or untick a step. The first tick starts production; the last makes the
-- order ready; unticking a step of a ready order puts it back in production.
-- Returns the order's step before and after, so our server can tell the client.
create function public.tick_step(p_step uuid, p_done boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.production_steps; o public.orders; i public.order_items; nxt public.order_status; left_n integer;
begin
  perform public.check_team();
  select * into s from public.production_steps where id = p_step;
  if s.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into o from public.orders where id = s.order_id for update;
  if o.status = 'cancelled' then raise exception 'order_cancelled' using errcode = 'P0001'; end if;
  select * into i from public.order_items where id = s.item_id;
  nxt := o.status;

  if p_done is distinct from (s.done_at is not null) then
    update public.production_steps
       set done_at = case when p_done then now() end, done_by = case when p_done then auth.uid() end
     where id = s.id;
    insert into public.order_events (order_id, kind, meta)
    values (o.id, 'step', jsonb_build_object('step', s.step, 'item', i.label, 'done', p_done));

    select count(*) into left_n from public.production_steps where order_id = o.id and done_at is null;
    if p_done and left_n = 0 and o.status in ('confirmed', 'in_production') then nxt := 'ready';
    elsif p_done and o.status = 'confirmed' then nxt := 'in_production';
    elsif not p_done and o.status = 'ready' then nxt := 'in_production';
    end if;
    if nxt <> o.status then update public.orders set status = nxt where id = o.id; end if;
  end if;
  return jsonb_build_object('number', o.number, 'from', o.status, 'to', nxt);
end $$;

-- Which steps an item goes through: add the missing ones, drop the ones not done.
create function public.set_item_steps(p_item uuid, p_steps public.step_kind[]) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.order_items; o public.orders;
begin
  perform public.check_team();
  select * into i from public.order_items where id = p_item and kind = 'item';
  if i.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into o from public.orders where id = i.order_id for update;
  if o.status = 'cancelled' then raise exception 'order_cancelled' using errcode = 'P0001'; end if;
  if coalesce(cardinality(p_steps), 0) = 0 then raise exception 'no_steps' using errcode = 'P0001'; end if;
  delete from public.production_steps where item_id = i.id and done_at is null and step <> all (p_steps);
  insert into public.production_steps (order_id, item_id, step)
  select i.order_id, i.id, s from unnest(p_steps) s on conflict do nothing;
end $$;

-- A photo our server uploaded to the bucket, now attached to its order.
create function public.add_order_photo(p_order uuid, p_path text, p_item uuid, p_step public.step_kind) returns uuid
language plpgsql security definer set search_path = '' as $$
declare o public.orders; pid uuid;
begin
  perform public.check_team();
  select * into o from public.orders where id = p_order;
  if o.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p_path is null or p_path not like 'orders/' || o.id || '/%' then raise exception 'bad_photo' using errcode = 'P0001'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'work' and name = p_path) then
    raise exception 'bad_photo' using errcode = 'P0001';
  end if;
  if p_item is not null and not exists (select 1 from public.order_items where id = p_item and order_id = o.id) then
    raise exception 'bad_photo' using errcode = 'P0001';
  end if;
  insert into public.order_photos (order_id, item_id, step, path) values (o.id, p_item, p_step, p_path)
  on conflict (path) do nothing returning id into pid;
  if pid is not null then
    insert into public.order_events (order_id, kind, meta) values (o.id, 'photo', jsonb_build_object('step', p_step));
  end if;
  return pid;
end $$;

-- Hide a photo from the client, or show it again.
create function public.show_order_photo(p_photo uuid, p_shown boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.check_team();
  update public.order_photos set shown = coalesce(p_shown, true) where id = p_photo;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
end $$;

-- The client's page also shows the work and the photos it may see.
create or replace function public.client_view(p_token text) returns jsonb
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

  select * into q from public.quotes
   where id in (select public.link_quotes(l.id)) and status in ('accepted', 'sent', 'declined')
   order by (status = 'accepted') desc, (status = 'sent') desc, coalesce(sent_at, created_at) desc
   limit 1;
  if o.id is not null then select m.paid_c + m.held_c into paid from public.order_money(o.id) m; end if;

  return jsonb_build_object(
    'state', 'open',
    'lang', c.lang,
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
      'paid_c', paid, 'due_on', o.due_on, 'lead_time', o.lead_time, 'at', o.created_at,
      'steps', (select coalesce(jsonb_agg(jsonb_build_object('to', e.meta ->> 'to', 'at', e.at) order by e.at), '[]'::jsonb)
                  from public.order_events e where e.order_id = o.id and e.kind = 'status'),
      'payments', (select coalesce(jsonb_agg(jsonb_build_object('kind', p.kind, 'method', p.method, 'amount_c', p.amount_c, 'on', p.received_on)
                  order by p.received_on, p.created_at), '[]'::jsonb)
                  from public.payments p where p.order_id = o.id and p.voided_at is null),
      'pay_link', (select pl.token from public.payment_links pl
                    where pl.order_id = o.id and pl.status = 'open' and pl.expires_at > now()
                    order by pl.created_at desc limit 1),
      'work', public.order_work(o.id, true),
      'photos', (select coalesce(jsonb_agg(jsonb_build_object('path', ph.path, 'step', ph.step, 'at', ph.created_at)
                  order by ph.created_at), '[]'::jsonb)
                  from public.order_photos ph where ph.order_id = o.id and ph.shown)) end
  );
end $$;

-- The workshop board: open orders with their progress.
create view public.production_board with (security_invoker = true) as
select o.id, o.number, o.status, o.due_on, o.created_at, o.version, c.name as client_name,
       (select count(*) from public.production_steps s where s.order_id = o.id)::integer as steps_n,
       (select count(*) from public.production_steps s where s.order_id = o.id and s.done_at is not null)::integer as done_n,
       (select count(*) from public.order_items i where i.order_id = o.id and i.kind = 'item')::integer as items_n
  from public.orders o join public.clients c on c.id = o.client_id
 where o.status in ('confirmed', 'in_production', 'ready', 'on_hold');

-- Storage: one private bucket, only our server reads and writes it.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('work', 'work', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
  end if;
end $$;

-- Rights ------------------------------------------------------------------------------------
alter table public.production_steps enable row level security;
alter table public.order_photos enable row level security;
create policy "team reads steps" on public.production_steps for select to authenticated using (public.is_team());
create policy "team reads photos" on public.order_photos for select to authenticated using (public.is_team());
revoke all on public.production_steps, public.order_photos, public.production_board from anon, authenticated;
grant select on public.production_steps, public.order_photos, public.production_board to authenticated;

revoke execute on function public.item_steps() from public, anon, authenticated;
revoke execute on function public.order_work(uuid, boolean) from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array[
    'tick_step(uuid, boolean)', 'set_item_steps(uuid, public.step_kind[])',
    'add_order_photo(uuid, text, uuid, public.step_kind)', 'show_order_photo(uuid, boolean)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
