-- A person's own sidebar (CON-91, ADR 0007): the entries they hid and the order they put them in,
-- so the choice follows them across devices. nav is {hidden: string[], order: string[]} with keys
-- from lib/admin/nav.ts; the app re-reads it with parsePrefs (lib/admin/prefs.ts), which drops
-- anything it does not know.
--
-- Display only: hiding an entry never removes access. Rights stay in public.can().

create table public.admin_prefs (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  nav jsonb not null default '{}' check (jsonb_typeof(nav) = 'object' and pg_column_size(nav) < 4096),
  updated_at timestamptz not null default now()
);
comment on table public.admin_prefs is 'Per-person admin display choices (ADR 0007). Each active staff member reads and writes only their own row.';

alter table public.admin_prefs enable row level security;

-- each person sees only their own row; only active staff (a profile with a role) write one,
-- since only they have an admin sidebar
create policy "read own prefs" on public.admin_prefs for select to authenticated
  using (user_id = auth.uid());
create policy "save own prefs" on public.admin_prefs for insert to authenticated
  with check (user_id = auth.uid() and public.auth_role() is not null);
create policy "change own prefs" on public.admin_prefs for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.auth_role() is not null);
create policy "delete own prefs" on public.admin_prefs for delete to authenticated
  using (user_id = auth.uid());

-- the row stays its owner's; updated_at is the server's clock
create function public.admin_prefs_touch() returns trigger language plpgsql set search_path = '' as $$
begin
  new.user_id := old.user_id;
  new.updated_at := now();
  return new;
end $$;
create trigger admin_prefs_touch before update on public.admin_prefs for each row execute function public.admin_prefs_touch();

grant select, insert, update, delete on public.admin_prefs to authenticated;
