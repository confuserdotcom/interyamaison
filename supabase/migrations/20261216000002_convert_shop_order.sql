-- "Convert to atelier order" (CON-24, ADR 0002): a web order becomes an atelier order, so a piece
-- bought online reaches production, delivery, invoices and after-sales without being typed again.
--
-- Rules:
-- - Never re-priced. The website already priced every line on the server (priceFor); the amounts
--   are copied as charged, dirhams to centimes. If the stored lines do not add up to the stored
--   total, nothing is created: something is wrong and a person must look.
-- - Once. orders.shop_order_id is unique; a second call returns the atelier order made the first time.
-- - All or nothing: client, order, items and event are written in one function call.
-- - Money already taken on the website is not written into payments here. The website only keeps
--   a running "paid" figure, without method or date, so the team records it in the atelier order's
--   payments themselves; the screen says so.
--
-- p_phone is the client's phone in E.164, already normalised by the server (lib/admin/phone.ts
-- toE164), or null when the number on the web order cannot be read.

create function public.convert_shop_order(p_ref text, p_version integer, p_phone text) returns text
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
  select coalesce(sum((l ->> 'qty')::bigint * (l ->> 'unit')::bigint), 0) into v_lines_c
    from jsonb_array_elements(so.lines) l;
  if jsonb_array_length(so.lines) = 0 or v_lines_c <> so.subtotal or so.subtotal + so.delivery <> so.total then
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
  values (public.next_number('C'), v_client, so.total::bigint * 100, least(so.deposit, so.total)::bigint * 100,
          left('Commande web ' || so.ref || '.' || coalesce(E'\n' || nullif(btrim(so.staff_note), ''), ''), 2000), so.id)
  returning * into o;

  -- one item per web line, then the delivery; the design keeps what the website knew about the piece
  insert into public.order_items (order_id, position, kind, label, detail, qty, unit_c, design)
  select o.id, l.n::integer, 'item', left(l.v ->> 'title', 200),
         nullif(concat_ws(' · ', nullif(l.v ->> 'detail', ''),
                          case when (l.v ->> 'estimate')::boolean then 'estimation web : prix à confirmer' end), ''),
         (l.v ->> 'qty')::integer, (l.v ->> 'unit')::bigint * 100,
         nullif(jsonb_strip_nulls(jsonb_build_object(
           'shop_line', l.v ->> 'id', 'slug', l.v -> 'slug', 'variant', l.v -> 'variant', 'finish', l.v -> 'finish',
           'config', l.v -> 'config', 'upload', l.v -> 'upload', 'image', l.v -> 'image')), '{}'::jsonb)
    from jsonb_array_elements(so.lines) with ordinality as l(v, n);
  if so.delivery > 0 then
    insert into public.order_items (order_id, position, kind, label, qty, unit_c)
    values (o.id, jsonb_array_length(so.lines) + 1, 'delivery', 'Livraison (' || so.zone || ')', 1, so.delivery::bigint * 100);
  end if;

  insert into public.order_events (order_id, kind, meta)
  values (o.id, 'created', jsonb_build_object('shop_order', so.ref, 'by', 'team', 'web_paid_c', so.paid::bigint * 100));
  return o.number;
end $$;

revoke execute on function public.convert_shop_order(text, integer, text) from public, anon;
grant execute on function public.convert_shop_order(text, integer, text) to authenticated;
