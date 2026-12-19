-- CON-313 (ADR 0028): the team writes down a request for a client who phones or walks in.
-- The client card is found by phone the way submit_request() finds it, and never overwritten:
-- only a missing e-mail or city is filled in. Then the request is followed like any other.
-- Called by the signed-in team, who may only enter requests with "sales.write"; the tables keep
-- no insert policy, so this function is the one way in from the admin.

create function public.enter_request(p jsonb)
returns table (number text, client_new boolean, duplicate_of text)
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := nullif(btrim(p ->> 'phone'), '');
  v_email text := lower(nullif(btrim(p ->> 'email'), ''));
  v_city text := nullif(btrim(p ->> 'city'), '');
  v_source text := p ->> 'source';
  v_client uuid; v_blocked boolean; v_new boolean := false; v_dup uuid; r public.requests;
begin
  if not public.can('sales.write') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_source is null or v_source not in ('phone', 'showroom', 'whatsapp', 'other') then
    raise exception 'channel' using errcode = '22023';
  end if;
  -- a person on the phone or in the showroom always gives a number: it is the card's key
  if v_phone is null or v_phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'phone' using errcode = '22023';
  end if;

  insert into public.clients (name, phone, email, city, lang, updated_by)
  values (btrim(p ->> 'name'), v_phone, v_email, v_city, coalesce(p ->> 'lang', 'fr'), auth.uid())
  on conflict (phone) do nothing
  returning clients.id, clients.blocked into v_client, v_blocked;
  if v_client is not null then
    v_new := true;
  else
    select c.id, c.blocked into v_client, v_blocked from public.clients c where c.phone = v_phone for update;
    -- fill what the card is missing; never overwrite what the team wrote
    update public.clients c set email = coalesce(c.email, v_email), city = coalesce(c.city, v_city), updated_by = auth.uid()
     where c.id = v_client and ((c.email is null and v_email is not null) or (c.city is null and v_city is not null));
  end if;
  -- a blocked client gets no new request from the team either: the form says so
  if v_blocked then
    raise exception 'blocked' using errcode = 'P0001';
  end if;

  select q.id into v_dup from public.requests q
   where q.client_id = v_client and q.created_at > now() - interval '7 days' and q.status <> 'spam'
   order by q.created_at desc limit 1;

  insert into public.requests (client_id, source, status, topic, message, city, reply_by, lang, duplicate_of, updated_by)
  values (
    v_client, v_source::public.request_source, 'new', nullif(btrim(p ->> 'topic'), ''), nullif(btrim(p ->> 'message'), ''),
    v_city, case when v_source = 'whatsapp' then 'whatsapp' else 'phone' end, coalesce(p ->> 'lang', 'fr'), v_dup, auth.uid()
  )
  returning * into r;

  return query select r.number, v_new, (select q.number from public.requests q where q.id = v_dup);
end $$;
revoke execute on function public.enter_request(jsonb) from public, anon;
grant execute on function public.enter_request(jsonb) to authenticated;
