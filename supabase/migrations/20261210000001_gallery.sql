-- Phase 11: "Our work". Photos of delivered pieces, shown on the site only with the client's
-- agreement. The client says yes or no on their private link (or tells the team, who records it);
-- the team then picks photos of that order to publish. A published photo is a new, cleaned copy
-- (resized, no location or camera data) in a public bucket: the private originals never leave
-- the private bucket. Saying no later takes every photo of that order off the site.

alter table public.orders
  add column gallery_ok boolean,
  add column gallery_ok_at timestamptz,
  -- who recorded the answer: the client on their link, or the team for them
  add column gallery_ok_by text check (gallery_ok_by in ('client', 'team'));

create table public.gallery_photos (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null unique references public.order_photos (id) on delete restrict,
  order_id uuid not null references public.orders (id) on delete restrict,
  -- the cleaned copy in the public bucket
  path text not null unique check (path ~ '^[0-9a-f-]{36}\.webp$'),
  width integer not null check (width between 1 and 4000),
  height integer not null check (height between 1 and 4000),
  caption_fr text check (char_length(caption_fr) <= 140),
  caption_en text check (char_length(caption_en) <= 140),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index gallery_photos_order on public.gallery_photos (order_id);
create trigger gallery_photos_activity after insert or update or delete on public.gallery_photos for each row execute function public.log_activity();

alter table public.gallery_photos enable row level security;
create policy "team reads gallery" on public.gallery_photos for select to authenticated using (public.is_team());
revoke all on public.gallery_photos from anon, authenticated;
grant select on public.gallery_photos to authenticated;

-- the public copies; webp only, made by the server
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gallery', 'gallery', true, 5242880, array['image/webp'])
on conflict (id) do nothing;

-- Every change of answer goes here. A "no" takes the order's photos off the site and returns
-- their files, so the server deletes them from the public bucket.
create function public.gallery_answer(o public.orders, p_ok boolean, p_by text) returns text[]
language plpgsql security definer set search_path = '' as $$
declare gone text[] := '{}';
begin
  update public.orders set gallery_ok = p_ok, gallery_ok_at = now(), gallery_ok_by = p_by where id = o.id;
  if not p_ok then
    with d as (delete from public.gallery_photos where order_id = o.id returning path)
    select coalesce(array_agg(path), '{}') into gone from d;
  end if;
  insert into public.order_events (order_id, kind, meta)
  values (o.id, 'note', jsonb_build_object('gallery_ok', p_ok, 'by', p_by, 'removed', cardinality(gone)));
  return gone;
end $$;
revoke execute on function public.gallery_answer(public.orders, boolean, text) from public, anon, authenticated;

-- the team records what the client said (by phone, in the shop)
create function public.set_gallery_ok(p_order uuid, p_ok boolean) returns text[]
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  perform public.check_team();
  if p_ok is null then raise exception 'bad_answer' using errcode = 'P0001'; end if;
  select * into o from public.orders where id = p_order;
  if o.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  return public.gallery_answer(o, p_ok, 'team');
end $$;
revoke execute on function public.set_gallery_ok(uuid, boolean) from public, anon;
grant execute on function public.set_gallery_ok(uuid, boolean) to authenticated, service_role;

-- the client answers on their link, once the piece is delivered
create function public.client_gallery(p_token text, p_ok boolean) returns text[]
language plpgsql volatile security definer set search_path = '' as $$
declare l public.client_links; o public.orders;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into l from public.client_links where token = p_token;
  if l.id is null or (l.expires_at is not null and l.expires_at <= now()) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p_ok is null then raise exception 'bad_answer' using errcode = 'P0001'; end if;
  o := public.link_order(l.id);
  if o.id is null or o.status not in ('delivered', 'done') then raise exception 'not_delivered' using errcode = 'P0001'; end if;
  if not public.take_rate_limit('gallery:' || l.id::text, 10, interval '1 hour') then raise exception 'rate_limited' using errcode = 'P0001'; end if;
  return public.gallery_answer(o, p_ok, 'client');
end $$;
revoke execute on function public.client_gallery(text, boolean) from public;
grant execute on function public.client_gallery(text, boolean) to anon, authenticated, service_role;

-- The server has put the cleaned copy in the public bucket; this records it. Refused unless the
-- client said yes and the order is delivered, so a copy made too early is deleted by the caller.
create function public.publish_gallery_photo(p_photo uuid, p_path text, p_width integer, p_height integer,
                                             p_caption_fr text, p_caption_en text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare ph public.order_photos; o public.orders; gid uuid;
begin
  perform public.check_team();
  select * into ph from public.order_photos where id = p_photo;
  if ph.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into o from public.orders where id = ph.order_id;
  if o.status not in ('delivered', 'done') then raise exception 'not_delivered' using errcode = 'P0001'; end if;
  if o.gallery_ok is not true then raise exception 'no_consent' using errcode = 'P0001'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'gallery' and name = p_path) then
    raise exception 'bad_photo' using errcode = 'P0001';
  end if;
  insert into public.gallery_photos (photo_id, order_id, path, width, height, caption_fr, caption_en)
  values (ph.id, o.id, p_path, p_width, p_height, nullif(btrim(p_caption_fr), ''), nullif(btrim(p_caption_en), ''))
  returning id into gid;
  return gid;
exception when unique_violation then
  raise exception 'already_published' using errcode = 'P0001';
end $$;
revoke execute on function public.publish_gallery_photo(uuid, text, integer, integer, text, text) from public, anon;
grant execute on function public.publish_gallery_photo(uuid, text, integer, integer, text, text) to authenticated, service_role;

-- takes one photo off the site; returns its file for the server to delete
create function public.unpublish_gallery_photo(p_photo uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare p text;
begin
  perform public.check_team();
  delete from public.gallery_photos where photo_id = p_photo returning path into p;
  if p is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  return p;
end $$;
revoke execute on function public.unpublish_gallery_photo(uuid) from public, anon;
grant execute on function public.unpublish_gallery_photo(uuid) to authenticated, service_role;

-- What the site shows: no names, no order numbers, no city; newest first.
create function public.public_gallery() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('path', g.path, 'width', g.width, 'height', g.height,
                                               'fr', g.caption_fr, 'en', g.caption_en) order by g.created_at desc), '[]'::jsonb)
    from public.gallery_photos g
    join public.orders o on o.id = g.order_id
    join public.clients c on c.id = o.client_id
   where o.gallery_ok and not c.demo
$$;
revoke execute on function public.public_gallery() from public;
grant execute on function public.public_gallery() to anon, authenticated, service_role;

-- The client's page says whether it may ask, and what they answered.
alter function public.client_view(text) rename to client_view_reviews;
revoke execute on function public.client_view_reviews(text) from public, anon, authenticated;
create function public.client_view(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb := public.client_view_reviews(p_token); l public.client_links; o public.orders;
begin
  if v is null or v ->> 'state' <> 'open' then return v; end if;
  select * into l from public.client_links where token = p_token;
  o := public.link_order(l.id);
  if o.id is null or o.status not in ('delivered', 'done') then return v; end if;
  return v || jsonb_build_object('gallery', jsonb_build_object('ok', o.gallery_ok));
end $$;
revoke execute on function public.client_view(text) from public;
grant execute on function public.client_view(text) to anon, authenticated, service_role;

-- Demo orders: their gallery rows go before the photos they point to.
alter function public.purge_demo() rename to purge_demo_reviews;
revoke execute on function public.purge_demo_reviews() from public, anon, authenticated;
create function public.purge_demo() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare ids uuid[];
begin
  if not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;
  select coalesce(array_agg(g.id), '{}') into ids from public.gallery_photos g
    join public.orders o on o.id = g.order_id join public.clients c on c.id = o.client_id where c.demo;
  delete from public.gallery_photos where id = any(ids);
  delete from public.activity where table_name = 'gallery_photos' and row_id = any(select x::text from unnest(ids) x);
  return public.purge_demo_reviews();
end $$;
revoke execute on function public.purge_demo() from public, anon;
grant execute on function public.purge_demo() to authenticated, service_role;
