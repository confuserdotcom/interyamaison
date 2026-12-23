-- What the admin assistant costs, the caps the owner sets, and the alerts (CON-341, ADR 0030).
--
-- Every figure comes from `assistant_usage` (CON-333): no call to the model, and no word of a
-- conversation. The page and the hourly check read the same function, so they never disagree.

-- The caps and the budget ---------------------------------------------------------------------
create table public.assistant_settings (
  id smallint primary key default 1 check (id = 1),
  -- US cents, the currency of the bill. 0 stops every call.
  person_day_cents integer not null default 200 check (person_day_cents between 0 and 100000),
  company_day_cents integer not null default 500 check (company_day_cents between 0 and 100000),
  -- a month's budget: it warns at 80 %, it stops nothing (the day's caps do)
  month_cents integer not null default 5000 check (month_cents between 100 and 1000000),
  -- centimes of a dirham for one dollar, typed by the owner: only to show amounts in dirhams
  mad_per_usd_c integer not null default 1000 check (mad_per_usd_c between 100 and 10000),
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint assistant_settings_person_under_company check (person_day_cents <= company_day_cents)
);
comment on table public.assistant_settings is 'Admin assistant: daily caps, monthly budget and the dollar rate shown (CON-341). One row.';
insert into public.assistant_settings (id) values (1);
create trigger assistant_settings_version before update on public.assistant_settings for each row execute function public.bump_version();
create trigger assistant_settings_activity after update on public.assistant_settings for each row execute function public.log_activity();

alter table public.assistant_settings enable row level security;
create policy "owner and manager read the assistant's caps" on public.assistant_settings for select to authenticated
  using ((select public.is_manager()));
-- company.manage is the owner's alone, and public.can asks for the second sign-in step
create policy "owner sets the assistant's caps" on public.assistant_settings for update to authenticated
  using ((select public.can('company.manage'))) with check ((select public.can('company.manage')));
revoke all on public.assistant_settings from anon, authenticated, service_role;
grant select on public.assistant_settings to authenticated, service_role;
grant update (person_day_cents, company_day_cents, month_cents, mad_per_usd_c) on public.assistant_settings to authenticated;

-- The figures -----------------------------------------------------------------------------------
-- Runs with the caller's rights: the owner and the manager get everyone's figures, anyone else only
-- their own. Days are the atelier's days. One task is one conversation (ADR 0030). A call still open
-- counts at the most it can cost, like in the caps; it has no tokens yet, so it stays out of the
-- cache figures.
create function public.assistant_figures(p_now timestamptz default now()) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with b as (
    select d.today,
           d.today::timestamp at time zone 'Africa/Casablanca' as day0,
           (d.today - 1)::timestamp at time zone 'Africa/Casablanca' as yesterday0,
           (d.today - 29)::timestamp at time zone 'Africa/Casablanca' as from30,
           date_trunc('month', d.today::timestamp) at time zone 'Africa/Casablanca' as month0
      from (select (p_now at time zone 'Africa/Casablanca')::date as today) d
  ),
  u as (
    select x.at, x.person_id, x.conversation_id, x.state, x.cost_microusd as cost, x.cache_read_tokens::bigint as read,
           x.input_tokens::bigint + x.cache_read_tokens + x.cache_write_tokens as prompt,
           (x.at at time zone 'Africa/Casablanca')::date as day,
           x.at >= b.day0 as is_today, x.at >= b.month0 as is_month, x.at >= b.from30 as is_30,
           x.at >= b.yesterday0 and x.at < b.day0 as is_yesterday
      from public.assistant_usage x cross join b
     where x.at >= least(b.month0, b.from30) and x.at <= p_now
  ),
  tasks as (
    select conversation_id as id, sum(cost) as cost, max(at) as last_at, (array_agg(person_id order by at desc))[1] as person
      from u where is_30 and conversation_id is not null group by conversation_id
  ),
  people as (
    select person_id, coalesce(sum(cost) filter (where is_today), 0) as today, sum(cost) as month
      from u where is_month group by person_id
  )
  select jsonb_build_object(
    'day', b.today,
    'today', (select jsonb_build_object('cost', coalesce(sum(cost), 0), 'calls', count(*)) from u where is_today),
    'month', (select jsonb_build_object('cost', coalesce(sum(cost), 0), 'calls', count(*)) from u where is_month),
    'days', (select jsonb_agg(jsonb_build_object('day', g.day::date, 'cost', coalesce(s.cost, 0)) order by g.day)
               from generate_series((b.today - 29)::timestamp, b.today::timestamp, interval '1 day') g (day)
               left join (select day, sum(cost) as cost from u where is_30 group by day) s on s.day = g.day::date),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', p.person_id, 'name', f.full_name, 'today', p.today, 'month', p.month) order by p.month desc, f.full_name), '[]')
                 from people p left join public.profiles f on f.id = p.person_id),
    'tasks', (select jsonb_build_object('count', count(*),
                'median', round((percentile_cont(0.5) within group (order by cost))::numeric),
                'p90', round((percentile_cont(0.9) within group (order by cost))::numeric)) from tasks),
    -- what the "costs far more than usual" alert looks at: today's and yesterday's dearest tasks
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'at', r.last_at, 'cost', r.cost, 'who', f.full_name) order by r.cost desc), '[]')
                 from (select * from tasks where last_at >= b.yesterday0 order by cost desc limit 20) r
                 left join public.profiles f on f.id = r.person),
    'cache', (select jsonb_build_object('calls', count(*), 'prompt', coalesce(sum(prompt), 0), 'read', coalesce(sum(read), 0))
                from u where is_30 and state = 'settled'),
    'yesterday', (select jsonb_build_object('day', b.today - 1, 'calls', count(*), 'prompt', coalesce(sum(prompt), 0), 'read', coalesce(sum(read), 0))
                    from u where is_yesterday and state = 'settled')
  ) from b
$$;
revoke execute on function public.assistant_figures(timestamptz) from public, anon;
grant execute on function public.assistant_figures(timestamptz) to authenticated, service_role;

-- The alert: a switch in Réglages, Automatisations, and each owner's own choice --------------------
alter table public.automations drop constraint automations_id_check;
alter table public.automations add constraint automations_id_check
  check (id in ('auto_reply', 'unanswered', 'quote_followup', 'late_orders', 'balance_due', 'weekly_summary',
                'review_request', 'wa_templates', 'morning_brief', 'balance_reminder', 'delivery_reminder', 'visit_reminder',
                'assistant_cost'));
insert into public.automations (id, enabled, wait) values ('assistant_cost', true, 0);

alter table public.notify_prefs add column assistant_cost boolean;

create or replace function public.notify_default(p_role public.app_role, p_alert text) returns boolean
language sql immutable set search_path = '' as $$
  select case when p_alert = 'assistant_cost' then p_role = 'owner'
              else p_role in ('owner', 'manager') or p_alert in ('new_request', 'whatsapp_in', 'review_new', 'morning_brief') end
$$;

create or replace function public.my_notify_prefs() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_object_agg(a, coalesce((to_jsonb(n) ->> a)::boolean, public.notify_default(p.role, a)))
    from public.profiles p
    cross join unnest(array['new_request', 'whatsapp_in', 'unanswered', 'late_orders', 'balance_due',
                            'review_new', 'weekly_summary', 'morning_brief', 'assistant_cost']) a
    left join public.notify_prefs n on n.user_id = p.id
   where p.id = auth.uid() and p.active
$$;

create or replace function public.push_recipients(p_alert text, p_user uuid default null)
returns table (id uuid, user_id uuid, endpoint text, p256dh text, auth text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_alert not in ('new_request', 'whatsapp_in', 'unanswered', 'late_orders', 'balance_due',
                     'review_new', 'weekly_summary', 'morning_brief', 'assistant_cost') then
    raise exception 'bad_alert' using errcode = '22023';
  end if;
  return query
    select s.id, s.user_id, s.endpoint, s.p256dh, s.auth
      from public.push_subscriptions s
      join public.profiles p on p.id = s.user_id and p.active
      left join public.notify_prefs n on n.user_id = s.user_id
     where (p_user is null or s.user_id = p_user)
       -- what the assistant costs is the owner's business, whatever a person's own row says
       and (p_alert <> 'assistant_cost' or p.role = 'owner')
       and coalesce((to_jsonb(n) ->> p_alert)::boolean, public.notify_default(p.role, p_alert));
end $$;
