-- CON-387, ADR 0035: a client's review may carry one photo of the piece at home. It stays in a
-- private bucket until the manager approves the review and the client agreed to publication; the
-- site then shows a clean copy under another random name. The manager may fix a typo (the client's
-- own words are kept). Reviews of a product show on its page, with a rating from those only. The
-- automatic ask waits a week, and the team sees who is waiting for one.

alter table public.reviews
  -- the clean photo in the private bucket (WebP, no metadata), set only through client_review_photo
  add column photo text check (photo ~ '^[0-9a-f-]{36}\.webp$'),
  -- its public copy, made by the server once approved and published; another random name
  add column photo_public text unique check (photo_public ~ '^[0-9a-f-]{36}\.webp$'),
  add column photo_w integer check (photo_w between 1 and 4000),
  add column photo_h integer check (photo_h between 1 and 4000),
  -- what the client wrote, kept the first time the atelier corrects the text
  add column client_text text check (char_length(client_text) <= 1500),
  add constraint reviews_public_photo check (photo_public is null or (photo is not null and photo_w is not null and photo_h is not null));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('review-photos', 'review-photos', false, 5242880, array['image/webp']),
  ('review-photos-public', 'review-photos-public', true, 5242880, array['image/webp'])
on conflict (id) do nothing;
-- no storage policy on either: only the service role writes, reads and signs

-- the manager may now correct the words (a typo); the client's own stay in client_text
grant update (text) on public.reviews to authenticated;

create or replace function public.review_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status then new.decided_at := case when new.status = 'new' then null else now() end; end if;
  if new.reply is distinct from old.reply then
    new.reply := nullif(btrim(new.reply), '');
    new.replied_at := case when new.reply is null then null else now() end;
  end if;
  -- a signed-in person changed the words: keep the client's, once (the client's own link has no uid)
  if new.text is distinct from old.text and auth.uid() is not null then
    new.text := nullif(btrim(new.text), '');
    if new.text is null then raise exception 'empty_text' using errcode = 'P0001'; end if;
    if old.client_text is null then new.client_text := old.text; end if;
  end if;
  return new;
end $$;

-- The client's review, as before; correcting it again makes the words theirs again.
create or replace function public.client_review(p_token text, p_stars integer, p_text text, p_publish boolean) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare l public.client_links; o public.orders; c public.clients; t text := nullif(btrim(coalesce(p_text, '')), ''); rv public.reviews;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into l from public.client_links where token = p_token;
  if l.id is null or (l.expires_at is not null and l.expires_at <= now()) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p_stars is null or p_stars not between 1 and 5 then raise exception 'bad_stars' using errcode = 'P0001'; end if;
  if char_length(t) > 1500 then raise exception 'too_long' using errcode = 'P0001'; end if;
  o := public.link_order(l.id);
  if o.id is null or o.status not in ('delivered', 'done') then raise exception 'not_delivered' using errcode = 'P0001'; end if;
  if not public.take_rate_limit('review:' || l.id::text, 10, interval '1 hour') then raise exception 'rate_limited' using errcode = 'P0001'; end if;
  select * into c from public.clients where id = o.client_id;
  select * into rv from public.reviews where order_id = o.id;
  if rv.id is not null and rv.status <> 'new' then raise exception 'review_locked' using errcode = 'P0001'; end if;
  insert into public.reviews (order_id, client_id, stars, text, lang, author, city, publish)
  values (o.id, c.id, p_stars, t,
          case when t ~ '[؀-ۿ]' then 'ar' when c.lang in ('fr', 'en') then c.lang else 'fr' end,
          left(coalesce(nullif(split_part(btrim(c.name), ' ', 1), ''), 'Client'), 60), left(nullif(btrim(c.city), ''), 60),
          coalesce(p_publish, false))
  on conflict (order_id) do update
    set stars = excluded.stars, text = excluded.text, lang = excluded.lang, publish = excluded.publish, created_at = now(), client_text = null;
  return o.number;
end $$;

-- The photo of a review still waiting, from the client's link. Only the server calls it, after
-- cleaning and storing the file; null takes the photo away. Returns the name it replaced.
create function public.client_review_photo(p_token text, p_photo text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare l public.client_links; o public.orders; rv public.reviews;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p_photo is not null and p_photo !~ '^[0-9a-f-]{36}\.webp$' then raise exception 'bad_photo' using errcode = 'P0001'; end if;
  select * into l from public.client_links where token = p_token;
  if l.id is null or (l.expires_at is not null and l.expires_at <= now()) then raise exception 'not_found' using errcode = 'P0001'; end if;
  o := public.link_order(l.id);
  if o.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into rv from public.reviews where order_id = o.id for update;
  if rv.id is null then raise exception 'no_review' using errcode = 'P0001'; end if;
  if rv.status <> 'new' then raise exception 'review_locked' using errcode = 'P0001'; end if;
  update public.reviews set photo = p_photo where id = rv.id;
  return rv.photo;
end $$;
revoke execute on function public.client_review_photo(text, text) from public, anon, authenticated;
grant execute on function public.client_review_photo(text, text) to service_role;

-- The client's page says whether their review carries a photo (the reviews layer of client_view).
create or replace function public.client_view_reviews(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb := public.client_view_core(p_token); l public.client_links; o public.orders; rv public.reviews;
begin
  if v is null or v ->> 'state' <> 'open' then return v; end if;
  select * into l from public.client_links where token = p_token;
  o := public.link_order(l.id);
  if o.id is null or o.status not in ('delivered', 'done') then return v || jsonb_build_object('can_review', false); end if;
  select * into rv from public.reviews where order_id = o.id;
  return v || jsonb_build_object(
    'can_review', rv.id is null or rv.status = 'new',
    'review', case when rv.id is not null then jsonb_build_object(
      'stars', rv.stars, 'text', rv.text, 'publish', rv.publish, 'status', rv.status, 'reply', rv.reply, 'at', rv.created_at,
      'photo', rv.photo is not null) end);
end $$;

-- What the site shows, as before, with the public photo of each review when there is one.
create or replace function public.public_reviews() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'count', (select count(*) from public.reviews r join public.clients c on c.id = r.client_id
               where r.status = 'approved' and r.publish and not c.demo),
    'avg', (select round(avg(r.stars)::numeric, 1) from public.reviews r join public.clients c on c.id = r.client_id
             where r.status = 'approved' and r.publish and not c.demo),
    'items', (select coalesce(jsonb_agg(x order by x ->> 'at' desc), '[]'::jsonb) from (
      select jsonb_build_object('stars', r.stars, 'text', r.text, 'lang', r.lang, 'author', r.author, 'city', r.city,
                                'reply', r.reply, 'at', r.created_at,
                                'photo', case when r.photo_public is not null then
                                  jsonb_build_object('path', r.photo_public, 'w', r.photo_w, 'h', r.photo_h) end) as x
        from public.reviews r join public.clients c on c.id = r.client_id
       where r.status = 'approved' and r.publish and not c.demo and r.text is not null
       order by r.created_at desc limit 12) s))
$$;

-- One product's reviews: approved, published, of orders holding that product (web orders keep
-- the product in the line's design). The page's rating comes from these, never the whole atelier's.
create function public.product_reviews(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with mine as (
    select r.* from public.reviews r join public.clients c on c.id = r.client_id
     where p_slug ~ '^[a-z0-9-]{2,80}$' and r.status = 'approved' and r.publish and not c.demo
       and exists (select 1 from public.order_items i where i.order_id = r.order_id and i.design ->> 'slug' = p_slug))
  select jsonb_build_object(
    'count', (select count(*) from mine),
    'avg', (select round(avg(stars)::numeric, 1) from mine),
    'items', (select coalesce(jsonb_agg(x order by x ->> 'at' desc), '[]'::jsonb) from (
      select jsonb_build_object('stars', m.stars, 'text', m.text, 'lang', m.lang, 'author', m.author, 'city', m.city,
                                'reply', m.reply, 'at', m.created_at,
                                'photo', case when m.photo_public is not null then
                                  jsonb_build_object('path', m.photo_public, 'w', m.photo_w, 'h', m.photo_h) end) as x
        from mine m where m.text is not null order by m.created_at desc limit 6) s))
$$;
revoke execute on function public.product_reviews(text) from public;
grant execute on function public.product_reviews(text) to anon, authenticated, service_role;

-- Who is waiting to be asked: delivered past the delay, within 30 days, no review yet. The team
-- sees it in the admin while the automatic ask is off (ADR 0035); `asked` says someone already did.
create function public.review_asks() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare w int;
begin
  if not (public.is_team() or public.can('sales.read')) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  select wait into w from public.automations where id = 'review_request';
  return (select coalesce(jsonb_agg(x order by x ->> 'delivered_at'), '[]'::jsonb) from (
    select jsonb_build_object('number', o.number, 'client', c.name, 'delivered_at', d.at,
      'asked', exists (select 1 from public.automation_sends s where s.key = 'review_request' and s.subject = o.id::text)
            or exists (select 1 from public.order_events e where e.order_id = o.id
                        and ((e.kind = 'whatsapp' and (e.body = 'Avis demandé sur WhatsApp' or (coalesce((e.meta ->> 'auto')::boolean, false) and e.body like '%#avis%')))
                          or (e.kind = 'email' and coalesce((e.meta ->> 'review')::boolean, false))))) as x
      from public.orders o join public.clients c on c.id = o.client_id
      cross join lateral (select min(x.delivered_at) as at from public.deliveries x
                           where x.order_id = o.id and x.status = 'delivered') d
     where o.status in ('delivered', 'done') and not c.demo and not c.blocked
       and d.at is not null
       and d.at <= now() - make_interval(days => coalesce(w, 7))
       and d.at > now() - interval '30 days'
       and not exists (select 1 from public.reviews rv where rv.order_id = o.id)
     order by d.at limit 50) s);
end $$;
revoke execute on function public.review_asks() from public, anon;
grant execute on function public.review_asks() to authenticated;

-- a week after delivery, as CON-387 asks; a delay someone already chose stays
update public.automations set wait = 7 where id = 'review_request' and wait = 5;
