-- CON-394: mobile networks put many phones behind one public address
-- (carrier-grade NAT), so "5 orders an hour per address" could refuse the sixth
-- real client on that address during a busy hour.
--
-- The limit now counts the device first: the server gives each browser a random
-- key in an httpOnly cookie (lib/requests/device.ts) and passes a hash of it.
--   * per device:  5 orders / 10 leads an hour (the old per-address numbers);
--   * per address: 30 orders / 60 leads an hour, so a script that drops its
--     cookie on every try is still held, while ~6 busy phones on one address are not;
--   * whole site:  300 orders / 2000 leads an hour, unchanged.
-- With no device key (an old server, or a caller that sends none) the device
-- line is skipped and the address and site lines still hold.

drop function public.order_rate(text);
drop function public.lead_rate(text);

create function public.order_rate(p_ip_hash text default null, p_device text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if nullif(p_device, '') is not null and not public.take_rate_limit('order:dev:' || p_device, 5, interval '1 hour') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  if nullif(p_ip_hash, '') is not null and not public.take_rate_limit('order:' || p_ip_hash, 30, interval '1 hour') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  if not public.take_rate_limit('order:all', 300, interval '1 hour') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
end $$;

create function public.lead_rate(p_ip_hash text default null, p_device text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if nullif(p_device, '') is not null and not public.take_rate_limit('lead:dev:' || p_device, 10, interval '1 hour') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  if nullif(p_ip_hash, '') is not null and not public.take_rate_limit('lead:' || p_ip_hash, 60, interval '1 hour') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  if not public.take_rate_limit('lead:all', 2000, interval '1 hour') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
end $$;

-- Only the service role (the server actions) may call these, as before.
revoke execute on function public.order_rate(text, text) from public, anon, authenticated;
revoke execute on function public.lead_rate(text, text) from public, anon, authenticated;
grant execute on function public.order_rate(text, text) to service_role;
grant execute on function public.lead_rate(text, text) to service_role;
