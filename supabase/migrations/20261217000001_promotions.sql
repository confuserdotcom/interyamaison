-- Promotions (CON-79, ADR 0006). One row per promotion. Only priceFor (lib/shop/pricing.ts) applies
-- them; no stacking: on each line the single biggest discount wins. A web order keeps a copy of the
-- promotion in shop_orders.lines (`was`, `promo`), so changing or switching off a promotion later
-- never changes a past order. Rows are never deleted: switch one off instead.

create table public.promotions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 80),
  -- everything, catalogue families, chosen products (slugs), or every made-to-measure estimate
  scope text not null check (scope in ('all', 'categories', 'products', 'custom')),
  categories text[] not null default '{}',
  products text[] not null default '{}',
  kind text not null check (kind in ('percent', 'amount')),
  -- percent: 1 to 90 (a guard against a typo, the owner can lift it); amount: dirhams off each piece
  value numeric(10, 2) not null check (value > 0 and (kind <> 'percent' or value <= 90)),
  starts_at timestamptz not null default now(),
  -- excluded; empty runs until switched off
  ends_at timestamptz check (ends_at is null or ends_at > starts_at),
  -- upper-case letters and digits; a promotion with a code applies only when the visitor typed it
  code text unique check (code is null or code ~ '^[A-Z0-9]{3,24}$'),
  active boolean not null default true,
  -- the line shown on the site while it runs (CON-81)
  banner jsonb not null default '{}'::jsonb,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  check (scope <> 'categories' or cardinality(categories) > 0),
  check (scope <> 'products' or cardinality(products) > 0)
);

comment on table public.promotions is 'Discounts applied by priceFor only (ADR 0006). Never deleted: switch off with active = false.';

-- who changed it last, and when; the version lets the admin screen refuse a stale save (CON-80)
create function public.promotions_touch() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  new.version := old.version + 1;
  new.created_at := old.created_at;
  return new;
end $$;
create trigger promotions_touch before update on public.promotions for each row execute function public.promotions_touch();

alter table public.promotions enable row level security;

-- Visitors see only what is running for everyone: on, no code, started, not ended. A planned sale
-- stays private until its day, and a code is never listed, so it cannot be read from the browser;
-- the checkout looks one up on the server. (The shop caches this list for 5 minutes, so a sale may
-- show up to 5 minutes after it starts.)
create policy "everyone reads running public promotions" on public.promotions for select to anon, authenticated
  using (active and code is null and starts_at <= now() and (ends_at is null or ends_at > now()));
create policy "team reads promotions" on public.promotions for select to authenticated
  using (public.is_team() or public.can('catalogue.write'));
create policy "catalogue adds promotions" on public.promotions for insert to authenticated
  with check (public.can('catalogue.write'));
create policy "catalogue changes promotions" on public.promotions for update to authenticated
  using (public.can('catalogue.write')) with check (public.can('catalogue.write'));
-- no delete policy: past orders point at these rows

revoke all on public.promotions from anon, authenticated;
grant select on public.promotions to anon, authenticated;
grant insert, update on public.promotions to authenticated;

-- convert_shop_order: a line bought with a promotion becomes "list price, minus discount", so the
-- atelier order and its invoice show the discount. The total is unchanged: unit_c·qty − discount_c
-- is still what the website charged. Lines without a promotion are copied exactly as before.
-- Its own name: supabase runs every migration in one session, and earlier ones left a 4-argument
-- pg_temp.swap behind, so a second "swap" would make the call ambiguous.
create or replace function pg_temp.swap_promo(p_fn regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare src text := pg_get_functiondef(p_fn);
begin
  if position(p_old in src) = 0 or position(p_old in substr(src, position(p_old in src) + 1)) > 0 then
    raise exception '% must hold exactly one copy of: %', p_fn, p_old;
  end if;
  execute replace(src, p_old, p_new);
end $$;

select pg_temp.swap_promo('public.convert_shop_order(text, integer, text)',
  'insert into public.order_items (order_id, position, kind, label, detail, qty, unit_c, design)
  select o.id, l.n::integer,',
  'insert into public.order_items (order_id, position, kind, label, detail, qty, unit_c, discount_c, design)
  select o.id, l.n::integer,');
select pg_temp.swap_promo('public.convert_shop_order(text, integer, text)',
  '(l.v ->> ''qty'')::integer, (l.v ->> ''unit'')::bigint * 100,',
  -- `was` is the list price the promotion started from; never below what was charged
  '(l.v ->> ''qty'')::integer, greatest(coalesce((l.v ->> ''was'')::bigint, 0), (l.v ->> ''unit'')::bigint) * 100,
         (l.v ->> ''qty'')::bigint * (greatest(coalesce((l.v ->> ''was'')::bigint, 0), (l.v ->> ''unit'')::bigint) - (l.v ->> ''unit'')::bigint) * 100,');
select pg_temp.swap_promo('public.convert_shop_order(text, integer, text)',
  '''image'', l.v -> ''image'')',
  '''image'', l.v -> ''image'', ''promo'', l.v -> ''promo'')');
