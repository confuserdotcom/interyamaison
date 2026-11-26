-- Phase 9d: phone alerts (Web Push) and the morning brief.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https?://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 40 and 200),
  auth text not null check (char_length(auth) between 10 and 100),
  label text not null default 'Appareil' check (char_length(label) between 1 and 60),
  created_at timestamptz not null default now(),
  last_ok_at timestamptz,
  fails smallint not null default 0
);
create index on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
create policy push_own_read on public.push_subscriptions for select to authenticated
  using (user_id = auth.uid() and public.auth_role() is not null);
create policy push_own_delete on public.push_subscriptions for delete to authenticated
  using (user_id = auth.uid() and public.auth_role() is not null);
grant select, delete on public.push_subscriptions to authenticated;

-- one device, one owner: the same browser signed in by someone else moves to them
create function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_label text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if public.auth_role() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, label)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, coalesce(nullif(left(trim(p_label), 60), ''), 'Appareil'))
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.push_subscribe(text, text, text, text) from public, anon;
grant execute on function public.push_subscribe(text, text, text, text) to authenticated;

-- each person's choices; null = the default for their role
create table public.notify_prefs (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  new_request boolean, whatsapp_in boolean, unanswered boolean, late_orders boolean,
  balance_due boolean, review_new boolean, weekly_summary boolean, morning_brief boolean,
  updated_at timestamptz not null default now()
);
alter table public.notify_prefs enable row level security;
create policy prefs_own on public.notify_prefs for all to authenticated
  using (user_id = auth.uid() and public.auth_role() is not null)
  with check (user_id = auth.uid() and public.auth_role() is not null);
grant select, insert, update on public.notify_prefs to authenticated;

create function public.notify_default(p_role public.app_role, p_alert text) returns boolean
language sql immutable set search_path = '' as $$
  select p_role = 'manager' or p_alert in ('new_request', 'whatsapp_in', 'review_new', 'morning_brief')
$$;

create function public.my_notify_prefs() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_object_agg(a, coalesce((to_jsonb(n) ->> a)::boolean, public.notify_default(p.role, a)))
    from public.profiles p
    cross join unnest(array['new_request', 'whatsapp_in', 'unanswered', 'late_orders', 'balance_due',
                            'review_new', 'weekly_summary', 'morning_brief']) a
    left join public.notify_prefs n on n.user_id = p.id
   where p.id = auth.uid() and p.active
$$;
revoke execute on function public.my_notify_prefs() from public, anon;
grant execute on function public.my_notify_prefs() to authenticated;

-- who gets this alert (optionally one person's devices only). Service only: it reads every device.
create function public.push_recipients(p_alert text, p_user uuid default null)
returns table (id uuid, user_id uuid, endpoint text, p256dh text, auth text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_alert not in ('new_request', 'whatsapp_in', 'unanswered', 'late_orders', 'balance_due',
                     'review_new', 'weekly_summary', 'morning_brief') then
    raise exception 'bad_alert' using errcode = '22023';
  end if;
  return query
    select s.id, s.user_id, s.endpoint, s.p256dh, s.auth
      from public.push_subscriptions s
      join public.profiles p on p.id = s.user_id and p.active
      left join public.notify_prefs n on n.user_id = s.user_id
     where (p_user is null or s.user_id = p_user)
       and coalesce((to_jsonb(n) ->> p_alert)::boolean, public.notify_default(p.role, p_alert));
end $$;
revoke execute on function public.push_recipients(text, uuid) from public, anon, authenticated;
grant execute on function public.push_recipients(text, uuid) to service_role;

-- after each send: ok resets, gone deletes, 10 failures in a row delete
create function public.push_result(p_id uuid, p_result text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_result = 'ok' then
    update public.push_subscriptions set last_ok_at = now(), fails = 0 where id = p_id;
  elsif p_result = 'gone' then
    delete from public.push_subscriptions where id = p_id;
  elsif p_result = 'failed' then
    update public.push_subscriptions set fails = fails + 1 where id = p_id;
    delete from public.push_subscriptions where id = p_id and fails >= 10;
  else
    raise exception 'bad_result' using errcode = '22023';
  end if;
end $$;
revoke execute on function public.push_result(uuid, text) from public, anon, authenticated;
grant execute on function public.push_result(uuid, text) to service_role;

-- the morning brief: a job with its switch and hour
alter table public.automations drop constraint automations_id_check;
alter table public.automations add constraint automations_id_check
  check (id in ('auto_reply', 'unanswered', 'quote_followup', 'late_orders', 'balance_due', 'weekly_summary',
                'review_request', 'wa_templates', 'morning_brief'));
alter table public.automations drop constraint automations_check;
alter table public.automations add constraint automations_check check (case id
  when 'unanswered' then wait between 1 and 168
  when 'quote_followup' then wait between 1 and 60
  when 'balance_due' then wait between 1 and 60
  when 'review_request' then wait between 1 and 60
  when 'late_orders' then wait between 5 and 20
  when 'weekly_summary' then wait between 5 and 20
  when 'morning_brief' then wait between 5 and 20
  else wait = 0 end);
insert into public.automations (id, enabled, wait) values ('morning_brief', true, 8);

alter function public.automation_due(timestamptz) rename to automation_due_9c;
revoke execute on function public.automation_due_9c(timestamptz) from public, anon, authenticated;
create function public.automation_due(p_now timestamptz default now()) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  tz constant text := 'Africa/Casablanca';
  local timestamp := p_now at time zone tz;
  today date := local::date;
  r jsonb := public.automation_due_9c(p_now);
  on_ boolean; w int;
  c_visits int; c_deliv int; c_unans int; c_late int; c_owed bigint; c_reviews int;
begin
  select enabled, wait into on_, w from public.automations where id = 'morning_brief';
  if not on_ or extract(hour from local) < w then
    return r || jsonb_build_object('morning_brief', '[]'::jsonb);
  end if;
  select count(*) into c_visits from public.appointments a join public.clients c on c.id = a.client_id
   where a.status = 'planned' and (a.starts_at at time zone tz)::date = today and not c.demo;
  select count(*) into c_deliv from public.deliveries d join public.orders o on o.id = d.order_id join public.clients c on c.id = o.client_id
   where d.status in ('planned', 'out') and d.planned_on = today and not c.demo;
  select count(*) into c_unans from public.requests q join public.clients c on c.id = q.client_id
   where q.status = 'new' and q.first_reply_at is null and q.duplicate_of is null and not c.demo;
  select count(*) into c_late from public.orders o join public.clients c on c.id = o.client_id
   where o.due_on < today and not c.demo
     and o.status in ('confirmed', 'in_production', 'ready', 'out_for_delivery', 'on_hold');
  select coalesce(sum(o.agreed_c - m.paid_c - m.held_c), 0) into c_owed
    from public.orders o join public.clients c on c.id = o.client_id cross join lateral public.order_money(o.id) m
   where o.status in ('delivered', 'done') and not c.demo and o.agreed_c - m.paid_c - m.held_c > 0;
  select count(*) into c_reviews from public.reviews v join public.orders o on o.id = v.order_id join public.clients c on c.id = o.client_id
   where v.status = 'new' and not c.demo;
  return r || jsonb_build_object('morning_brief', (
    select coalesce(jsonb_agg(jsonb_build_object(
             'subject', p.id::text || ':' || today::text, 'user', p.id, 'role', p.role,
             'visits', c_visits, 'deliveries', c_deliv, 'unanswered', c_unans, 'late', c_late,
             'owed_c', case when p.role = 'manager' then c_owed end,
             'reviews', case when p.role = 'manager' then c_reviews end) order by p.created_at), '[]'::jsonb)
      from public.profiles p
     where p.active
       and not exists (select 1 from public.automation_sends s
                        where s.key = 'morning_brief' and s.subject = p.id::text || ':' || today::text)));
end $$;
revoke execute on function public.automation_due(timestamptz) from public, anon, authenticated;
grant execute on function public.automation_due(timestamptz) to service_role;
