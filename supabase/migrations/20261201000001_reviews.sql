-- Phase 9b: reviews. Once an order is delivered, the client can leave a review on their private
-- link. Reviews land in the admin; the manager approves, hides or replies; the site shows only
-- the approved ones whose author agreed to have them published. A new automation asks for the
-- review a few days after delivery.

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete restrict,
  client_id uuid not null references public.clients (id) on delete restrict,
  stars smallint not null check (stars between 1 and 5),
  text text check (char_length(text) <= 1500),
  -- the language it is written in: Arabic script is Arabic, else the client's language
  lang text not null check (lang in ('fr', 'en', 'ar')),
  -- the client's first name and city, as shown on the site, taken when they wrote it
  author text not null check (char_length(author) between 1 and 60),
  city text check (char_length(city) <= 60),
  -- the client agreed to see it on the site, with that first name
  publish boolean not null default false,
  status text not null default 'new' check (status in ('new', 'approved', 'hidden')),
  decided_at timestamptz,
  reply text check (char_length(reply) <= 1500),
  replied_at timestamptz,
  created_at timestamptz not null default now(),
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index reviews_status on public.reviews (status, created_at desc);

create function public.review_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status then new.decided_at := case when new.status = 'new' then null else now() end; end if;
  if new.reply is distinct from old.reply then
    new.reply := nullif(btrim(new.reply), '');
    new.replied_at := case when new.reply is null then null else now() end;
  end if;
  return new;
end $$;
create trigger reviews_stamp before update on public.reviews for each row execute function public.review_stamp();
create trigger reviews_version before update on public.reviews for each row execute function public.bump_version();
create trigger reviews_activity after insert or update or delete on public.reviews for each row execute function public.log_activity();

alter table public.reviews enable row level security;
create policy "team reads reviews" on public.reviews
  for select to authenticated using (public.auth_role() is not null);
create policy "manager decides reviews" on public.reviews
  for update to authenticated using (public.is_manager()) with check (public.is_manager());
revoke all on public.reviews from anon, authenticated;
grant select on public.reviews to authenticated;
grant update (status, reply) on public.reviews to authenticated;

-- The client writes (or corrects, until the atelier decides) the review of their delivered order.
create function public.client_review(p_token text, p_stars integer, p_text text, p_publish boolean) returns text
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
    set stars = excluded.stars, text = excluded.text, lang = excluded.lang, publish = excluded.publish, created_at = now();
  return o.number;
end $$;
revoke execute on function public.client_review(text, integer, text, boolean) from public;
grant execute on function public.client_review(text, integer, text, boolean) to anon, authenticated, service_role;

-- The client's page also says whether they can leave a review, and shows theirs with the reply.
alter function public.client_view(text) rename to client_view_core;
revoke execute on function public.client_view_core(text) from public, anon, authenticated;
create function public.client_view(p_token text) returns jsonb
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
      'stars', rv.stars, 'text', rv.text, 'publish', rv.publish, 'status', rv.status, 'reply', rv.reply, 'at', rv.created_at) end);
end $$;
revoke execute on function public.client_view(text) from public;
grant execute on function public.client_view(text) to anon, authenticated, service_role;

-- What the site shows: approved reviews whose author agreed, with the first name and city only.
create function public.public_reviews() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'count', (select count(*) from public.reviews r join public.clients c on c.id = r.client_id
               where r.status = 'approved' and r.publish and not c.demo),
    'avg', (select round(avg(r.stars)::numeric, 1) from public.reviews r join public.clients c on c.id = r.client_id
             where r.status = 'approved' and r.publish and not c.demo),
    'items', (select coalesce(jsonb_agg(x order by x ->> 'at' desc), '[]'::jsonb) from (
      select jsonb_build_object('stars', r.stars, 'text', r.text, 'lang', r.lang, 'author', r.author, 'city', r.city,
                                'reply', r.reply, 'at', r.created_at) as x
        from public.reviews r join public.clients c on c.id = r.client_id
       where r.status = 'approved' and r.publish and not c.demo and r.text is not null
       order by r.created_at desc limit 12) s))
$$;
revoke execute on function public.public_reviews() from public;
grant execute on function public.public_reviews() to anon, authenticated, service_role;

-- The automation: ask for a review N days after delivery, once per order, at most 30 days late.
alter table public.automations drop constraint automations_id_check;
alter table public.automations add constraint automations_id_check
  check (id in ('auto_reply', 'unanswered', 'quote_followup', 'late_orders', 'balance_due', 'weekly_summary', 'review_request'));
alter table public.automations drop constraint automations_check;
alter table public.automations add constraint automations_check check (case id
  when 'unanswered' then wait between 1 and 168
  when 'quote_followup' then wait between 1 and 60
  when 'balance_due' then wait between 1 and 60
  when 'review_request' then wait between 1 and 60
  when 'late_orders' then wait between 5 and 20
  when 'weekly_summary' then wait between 5 and 20
  else wait = 0 end);
insert into public.automations (id, enabled, wait) values ('review_request', true, 5);

alter function public.automation_due(timestamptz) rename to automation_due_core;
create function public.automation_due(p_now timestamptz default now()) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb := public.automation_due_core(p_now); on_ boolean; w int;
begin
  select enabled, wait into on_, w from public.automations where id = 'review_request';
  return r || jsonb_build_object('review_request', case when on_ then (
    select coalesce(jsonb_agg(jsonb_build_object('subject', o.id, 'number', o.number, 'client', c.name, 'email', c.email,
                                                 'lang', c.lang, 'quote', o.quote_id, 'delivered_at', d.at) order by d.at), '[]')
      from public.orders o join public.clients c on c.id = o.client_id
      cross join lateral (select min(x.delivered_at) as at from public.deliveries x
                           where x.order_id = o.id and x.status = 'delivered') d
     where o.status in ('delivered', 'done') and not c.demo and not c.blocked
       and d.at is not null
       and d.at <= p_now - make_interval(days => w)
       and d.at > p_now - interval '30 days'
       and not exists (select 1 from public.reviews rv where rv.order_id = o.id)
       and not exists (select 1 from public.automation_sends s where s.key = 'review_request' and s.subject = o.id::text)
  ) else '[]'::jsonb end);
end $$;
revoke execute on function public.automation_due(timestamptz) from public, anon, authenticated;
revoke execute on function public.automation_due_core(timestamptz) from public, anon, authenticated;
grant execute on function public.automation_due(timestamptz) to service_role;

-- Removing the demo takes its clients' reviews (and their history) first.
alter function public.purge_demo() rename to purge_demo_core;
revoke execute on function public.purge_demo_core() from public, anon, authenticated;
create function public.purge_demo() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare ids uuid[];
begin
  if not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;
  select coalesce(array_agg(r.id), '{}') into ids from public.reviews r join public.clients c on c.id = r.client_id where c.demo;
  delete from public.reviews where id = any(ids);
  delete from public.activity where table_name = 'reviews' and row_id = any(select x::text from unnest(ids) x);
  return public.purge_demo_core();
end $$;
revoke execute on function public.purge_demo() from public, anon;
grant execute on function public.purge_demo() to authenticated, service_role;
