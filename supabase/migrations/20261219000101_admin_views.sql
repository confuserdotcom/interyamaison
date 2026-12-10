-- Saved views (CON-90, ADR 0007). A staff member names a filtered list ("Clients à relancer,
-- Oujda") and finds it again under its page in the sidebar. The query is the parsed URL query of
-- lib/admin/views/query.ts; the app re-checks it with the same zod schema when it reads it, so a
-- view saved before a filter was renamed still opens.

-- the capability that opens each list page that has views (keys from lib/admin/nav.ts). A page
-- missing here cannot hold views: add it when its list gains the views kit.
create function public.view_page_cap(p_page text) returns text
language sql immutable set search_path = '' as $$
  select case p_page
    when 'clients' then 'sales.read'
    when 'inbox' then 'sales.read'
    when 'orders' then 'sales.read'
    when 'quotes' then 'sales.read'
    when 'sav' then 'sales.read'
    when 'products' then 'sales.read'
    when 'invoices' then 'invoices.read'
    when 'production' then 'production.work'
    when 'deliveries' then 'deliveries.read'
    when 'stock' then 'stock.read'
  end
$$;

create table public.admin_views (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  page text not null check (public.view_page_cap(page) is not null),
  name text not null check (length(btrim(name)) between 1 and 60),
  query jsonb not null check (jsonb_typeof(query) = 'object' and pg_column_size(query) < 4096),
  shared boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index admin_views_page on public.admin_views (page, position);
comment on table public.admin_views is 'Saved list views (ADR 0007). The owner writes; shared rows are read by everyone allowed to open the page.';

alter table public.admin_views enable row level security;

-- your own views, plus the team's shared views for a page you may open. Losing the right to a page
-- hides even your own views of it.
create policy "read own and shared views" on public.admin_views for select to authenticated
  using (public.can(public.view_page_cap(page)) and (owner_id = auth.uid() or shared));
create policy "save own views" on public.admin_views for insert to authenticated
  with check (owner_id = auth.uid() and public.can(public.view_page_cap(page)));
create policy "change own views" on public.admin_views for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid() and public.can(public.view_page_cap(page)));
create policy "delete own views" on public.admin_views for delete to authenticated
  using (owner_id = auth.uid());

-- a view's owner never changes: sharing hands out reading, not the row
create function public.admin_views_keep_owner() returns trigger language plpgsql set search_path = '' as $$
begin
  new.owner_id := old.owner_id;
  new.created_at := old.created_at;
  return new;
end $$;
create trigger admin_views_keep_owner before update on public.admin_views for each row execute function public.admin_views_keep_owner();

grant select, insert, update, delete on public.admin_views to authenticated;
