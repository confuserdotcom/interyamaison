-- Phase 9a: automations. Each job has a switch and a timing the manager sets; an hourly call
-- from outside (GitHub Actions, Vercel's daily cron as backup) asks what is due and sends it.
-- Every send is claimed in a ledger first, so two runs at once, or a run repeated, send once.

create table public.automations (
  id text primary key check (id in ('auto_reply', 'unanswered', 'quote_followup', 'late_orders', 'balance_due', 'weekly_summary')),
  enabled boolean not null default true,
  -- hours for unanswered, days for quote follow-up and balance due, the hour of the morning
  -- (Oujda) for late orders and the weekly summary; unused for the auto reply
  wait smallint not null default 0,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  check (case id
    when 'unanswered' then wait between 1 and 168
    when 'quote_followup' then wait between 1 and 60
    when 'balance_due' then wait between 1 and 60
    when 'late_orders' then wait between 5 and 20
    when 'weekly_summary' then wait between 5 and 20
    else wait = 0 end)
);

insert into public.automations (id, enabled, wait) values
  ('auto_reply', true, 0),
  ('unanswered', true, 24),
  ('quote_followup', true, 3),
  ('late_orders', true, 8),
  ('balance_due', true, 3),
  ('weekly_summary', true, 8);

create trigger automations_version before update on public.automations for each row execute function public.bump_version();
create trigger automations_activity after update on public.automations for each row execute function public.log_activity();

alter table public.automations enable row level security;
create policy "team reads automations" on public.automations
  for select to authenticated using (public.auth_role() is not null);
create policy "manager sets automations" on public.automations
  for update to authenticated using (public.is_manager()) with check (public.is_manager());
revoke all on public.automations from anon, authenticated;
grant select on public.automations to authenticated;
grant update (enabled, wait) on public.automations to authenticated;

-- The ledger: one row per thing sent (a request, a quote, an order, or a day / week for digests).
create table public.automation_sends (
  id bigint generated always as identity primary key,
  key text not null references public.automations (id) on delete restrict,
  subject text not null check (char_length(subject) between 1 and 80),
  at timestamptz not null default now(),
  -- null while a run holds it, true once the mail left
  ok boolean,
  detail jsonb,
  unique (key, subject)
);
create index automation_sends_recent on public.automation_sends (key, at desc);

alter table public.automation_sends enable row level security;
create policy "manager reads sends" on public.automation_sends
  for select to authenticated using (public.is_manager());
revoke all on public.automation_sends from anon, authenticated;
grant select on public.automation_sends to authenticated;

-- What is due now and not yet sent. Service role only: it reads clients' e-mails.
create function public.automation_due(p_now timestamptz default now()) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  tz constant text := 'Africa/Casablanca';
  local timestamp := p_now at time zone tz;
  today date := local::date;
  a jsonb := (select jsonb_object_agg(id, jsonb_build_object('on', enabled, 'wait', wait)) from public.automations);
  r jsonb := jsonb_build_object('now', p_now, 'today', today, 'automations', a);
  wk text := to_char(local, 'IYYY-"W"IW');
  last_mon date := date_trunc('week', local)::date - 7;
begin
  if p_now is null then raise exception 'bad_time' using errcode = '22023'; end if;

  -- requests nobody has answered: new, no reply, not spam or a duplicate; never older than 7 days
  r := r || jsonb_build_object('unanswered', case when (a -> 'unanswered' ->> 'on')::boolean then (
    select coalesce(jsonb_agg(jsonb_build_object('subject', q.id, 'number', q.number, 'client', c.name,
                                                 'source', q.source, 'created_at', q.created_at) order by q.created_at), '[]')
      from public.requests q join public.clients c on c.id = q.client_id
     where q.status = 'new' and q.first_reply_at is null and q.duplicate_of is null and not c.demo
       and q.created_at <= p_now - make_interval(hours => (a -> 'unanswered' ->> 'wait')::int)
       and q.created_at > p_now - interval '7 days'
       and not exists (select 1 from public.automation_sends s where s.key = 'unanswered' and s.subject = q.id::text)
  ) else '[]' end);

  -- quotes sent and not answered, still valid, at most 30 days old
  r := r || jsonb_build_object('quote_followup', case when (a -> 'quote_followup' ->> 'on')::boolean then (
    select coalesce(jsonb_agg(jsonb_build_object('subject', q.id, 'number', q.number, 'client', c.name, 'email', c.email,
                                                 'lang', q.lang, 'total_c', q.total_c, 'sent_at', q.sent_at,
                                                 'valid_until', q.valid_until) order by q.sent_at), '[]')
      from public.quotes q join public.clients c on c.id = q.client_id
     where q.status = 'sent' and q.decided_at is null and not c.demo and not c.blocked
       and q.sent_at <= p_now - make_interval(days => (a -> 'quote_followup' ->> 'wait')::int)
       and q.sent_at > p_now - interval '30 days'
       and (q.valid_until is null or q.valid_until >= today)
       and not exists (select 1 from public.automation_sends s where s.key = 'quote_followup' and s.subject = q.id::text)
  ) else '[]' end);

  -- orders past their date, once a day from the chosen hour
  r := r || jsonb_build_object('late_orders', case when (a -> 'late_orders' ->> 'on')::boolean
      and extract(hour from local) >= (a -> 'late_orders' ->> 'wait')::int
      and not exists (select 1 from public.automation_sends s where s.key = 'late_orders' and s.subject = today::text) then (
    select coalesce(jsonb_agg(jsonb_build_object('number', o.number, 'client', c.name, 'due_on', o.due_on, 'status', o.status)
                              order by o.due_on, o.number), '[]')
      from public.orders o join public.clients c on c.id = o.client_id
     where o.due_on < today and not c.demo
       and o.status in ('confirmed', 'in_production', 'ready', 'out_for_delivery', 'on_hold')
  ) else '[]' end, 'late_subject', today::text);

  -- delivered orders still owing, once per order
  r := r || jsonb_build_object('balance_due', case when (a -> 'balance_due' ->> 'on')::boolean then (
    select coalesce(jsonb_agg(jsonb_build_object('subject', o.id, 'number', o.number, 'client', c.name,
                                                 'owed_c', o.agreed_c - m.paid_c - m.held_c, 'held_c', m.held_c,
                                                 'delivered_at', d.at) order by d.at), '[]')
      from public.orders o join public.clients c on c.id = o.client_id
      cross join lateral public.order_money(o.id) m
      cross join lateral (select min(x.delivered_at) as at from public.deliveries x
                           where x.order_id = o.id and x.status = 'delivered') d
     where o.status in ('delivered', 'done') and not c.demo
       and o.agreed_c - m.paid_c - m.held_c > 0
       and d.at is not null and d.at <= p_now - make_interval(days => (a -> 'balance_due' ->> 'wait')::int)
       and not exists (select 1 from public.automation_sends s where s.key = 'balance_due' and s.subject = o.id::text)
  ) else '[]' end);

  -- the week before, on Monday from the chosen hour, once per week
  if (a -> 'weekly_summary' ->> 'on')::boolean and extract(isodow from local) = 1
     and extract(hour from local) >= (a -> 'weekly_summary' ->> 'wait')::int
     and not exists (select 1 from public.automation_sends s where s.key = 'weekly_summary' and s.subject = wk) then
    r := r || jsonb_build_object('weekly_summary', (
      select jsonb_build_object(
        'subject', wk, 'from', last_mon, 'to', last_mon + 6,
        'requests', (select count(*) from public.requests q join public.clients c on c.id = q.client_id
                      where not c.demo and q.status <> 'spam' and q.duplicate_of is null
                        and (q.created_at at time zone tz)::date between last_mon and last_mon + 6),
        'quotes', (select count(*) from public.quotes q join public.clients c on c.id = q.client_id
                    where not c.demo and q.sent_at is not null and q.status <> 'draft'
                      and (q.sent_at at time zone tz)::date between last_mon and last_mon + 6),
        'quoted_c', (select coalesce(sum(q.total_c), 0) from public.quotes q join public.clients c on c.id = q.client_id
                      where not c.demo and q.sent_at is not null and q.status in ('sent', 'accepted', 'declined')
                        and (q.sent_at at time zone tz)::date between last_mon and last_mon + 6),
        'orders', (select count(*) from public.orders o join public.clients c on c.id = o.client_id
                    where not c.demo and o.status <> 'cancelled'
                      and (o.created_at at time zone tz)::date between last_mon and last_mon + 6),
        'ordered_c', (select coalesce(sum(o.agreed_c), 0) from public.orders o join public.clients c on c.id = o.client_id
                       where not c.demo and o.status <> 'cancelled'
                         and (o.created_at at time zone tz)::date between last_mon and last_mon + 6),
        'received_c', (select coalesce(sum(case when p.kind = 'refund' then -p.amount_c else p.amount_c end), 0)
                         from public.payments p join public.orders o on o.id = p.order_id join public.clients c on c.id = o.client_id
                        where not c.demo and p.voided_at is null and p.state = 'received'
                          and p.received_on between last_mon and last_mon + 6),
        'unanswered', (select count(*) from public.requests q join public.clients c on c.id = q.client_id
                        where not c.demo and q.status = 'new' and q.first_reply_at is null and q.duplicate_of is null),
        'late', (select count(*) from public.orders o join public.clients c on c.id = o.client_id
                  where not c.demo and o.due_on < today
                    and o.status in ('confirmed', 'in_production', 'ready', 'out_for_delivery', 'on_hold')),
        'shapes', (select coalesce(jsonb_agg(jsonb_build_object('key', x.k, 'n', x.n) order by x.n desc, x.k), '[]')
                     from (select q.design ->> 'shape' as k, count(*) as n
                             from public.requests q join public.clients c on c.id = q.client_id
                            where not c.demo and q.status <> 'spam' and q.design ? 'shape'
                              and (q.created_at at time zone tz)::date between last_mon and last_mon + 6
                            group by 1 order by 2 desc, 1 limit 3) x)
      )));
  else
    r := r || jsonb_build_object('weekly_summary', null);
  end if;
  return r;
end $$;

-- Claim subjects before sending: returns only those this call took (a parallel run gets none).
create function public.automation_claim(p_key text, p_subjects text[]) returns text[]
language sql volatile security definer set search_path = '' as $$
  with ins as (
    insert into public.automation_sends (key, subject)
    select p_key, s from unnest(p_subjects) s where s is not null
    on conflict (key, subject) do nothing
    returning subject
  ) select coalesce(array_agg(subject), '{}') from ins
$$;

-- After sending: keep what left, give back what failed so the next hour tries again.
create function public.automation_done(p_key text, p_subjects text[], p_ok boolean, p_detail jsonb default null) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_ok then
    update public.automation_sends set ok = true, detail = p_detail
     where key = p_key and subject = any (p_subjects) and ok is null;
  else
    delete from public.automation_sends where key = p_key and subject = any (p_subjects) and ok is null;
  end if;
end $$;

revoke execute on function public.automation_due(timestamptz) from public, anon, authenticated;
revoke execute on function public.automation_claim(text, text[]) from public, anon, authenticated;
revoke execute on function public.automation_done(text, text[], boolean, jsonb) from public, anon, authenticated;
grant execute on function public.automation_due(timestamptz) to service_role;
grant execute on function public.automation_claim(text, text[]) to service_role;
grant execute on function public.automation_done(text, text[], boolean, jsonb) to service_role;
