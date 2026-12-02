-- Uploads that nothing points to.
-- Photos, signatures and visitors' files go straight from the phone to storage
-- through a one-time link, and the row that points to them is written afterwards.
-- When that second step never happens (connection lost, tab closed, request
-- abandoned), the file stays in storage with nothing pointing at it. This lists
-- those files once they are a day old (an upload link lives 2 hours), so the
-- hourly cron can remove them through the storage API.

create function public.orphan_files(p_bucket text, p_limit integer default 200, p_older interval default interval '1 day')
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where p_bucket in ('work', 'request-files')
    and o.bucket_id = p_bucket
    and o.created_at < now() - greatest(coalesce(p_older, interval '1 day'), interval '0')
    and case p_bucket
      when 'work' then
        not exists (select 1 from public.order_photos x where x.path = o.name)
        and not exists (select 1 from public.deliveries x where x.signature_path = o.name)
        and not exists (select 1 from public.appointment_photos x where x.path = o.name)
        and not exists (select 1 from public.aftersales_cases x where o.name = any (x.photos))
      when 'request-files' then
        not exists (select 1 from public.request_files x where x.path = o.name)
    end
  order by o.created_at
  limit least(greatest(coalesce(p_limit, 200), 1), 1000)
$$;

revoke all on function public.orphan_files(text, integer, interval) from public, anon, authenticated;
grant execute on function public.orphan_files(text, integer, interval) to service_role;

comment on function public.orphan_files(text, integer, interval) is
  'Files in work or request-files that no row points to, a day or more after upload. Cron only.';
