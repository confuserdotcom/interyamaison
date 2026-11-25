-- Shop: catalogue, settings, orders, leads, reviews, uploads.
-- Orders and leads are written only by the server (service key) after it has
-- checked and re-priced them; the team reads and works them from the admin.

-- Products ------------------------------------------------------------------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,80}$'),
  category text not null check (category in ('miroirs', 'neons', 'bois', 'papier-peint', 'tableaux', 'sur-mesure')),
  position integer not null default 100,
  active boolean not null default true,
  featured boolean not null default false,
  -- the whole product in the shape of lib/shop/catalog.ts (name, kind, variants, finishes, images, ...)
  data jsonb not null,
  created_at timestamptz not null default now(),
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index products_listing on public.products (category, position) where active;
create trigger products_version before update on public.products for each row execute function public.bump_version();
create trigger products_activity after insert or update or delete on public.products for each row execute function public.log_activity();

-- Shop settings (one row: rates, deposit, delivery zones, payment details) ----
create table public.shop_settings (
  id smallint primary key default 1 check (id = 1),
  data jsonb not null default '{}',
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.shop_settings (data) values ('{}');
create trigger shop_settings_version before update on public.shop_settings for each row execute function public.bump_version();
create trigger shop_settings_activity after update on public.shop_settings for each row execute function public.log_activity();

-- Shop orders (web checkouts) ---------------------------------------------
create type public.shop_order_status as enum ('new', 'confirmed', 'deposit_paid', 'in_production', 'ready', 'delivered', 'cancelled');
create type public.shop_payment_status as enum ('unpaid', 'deposit_paid', 'paid', 'refunded');

create table public.shop_orders (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  created_at timestamptz not null default now(),
  status public.shop_order_status not null default 'new',
  payment_method text not null,
  payment_status public.shop_payment_status not null default 'unpaid',
  lang text not null default 'fr',
  customer_name text not null,
  phone text not null,
  email text,
  city text not null,
  address text,
  zone text not null,
  note text,
  lines jsonb not null,
  subtotal integer not null,
  delivery integer not null,
  total integer not null,
  deposit integer not null default 0,
  paid integer not null default 0,
  has_estimate boolean not null default false,
  source text,
  staff_note text,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index shop_orders_recent on public.shop_orders (created_at desc);
create index shop_orders_open on public.shop_orders (status) where status not in ('delivered', 'cancelled');
create trigger shop_orders_version before update on public.shop_orders for each row execute function public.bump_version();
create trigger shop_orders_activity after insert or update on public.shop_orders for each row execute function public.log_activity();

-- Leads: a photo or drawing to quote, a contact message, an abandoned order ---
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('photo', 'contact', 'abandoned', 'assistant')),
  name text,
  phone text,
  message text,
  upload text,
  analysis jsonb,
  handled boolean not null default false,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index leads_open on public.leads (created_at desc) where not handled;
create trigger leads_version before update on public.leads for each row execute function public.bump_version();

-- Shop reviews (entered by the team from WhatsApp, Facebook or Google) ------------
create table public.shop_reviews (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  author text not null,
  city text,
  rating smallint not null check (rating between 1 and 5),
  body text not null,
  product_slug text,
  photo text,
  published boolean not null default true,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create trigger shop_reviews_version before update on public.shop_reviews for each row execute function public.bump_version();

-- Row-level security ----------------------------------------------------------
alter table public.products enable row level security;
alter table public.shop_settings enable row level security;
alter table public.shop_orders enable row level security;
alter table public.leads enable row level security;
alter table public.shop_reviews enable row level security;

create policy "everyone reads active products" on public.products for select to anon, authenticated using (active or public.auth_role() is not null);
create policy "team edits products" on public.products for all to authenticated using (public.auth_role() is not null) with check (public.auth_role() is not null);

create policy "everyone reads shop settings" on public.shop_settings for select to anon, authenticated using (true);
create policy "manager edits shop settings" on public.shop_settings for update to authenticated using (public.is_manager()) with check (public.is_manager());

create policy "team reads shop orders" on public.shop_orders for select to authenticated using (public.auth_role() is not null);
create policy "team works shop orders" on public.shop_orders for update to authenticated using (public.auth_role() is not null) with check (public.auth_role() is not null);

create policy "team reads leads" on public.leads for select to authenticated using (public.auth_role() is not null);
create policy "team works leads" on public.leads for update to authenticated using (public.auth_role() is not null) with check (public.auth_role() is not null);

create policy "everyone reads published shop reviews" on public.shop_reviews for select to anon, authenticated using (published or public.auth_role() is not null);
create policy "team edits shop reviews" on public.shop_reviews for all to authenticated using (public.auth_role() is not null) with check (public.auth_role() is not null);

revoke all on public.products, public.shop_settings, public.shop_orders, public.leads, public.shop_reviews from anon, authenticated;
grant select on public.products, public.shop_settings, public.shop_reviews to anon, authenticated;
grant insert, update, delete on public.products, public.shop_reviews to authenticated;
grant update (data) on public.shop_settings to authenticated;
grant select on public.shop_orders, public.leads to authenticated;
grant update (status, payment_status, paid, staff_note) on public.shop_orders to authenticated;
grant update (handled) on public.leads to authenticated;

-- Storage: product photos (public) and customer uploads (public by unguessable name)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('products', 'products', true, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('uploads', 'uploads', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

create policy "team uploads product photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'products' and public.auth_role() is not null);
create policy "team removes product photos" on storage.objects for delete to authenticated
  using (bucket_id = 'products' and public.auth_role() is not null);
