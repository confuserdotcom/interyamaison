-- Price history (CON-78, ADR 0008). Every set of made-to-measure rates that went live is kept, with
-- who published it and when, so the price editor can show what changed and restore an old set.
-- Append-only: a past set is never edited or deleted. A restore publishes the old set again as a new row.

create table public.shop_rate_sets (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  -- the full set, as Rates in lib/shop/pricing.ts
  rates jsonb not null check (jsonb_typeof(rates) = 'object'),
  note text check (note is null or length(note) <= 200),
  -- set when this publish put an older set back
  restored_from uuid references public.shop_rate_sets (id),
  -- shop_settings.version after this publish
  shop_version integer not null
);
create index shop_rate_sets_recent on public.shop_rate_sets (created_at desc);
comment on table public.shop_rate_sets is 'Every published set of made-to-measure rates (ADR 0008). Append-only.';

alter table public.shop_rate_sets enable row level security;
create policy "catalogue reads rate history" on public.shop_rate_sets for select to authenticated
  using (public.can('catalogue.write'));
-- no insert, update or delete policy: rows come only from the trigger below
revoke all on public.shop_rate_sets from anon, authenticated;
grant select on public.shop_rate_sets to authenticated;

-- belt and braces: even the service key cannot change or remove a past set.
-- One exception: when an account is removed, the database's own "on delete set null" clears the
-- author. That update runs inside the foreign-key trigger (depth above 1); without this exception
-- removing a staff member who once published prices would fail. A hand-made update is depth 1.
create function public.shop_rate_sets_frozen() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and pg_trigger_depth() > 1 and old.created_by is not null and new.created_by is null
     and (to_jsonb(new) - 'created_by') = (to_jsonb(old) - 'created_by') then
    return new;
  end if;
  raise exception 'shop_rate_sets is append-only' using errcode = '42501';
end $$;
create trigger shop_rate_sets_frozen before update or delete on public.shop_rate_sets
  for each row execute function public.shop_rate_sets_frozen();

-- Whatever way the rates change (the price editor, or the old settings form), the new set is kept.
-- publish_shop_rates passes the note and the restored set through transaction-local settings.
create function public.shop_rate_sets_record() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.shop_rate_sets (created_by, rates, note, restored_from, shop_version)
  values (
    auth.uid(),
    new.data -> 'rates',
    nullif(current_setting('interya.rate_note', true), ''),
    nullif(current_setting('interya.rate_restored_from', true), '')::uuid,
    new.version
  );
  return new;
end $$;
create trigger shop_settings_rate_sets after update on public.shop_settings
  for each row when (old.data -> 'rates' is distinct from new.data -> 'rates' and new.data -> 'rates' is not null)
  execute function public.shop_rate_sets_record();

-- The one write path for the price editor: checks the person, refuses a stale page, writes the
-- rates; the trigger above keeps the set and log_activity writes the Journal line, all in one transaction.
create function public.publish_shop_rates(p_rates jsonb, p_expected_version integer, p_note text default null, p_restored_from uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare v integer;
begin
  -- owner and manager, and only after the second sign-in step (public.can checks aal2)
  perform public.check_can('catalogue.write');
  if jsonb_typeof(p_rates) is distinct from 'object' then raise exception 'rates must be an object' using errcode = '22023'; end if;
  if p_restored_from is not null and not exists (select 1 from public.shop_rate_sets where id = p_restored_from) then
    raise exception 'unknown rate set' using errcode = 'P0002';
  end if;
  perform set_config('interya.rate_note', coalesce(left(btrim(p_note), 200), ''), true);
  perform set_config('interya.rate_restored_from', coalesce(p_restored_from::text, ''), true);
  update public.shop_settings set data = jsonb_set(data, '{rates}', p_rates)
    where id = 1 and version = p_expected_version returning version into v;
  if v is null then raise exception 'the prices changed since this page was opened' using errcode = '40001'; end if;
  return v;
end $$;
revoke execute on function public.publish_shop_rates(jsonb, integer, text, uuid) from public, anon;
grant execute on function public.publish_shop_rates(jsonb, integer, text, uuid) to authenticated;

-- the first set to restore from: the rates that are live now, when the owner has saved any
insert into public.shop_rate_sets (rates, note, shop_version)
select data -> 'rates', 'Prix en ligne avant l''historique', version from public.shop_settings where id = 1 and data -> 'rates' is not null;
