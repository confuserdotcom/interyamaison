-- Phase 12: AI that any provider can run, and after-sales.
--
-- ai_jobs: slow AI work (a studio photo takes 10 to 90 s) is queued here and done in the
-- background, so no admin screen ever waits on a provider. The page asks for the job's state
-- every few seconds. Only the server (service role) moves a job forward.
--
-- ai_prompts: the instructions the manager may change without a developer. Empty means the
-- built-in text in the code (lib/ai/prompts.ts).
--
-- aftersales_cases: a problem after delivery (broken glass, LED out, fitting). The warranty
-- end is fixed when the case opens, from the first delivery of the order.

-- AI jobs -------------------------------------------------------------------------------
create table public.ai_jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('studio_shot')),
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed')),
  input jsonb not null check (jsonb_typeof(input) = 'object' and pg_column_size(input) <= 20000),
  provider text check (char_length(provider) <= 40),
  model text check (char_length(model) <= 120),
  result_url text check (char_length(result_url) <= 600 and result_url ~ '^https://'),
  error text check (char_length(error) <= 500),
  attempts smallint not null default 0 check (attempts between 0 and 10),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  started_at timestamptz,
  finished_at timestamptz,
  check ((status = 'done') = (result_url is not null))
);
create index ai_jobs_pending on public.ai_jobs (created_at) where status in ('queued', 'running');
create index ai_jobs_mine on public.ai_jobs (created_by, created_at desc);

alter table public.ai_jobs enable row level security;
create policy "team reads jobs" on public.ai_jobs for select to authenticated using (public.is_team());
create policy "team queues jobs" on public.ai_jobs for insert to authenticated
  with check (public.is_team() and status = 'queued' and attempts = 0 and result_url is null and created_by = auth.uid());
revoke all on public.ai_jobs from anon, authenticated;
grant select, insert on public.ai_jobs to authenticated;

-- Editable prompts ----------------------------------------------------------------------
create table public.ai_prompts (
  id text primary key check (id in ('reply', 'studio')),
  body text not null default '' check (char_length(body) <= 4000),
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.ai_prompts (id) values ('reply'), ('studio');
create trigger ai_prompts_version before update on public.ai_prompts for each row execute function public.bump_version();
create trigger ai_prompts_activity after update on public.ai_prompts for each row execute function public.log_activity();

alter table public.ai_prompts enable row level security;
create policy "team reads prompts" on public.ai_prompts for select to authenticated using (public.is_team());
create policy "manager edits prompts" on public.ai_prompts for update to authenticated using (public.is_manager()) with check (public.is_manager());
revoke all on public.ai_prompts from anon, authenticated;
grant select, update (body) on public.ai_prompts to authenticated;

-- After-sales ---------------------------------------------------------------------------
create table public.aftersales_cases (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  order_id uuid not null references public.orders (id) on delete restrict,
  kind text not null check (kind in ('glass', 'led', 'install', 'other')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  description text not null check (char_length(description) between 1 and 2000),
  photos text[] not null default '{}' check (cardinality(photos) <= 12),
  resolution text check (char_length(resolution) <= 2000),
  cost_c bigint not null default 0 check (cost_c between 0 and 100000000),
  -- fixed when the case opens: the first delivery of the order plus the warranty
  delivered_on date not null,
  warranty_until date not null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  check ((status = 'resolved') = (resolved_at is not null)),
  check (status <> 'resolved' or resolution is not null)
);
create index aftersales_open on public.aftersales_cases (status, created_at desc);
create index aftersales_order on public.aftersales_cases (order_id, created_at desc);

-- the number, the delivery date and the warranty come from the database, never from the form
create function public.aftersales_open() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d timestamptz;
begin
  select min(delivered_at) into d from public.deliveries where order_id = new.order_id and status = 'delivered';
  if d is null then raise exception 'not_delivered'; end if;
  new.number := public.next_number('S');
  new.delivered_on := (d at time zone 'Africa/Casablanca')::date;
  new.warranty_until := (new.delivered_on + interval '24 months')::date;
  new.status := 'open';
  new.resolved_at := null;
  new.photos := '{}';
  return new;
end $$;
create trigger aftersales_open before insert on public.aftersales_cases for each row execute function public.aftersales_open();

-- resolving stamps the time; reopening clears it. The order, number and warranty never change.
create function public.aftersales_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.order_id <> old.order_id or new.number <> old.number or new.delivered_on <> old.delivered_on
     or new.warranty_until <> old.warranty_until or new.created_at <> old.created_at then
    raise exception 'locked';
  end if;
  if new.status = 'resolved' and old.status <> 'resolved' then new.resolved_at := now();
  elsif new.status <> 'resolved' then new.resolved_at := null;
  end if;
  new.updated_by := auth.uid();
  return new;
end $$;
create trigger aftersales_guard before update on public.aftersales_cases for each row execute function public.aftersales_update();
create trigger aftersales_version before update on public.aftersales_cases for each row execute function public.bump_version();
create trigger aftersales_activity after insert or update or delete on public.aftersales_cases for each row execute function public.log_activity();

alter table public.aftersales_cases enable row level security;
create policy "team reads cases" on public.aftersales_cases for select to authenticated using (public.is_team());
create policy "team opens cases" on public.aftersales_cases for insert to authenticated with check (public.is_team());
create policy "team updates cases" on public.aftersales_cases for update to authenticated using (public.is_team()) with check (public.is_team());
create policy "manager deletes cases" on public.aftersales_cases for delete to authenticated using (public.is_manager());
revoke all on public.aftersales_cases from anon, authenticated;
grant select, delete on public.aftersales_cases to authenticated;
grant insert (order_id, kind, description) on public.aftersales_cases to authenticated;
grant update (kind, status, description, resolution, cost_c) on public.aftersales_cases to authenticated;

-- a photo joins the case once it is really in the private bucket, in the order's folder
create function public.add_case_photo(p_case uuid, p_path text) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.aftersales_cases;
begin
  if not public.is_team() then raise exception 'forbidden'; end if;
  select * into c from public.aftersales_cases where id = p_case for update;
  if not found then raise exception 'not_found'; end if;
  if p_path !~ ('^orders/' || c.order_id || '/[0-9a-f-]{36}\.jpg$')
     or not exists (select 1 from storage.objects where bucket_id = 'work' and name = p_path) then
    raise exception 'bad_photo';
  end if;
  if p_path = any (c.photos) then return; end if;
  if cardinality(c.photos) >= 12 then raise exception 'too_many'; end if;
  update public.aftersales_cases set photos = photos || p_path where id = p_case;
end $$;
revoke execute on function public.add_case_photo(uuid, text) from public, anon;
grant execute on function public.add_case_photo(uuid, text) to authenticated;
