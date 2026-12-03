-- Global search (admin v2, D7, D36): one call for the Cmd+K palette and the phone's "Rechercher".
-- security invoker, so row-level security decides what each role sees.

create extension if not exists pg_trgm with schema extensions;

-- phone digits without the country code or the leading 0, so "06 25 57 82 72" and "+212625578272" meet
alter table public.clients add column phone_key text
  generated always as (regexp_replace(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), '^(212|0)', '')) stored;

create index clients_name_trgm on public.clients using gin (lower(name) extensions.gin_trgm_ops);
create index clients_email_trgm on public.clients using gin (lower(coalesce(email, '')) extensions.gin_trgm_ops);
create index clients_phone_key_trgm on public.clients using gin (phone_key extensions.gin_trgm_ops);
create index requests_number_trgm on public.requests using gin (number extensions.gin_trgm_ops);
create index quotes_number_trgm on public.quotes using gin (number extensions.gin_trgm_ops);
create index orders_number_trgm on public.orders using gin (number extensions.gin_trgm_ops);
create index materials_name_trgm on public.materials using gin (lower(name) extensions.gin_trgm_ops);
create index suppliers_name_trgm on public.suppliers using gin (lower(name) extensions.gin_trgm_ops);

create function public.admin_search(q text, lim integer default 20)
returns table (kind text, id uuid, ref text, title text, subtitle text, status text, href text)
language plpgsql stable security invoker set search_path = '' as $$
declare
  t text := lower(btrim(coalesce(q, '')));
  digits text := regexp_replace(regexp_replace(t, '\D', '', 'g'), '^(212|0)', '');
  n integer := least(greatest(coalesce(lim, 20), 1), 50);
  pat text;
begin
  if char_length(t) < 2 or char_length(t) > 100 then return; end if;
  perform set_config('statement_timeout', '2000', true);
  pat := '%' || replace(replace(replace(t, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return query
  with hits as (
    select 'request'::text as kind, r.id, r.number as ref, c.name as title, r.topic as subtitle, r.status::text as status,
           '/admin/requests/' || r.number as href, case when lower(r.number) = t then 0 else 2 end as rank, r.created_at as at
      from public.requests r join public.clients c on c.id = r.client_id
     where lower(r.number) like pat
    union all
    select 'quote', qu.id, qu.number, c.name, null, qu.status::text, '/admin/quotes/' || qu.number,
           case when lower(qu.number) = t then 0 else 2 end, qu.created_at
      from public.quotes qu join public.clients c on c.id = qu.client_id
     where lower(qu.number) like pat
    union all
    select 'order', o.id, o.number, c.name, null, o.status::text, '/admin/orders/' || o.number,
           case when lower(o.number) = t then 0 else 2 end, o.created_at
      from public.orders o join public.clients c on c.id = o.client_id
     where lower(o.number) like pat
    union all
    select 'client', c.id, coalesce(c.phone, ''), c.name, c.city, null, '/admin/clients/' || c.id,
           case when lower(c.name) = t or (char_length(digits) >= 6 and c.phone_key = digits) then 0 else 1 end, c.created_at
      from public.clients c
     where lower(c.name) like pat
        or lower(coalesce(c.email, '')) like pat
        or (char_length(digits) >= 4 and c.phone_key like '%' || digits || '%')
    union all
    select 'material', m.id, coalesce(m.variant, ''), m.name, null, null, '/admin/stock/' || m.id, 3, m.created_at
      from public.materials m
     where lower(m.name) like pat
    union all
    select 'supplier', sp.id, coalesce(sp.phone, ''), sp.name, null, null, '/admin/stock/suppliers#s-' || sp.id, 3, sp.created_at
      from public.suppliers sp
     where lower(sp.name) like pat
  )
  select h.kind, h.id, h.ref, h.title, h.subtitle, h.status, h.href
    from hits h
   order by h.rank, h.at desc
   limit n;
end $$;

revoke all on function public.admin_search(text, integer) from public, anon;
grant execute on function public.admin_search(text, integer) to authenticated;
