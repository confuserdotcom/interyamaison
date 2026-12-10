-- Promotions admin (CON-80, ADR 0006). The screen lives in app/admin/(app)/boutique/promotions.
--
-- 1. A cap the owner sets. The database refuses a promotion above it, whatever the screen says: the
--    preview's warning is only a hint. The 90 % ceiling on the promotions table stays as a last guard.
-- 2. Every create, change and switch writes a row to `activity`, like the other money tables.
-- 3. promotion_results(): orders and money for each promotion, read from the copy each web order keeps
--    in shop_orders.lines (`promo`), so a promotion changed later never rewrites its own results.

-- 1. The cap -------------------------------------------------------------------------------------
create table public.promotion_limits (
  id smallint primary key default 1 check (id = 1),
  -- the most a percent promotion may take off
  max_percent numeric(5, 2) not null default 50 check (max_percent > 0 and max_percent <= 90),
  -- the most an amount promotion may take off one piece, in dirhams
  max_amount numeric(10, 2) not null default 500 check (max_amount > 0),
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
insert into public.promotion_limits (id) values (1);
comment on table public.promotion_limits is 'The cap on promotions (CON-80). One row. Only the owner changes it.';

create trigger promotion_limits_version before update on public.promotion_limits for each row execute function public.bump_version();
create trigger promotion_limits_activity after update on public.promotion_limits for each row execute function public.log_activity();

alter table public.promotion_limits enable row level security;
create policy "team reads the promotion cap" on public.promotion_limits for select to authenticated
  using (public.is_team() or public.can('catalogue.write'));
-- company.manage is the owner's alone, and public.can asks for the second sign-in step
create policy "owner sets the promotion cap" on public.promotion_limits for update to authenticated
  using (public.can('company.manage')) with check (public.can('company.manage'));

revoke all on public.promotion_limits from anon, authenticated;
grant select on public.promotion_limits to authenticated;
grant update (max_percent, max_amount) on public.promotion_limits to authenticated;

-- A promotion that is on must stay under the cap. Checked when one is added, when its discount
-- changes, and when it is switched on. Switching one off, or renaming it, always works, even after
-- the owner lowered the cap below it.
create function public.promotions_within_cap() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  lim public.promotion_limits;
begin
  if not new.active then return new; end if;
  if tg_op = 'UPDATE' and old.active and new.kind = old.kind and new.value = old.value then return new; end if;
  select * into lim from public.promotion_limits where id = 1;
  if lim is null then return new; end if;
  if (new.kind = 'percent' and new.value > lim.max_percent) or (new.kind = 'amount' and new.value > lim.max_amount) then
    raise exception 'promotion_over_cap' using errcode = 'P0001',
      detail = case when new.kind = 'percent' then lim.max_percent::text || ' %' else lim.max_amount::text || ' DH' end;
  end if;
  return new;
end $$;
create trigger promotions_within_cap before insert or update on public.promotions for each row execute function public.promotions_within_cap();

-- 2. The history ---------------------------------------------------------------------------------
create trigger promotions_activity after insert or update on public.promotions for each row execute function public.log_activity();

-- 3. Results -------------------------------------------------------------------------------------
-- Cancelled orders do not count. Money in dirhams, like shop_orders: `sales` is what the clients paid
-- for the discounted pieces, `discount` is what the promotion took off them.
create function public.promotion_results()
returns table (promotion_id uuid, orders integer, pieces integer, sales bigint, discount bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.can('catalogue.write') or public.can('reports.read')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select (l -> 'promo' ->> 'id')::uuid,
           count(distinct o.id)::integer,
           sum((l ->> 'qty')::numeric)::integer,
           round(sum((l ->> 'unit')::numeric * (l ->> 'qty')::numeric))::bigint,
           round(sum((l -> 'promo' ->> 'off')::numeric * (l ->> 'qty')::numeric))::bigint
    from public.shop_orders o
    cross join lateral jsonb_array_elements(case when jsonb_typeof(o.lines) = 'array' then o.lines else '[]'::jsonb end) l
    where o.status <> 'cancelled'
      and l -> 'promo' ->> 'id' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    group by 1;
end $$;
revoke all on function public.promotion_results() from public, anon;
grant execute on function public.promotion_results() to authenticated;
