-- CON-100: the checkout and the lead form had no rate limit, so a script could
-- flood orders or contact leads. Same pattern as design_rate (20261215000002):
-- a per-address limit keyed on a hash of the visitor's address, plus an overall
-- limit for the whole site, so made-up hashes are still held back.
-- The server passes the hash (lib/requests/submit.ts ipHash); the address never leaves.

create function public.order_rate(p_ip_hash text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if nullif(p_ip_hash, '') is not null and not public.take_rate_limit('order:' || p_ip_hash, 5, interval '1 hour') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  if not public.take_rate_limit('order:all', 300, interval '1 hour') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
end $$;

-- Leads are a little more generous than orders: a client may call the contact
-- form several times, an order more than five times an hour is a script.
create function public.lead_rate(p_ip_hash text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if nullif(p_ip_hash, '') is not null and not public.take_rate_limit('lead:' || p_ip_hash, 10, interval '1 hour') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  if not public.take_rate_limit('lead:all', 2000, interval '1 hour') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
end $$;

-- Only the service role (the server actions) may call these, like design_rate.
revoke execute on function public.order_rate(text) from public, anon, authenticated;
revoke execute on function public.lead_rate(text) from public, anon, authenticated;
grant execute on function public.order_rate(text) to service_role;
grant execute on function public.lead_rate(text) to service_role;