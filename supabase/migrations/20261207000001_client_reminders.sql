-- Client reminders: what the client hears without anyone typing it.
--   balance_reminder:  delivered and still owing; N days after delivery, then once more 7 days later, then never again.
--   delivery_reminder: the evening before a van delivery (from the chosen hour, Oujda time).
--   visit_reminder:    the evening before a measure visit or a showroom appointment.
-- The hourly job sends them (free WhatsApp inside the client's window, else e-mail); what it cannot
-- send stays in the home page's "Rappels à envoyer", where one tap opens WhatsApp with the text ready.
-- The ledger keeps each one to a single send; a moved delivery or visit is a new subject, so it is reminded again.

alter table public.automations drop constraint automations_id_check;
alter table public.automations add constraint automations_id_check
  check (id in ('auto_reply', 'unanswered', 'quote_followup', 'late_orders', 'balance_due', 'weekly_summary',
                'review_request', 'wa_templates', 'morning_brief', 'balance_reminder', 'delivery_reminder', 'visit_reminder'));
alter table public.automations drop constraint automations_check;
alter table public.automations add constraint automations_check check (case id
  when 'unanswered' then wait between 1 and 168
  when 'quote_followup' then wait between 1 and 60
  when 'balance_due' then wait between 1 and 60
  when 'review_request' then wait between 1 and 60
  when 'balance_reminder' then wait between 1 and 60
  when 'late_orders' then wait between 5 and 20
  when 'weekly_summary' then wait between 5 and 20
  when 'morning_brief' then wait between 5 and 20
  when 'delivery_reminder' then wait between 8 and 20
  when 'visit_reminder' then wait between 8 and 20
  else wait = 0 end);
insert into public.automations (id, enabled, wait) values
  ('balance_reminder', true, 3),
  ('delivery_reminder', true, 18),
  ('visit_reminder', true, 18);

-- What is due now, for the job (service key) and for the home page (reminders_todo below).
create function public.client_reminders(p_now timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  tz constant text := 'Africa/Casablanca';
  local timestamp := p_now at time zone tz;
  today date := local::date;
  hr int := extract(hour from local)::int;
  a jsonb := (select jsonb_object_agg(id, jsonb_build_object('on', enabled, 'wait', wait)) from public.automations);
  bw int := (a -> 'balance_reminder' ->> 'wait')::int;
begin
  if p_now is null then raise exception 'bad_time' using errcode = '22023'; end if;
  return jsonb_build_object(
    'balance_reminder', case when (a -> 'balance_reminder' ->> 'on')::boolean then (
      select coalesce(jsonb_agg(jsonb_build_object(
               'subject', o.id::text || ':' || n.nth, 'nth', n.nth, 'order', o.id, 'request', null,
               'number', o.number, 'client', c.name, 'email', c.email, 'phone', c.phone, 'lang', c.lang,
               'token', l.token, 'owed_c', o.agreed_c - m.paid_c - m.held_c, 'delivered_at', d.at)
             order by d.at, n.nth), '[]')
        from public.orders o join public.clients c on c.id = o.client_id
        cross join lateral public.order_money(o.id) m
        cross join lateral (select min(x.delivered_at) as at from public.deliveries x
                             where x.order_id = o.id and x.status = 'delivered') d
        left join lateral (select k.token from public.client_links k
                            where k.id = (public.link_of_quote(o.quote_id)).id
                              and (k.expires_at is null or k.expires_at > p_now)) l on true
        cross join lateral (
          -- the first, N days after delivery (at most 30 days late)
          select 1 as nth
           where d.at <= p_now - make_interval(days => bw) and d.at > p_now - interval '30 days'
             and not exists (select 1 from public.automation_sends s where s.key = 'balance_reminder' and s.subject = o.id::text || ':1')
          union all
          -- the second, 7 days after the first went (at most 60 days after delivery)
          select 2
           where d.at > p_now - interval '60 days'
             and exists (select 1 from public.automation_sends s where s.key = 'balance_reminder' and s.subject = o.id::text || ':1'
                            and s.ok and s.at <= p_now - interval '7 days')
             and not exists (select 1 from public.automation_sends s where s.key = 'balance_reminder' and s.subject = o.id::text || ':2')
        ) n
       where o.status in ('delivered', 'done') and not c.demo and not c.blocked
         and d.at is not null and o.agreed_c - m.paid_c - m.held_c > 0
    ) else '[]'::jsonb end,

    'delivery_reminder', case when (a -> 'delivery_reminder' ->> 'on')::boolean and hr >= (a -> 'delivery_reminder' ->> 'wait')::int then (
      select coalesce(jsonb_agg(jsonb_build_object(
               'subject', d.id::text || ':' || d.planned_on::text, 'order', o.id, 'request', null,
               'number', o.number, 'client', c.name, 'email', c.email, 'phone', c.phone, 'lang', c.lang,
               'token', l.token, 'on', d.planned_on, 'slot', d.slot, 'city', coalesce(d.city, c.city),
               'install', d.install, 'owed_c', greatest(o.agreed_c - m.paid_c - m.held_c, 0))
             order by d.slot nulls last, o.number), '[]')
        from public.deliveries d join public.orders o on o.id = d.order_id join public.clients c on c.id = o.client_id
        cross join lateral public.order_money(o.id) m
        left join lateral (select k.token from public.client_links k
                            where k.id = (public.link_of_quote(o.quote_id)).id
                              and (k.expires_at is null or k.expires_at > p_now)) l on true
       where d.mode = 'van' and d.status = 'planned' and d.planned_on = today + 1
         and o.status not in ('cancelled', 'on_hold') and not c.demo and not c.blocked
         and not exists (select 1 from public.automation_sends s
                          where s.key = 'delivery_reminder' and s.subject = d.id::text || ':' || d.planned_on::text)
    ) else '[]'::jsonb end,

    'visit_reminder', case when (a -> 'visit_reminder' ->> 'on')::boolean and hr >= (a -> 'visit_reminder' ->> 'wait')::int then (
      select coalesce(jsonb_agg(jsonb_build_object(
               'subject', v.id::text || ':' || to_char(v.starts_at at time zone tz, 'YYYY-MM-DD"T"HH24:MI'),
               'order', null, 'request', v.request_id, 'number', q.number,
               'client', c.name, 'email', c.email, 'phone', c.phone, 'lang', c.lang, 'token', l.token,
               'kind', v.kind, 'starts_at', v.starts_at, 'address', v.address, 'city', v.city)
             order by v.starts_at), '[]')
        from public.appointments v join public.clients c on c.id = v.client_id
        left join public.requests q on q.id = v.request_id
        left join lateral (select k.token from public.client_links k
                            where v.request_id is not null and k.request_id = v.request_id
                              and (k.expires_at is null or k.expires_at > p_now)) l on true
       where v.status = 'planned' and (v.starts_at at time zone tz)::date = today + 1
         and not c.demo and not c.blocked
         and not exists (select 1 from public.automation_sends s
                          where s.key = 'visit_reminder'
                            and s.subject = v.id::text || ':' || to_char(v.starts_at at time zone tz, 'YYYY-MM-DD"T"HH24:MI'))
    ) else '[]'::jsonb end);
end $$;
revoke execute on function public.client_reminders(timestamptz) from public, anon, authenticated;

-- The hourly job reads these beside automation_due (left as it is: other work patches its body).
grant execute on function public.client_reminders(timestamptz) to service_role;

-- The home page: reminders due now that the client can get on WhatsApp by hand (they have a phone).
-- The team sees the client's name and phone already; e-mails stay out.
create function public.reminders_todo() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if public.auth_role() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  r := public.client_reminders(now());
  return (
    select coalesce(jsonb_agg((x.v - 'email') || jsonb_build_object('key', k.key, 'has_email', x.v ->> 'email' is not null)), '[]'::jsonb)
      from jsonb_each(r) k cross join lateral jsonb_array_elements(k.value) x(v)
     where x.v ->> 'phone' is not null);
end $$;
revoke execute on function public.reminders_todo() from public, anon;
grant execute on function public.reminders_todo() to authenticated;

-- Sent by hand from the home page: kept in the ledger so neither the job nor the card sends it again.
create function public.reminder_sent_by_hand(p_key text, p_subject text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare found_ boolean;
begin
  if public.auth_role() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_key not in ('balance_reminder', 'delivery_reminder', 'visit_reminder') then raise exception 'bad_key' using errcode = '22023'; end if;
  select exists (select 1 from jsonb_array_elements(public.client_reminders(now()) -> p_key) x(v) where x.v ->> 'subject' = p_subject) into found_;
  if not found_ then return false; end if;
  insert into public.automation_sends (key, subject, ok, detail)
  values (p_key, p_subject, true, jsonb_build_object('by_hand', true, 'by', auth.uid()))
  on conflict (key, subject) do nothing;
  return true;
end $$;
revoke execute on function public.reminder_sent_by_hand(text, text) from public, anon;
grant execute on function public.reminder_sent_by_hand(text, text) to authenticated;
