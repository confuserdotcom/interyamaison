-- Phase 9c: WhatsApp at zero running cost. The client writes first; that opens Meta's free
-- 24-hour window, inside which the atelier may send anything for free. Outside it, nothing
-- goes on WhatsApp unless the manager turns paid templates on (wa_templates, off).

create table public.whatsapp_contacts (
  phone text primary key check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  name text check (char_length(name) <= 120),
  last_in_at timestamptz,
  last_out_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.whatsapp_contacts enable row level security;
create policy "team reads whatsapp contacts" on public.whatsapp_contacts
  for select to authenticated using (public.auth_role() is not null);
revoke all on public.whatsapp_contacts from anon, authenticated;
grant select on public.whatsapp_contacts to authenticated;

-- when the free window closes for this phone, or null when it is closed
create function public.whatsapp_window(p_phone text, p_now timestamptz) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select case when c.last_in_at > p_now - interval '24 hours' then c.last_in_at + interval '24 hours' end
    from public.whatsapp_contacts c where c.phone = p_phone
$$;

-- One message from a client: stored once, tied to the client and a request, window opened.
create function public.whatsapp_inbound(p_msg jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_id text := p_msg ->> 'id';
  v_phone text := '+' || regexp_replace(coalesce(p_msg ->> 'from', ''), '\D', '', 'g');
  v_text text := left(coalesce(p_msg ->> 'text', ''), 4000);
  v_name text := left(nullif(btrim(p_msg ->> 'name'), ''), 120);
  v_at timestamptz := coalesce((p_msg ->> 'at')::timestamptz, now());
  v_num text := substring(upper(v_text) from 'D-\d{4}-\d{4,}');
  c public.clients; r public.requests; v_rid uuid; created boolean := false; named boolean := false;
begin
  if v_id is null or v_phone !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'bad_message' using errcode = '22023'; end if;
  insert into public.integration_events (service, direction, kind, ok, external_id, detail)
  values ('whatsapp', 'in', 'message', true, v_id, jsonb_build_object('from', v_phone))
  on conflict (service, external_id) do nothing;
  if not found then return jsonb_build_object('duplicate', true); end if;

  insert into public.whatsapp_contacts as w (phone, name, last_in_at) values (v_phone, v_name, v_at)
  on conflict (phone) do update set last_in_at = greatest(w.last_in_at, excluded.last_in_at), name = coalesce(excluded.name, w.name);

  select * into c from public.clients where phone = v_phone;
  if c.id is not null and v_num is not null then
    select * into r from public.requests where number = v_num and client_id = c.id;
    named := r.id is not null;
  end if;
  if r.id is null and c.id is not null then
    -- still open; a won request (now an order) for 90 days, so a client writing about their order lands on it
    select * into r from public.requests where client_id = c.id and status not in ('spam', 'lost')
       and (status <> 'won' or created_at > v_at - interval '90 days')
     order by created_at desc limit 1;
  end if;
  if r.id is null then
    -- a number the atelier does not know (or no open request): a new request, like the site's
    -- no ip_hash: a server call, not the site's form, so no rate limit
    select s.id into v_rid from public.submit_request(jsonb_build_object(
      'name', coalesce(v_name, c.name, 'Client WhatsApp'), 'phone', v_phone, 'source', 'whatsapp',
      'message', v_text, 'lang', coalesce(c.lang, 'fr'))) s;
    select * into r from public.requests where id = v_rid;
    created := true;
    select * into c from public.clients where id = r.client_id;
  end if;

  insert into public.request_events (request_id, actor, kind, body, meta)
  -- its own kind: the reply trigger, reply times and call-backs only count the atelier's whatsapp/call/email
  values (r.id, null, 'whatsapp_in', v_text, jsonb_build_object('wamid', v_id, 'name', v_name));

  return jsonb_build_object('duplicate', false, 'request_id', r.id, 'number', r.number, 'client_id', c.id,
    'created', created, 'named', named, 'lang', coalesce(c.lang, 'fr'), 'client', c.name, 'has_email', c.email is not null);
end $$;

revoke execute on function public.whatsapp_window(text, timestamptz) from public, anon, authenticated;
revoke execute on function public.whatsapp_inbound(jsonb) from public, anon, authenticated;
grant execute on function public.whatsapp_window(text, timestamptz) to service_role;
grant execute on function public.whatsapp_inbound(jsonb) to service_role;

-- Paid templates: off. When on, messages outside the free window go as approved templates.
alter table public.automations drop constraint automations_id_check;
alter table public.automations add constraint automations_id_check
  check (id in ('auto_reply', 'unanswered', 'quote_followup', 'late_orders', 'balance_due', 'weekly_summary', 'review_request', 'wa_templates'));
insert into public.automations (id, enabled, wait) values ('wa_templates', false, 0);

-- The follow-up and the review request also carry the client's phone, so the free window can be tried first.
alter function public.automation_due(timestamptz) rename to automation_due_9b;
revoke execute on function public.automation_due_9b(timestamptz) from public, anon, authenticated;
create function public.automation_due(p_now timestamptz default now()) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb := public.automation_due_9b(p_now);
begin
  return r || jsonb_build_object(
    'quote_followup', (select coalesce(jsonb_agg(x.v || jsonb_build_object('phone', c.phone) order by x.i), '[]'::jsonb)
                         from jsonb_array_elements(coalesce(r -> 'quote_followup', '[]')) with ordinality x(v, i)
                         left join public.quotes q on q.id = (x.v ->> 'subject')::uuid
                         left join public.clients c on c.id = q.client_id),
    'review_request', (select coalesce(jsonb_agg(x.v || jsonb_build_object('phone', c.phone) order by x.i), '[]'::jsonb)
                         from jsonb_array_elements(coalesce(r -> 'review_request', '[]')) with ordinality x(v, i)
                         left join public.orders o on o.id = (x.v ->> 'subject')::uuid
                         left join public.clients c on c.id = o.client_id));
end $$;
revoke execute on function public.automation_due(timestamptz) from public, anon, authenticated;
grant execute on function public.automation_due(timestamptz) to service_role;
