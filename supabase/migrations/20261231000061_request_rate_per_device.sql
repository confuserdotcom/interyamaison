-- CON-402: quote requests were limited to 5 an hour per address only. Mobile networks put many
-- phones behind one address (carrier-grade NAT), so the sixth client on it was refused, as orders
-- were before CON-394.
--
-- submit_request() keeps its own limit of 5 an hour on the key it is given; the server now gives it
-- the browser's hashed key ("dev:<hash>", the iy_dev cookie) instead of the address. This function,
-- called by the server just before, holds the address (30 an hour, so a script that drops its cookie
-- is still held) and the whole site (500 an hour).
-- On a database without this function the server sees PGRST202 and passes the address as before.

create function public.request_rate(p_ip_hash text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if nullif(p_ip_hash, '') is not null and not public.take_rate_limit('request-ip:' || p_ip_hash, 30, interval '1 hour') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  if not public.take_rate_limit('request:all', 500, interval '1 hour') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
end $$;

revoke execute on function public.request_rate(text) from public, anon, authenticated;
grant execute on function public.request_rate(text) to service_role;
