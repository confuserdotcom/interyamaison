-- CON-411: review photos (CON-387, ADR 0035) live in two buckets, outside the database. When the
-- demo is removed, its reviews' rows went but their files stayed, and a public copy could still be
-- read by anyone holding its address. Two changes:
--   1. both doors that remove the demo (the manager's purge_demo, the scheduler's end_expired_demo)
--      now also name the review photos they removed, so the server deletes them at once, as it
--      already does for the orders' and visits' folders;
--   2. the hourly orphan sweep covers both review buckets, the net for anything left behind
--      (a removal that failed mid-way, a photo replaced while the server stopped).

-- the photos of the demo's reviews, read just before demo_purge_rows() deletes those rows
create function public.demo_review_photos() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'review_photos', coalesce((select jsonb_agg(r.photo) from public.reviews r join public.clients c on c.id = r.client_id
                                where c.demo and r.photo is not null), '[]'::jsonb),
    'review_photos_public', coalesce((select jsonb_agg(r.photo_public) from public.reviews r join public.clients c on c.id = r.client_id
                                       where c.demo and r.photo_public is not null), '[]'::jsonb))
$$;
revoke all on function public.demo_review_photos() from public, anon, authenticated;

create or replace function public.purge_demo() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare photos jsonb;
begin
  if not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;
  photos := public.demo_review_photos();
  return public.demo_purge_rows() || photos;
end $$;
revoke all on function public.purge_demo() from public, anon;
grant execute on function public.purge_demo() to authenticated;

create or replace function public.end_expired_demo() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare photos jsonb;
begin
  if not exists (select 1 from public.demo_run where ends_at <= now()) then return null; end if;
  photos := public.demo_review_photos();
  return public.demo_purge_rows() || photos;
end $$;
revoke all on function public.end_expired_demo() from public, anon, authenticated;
grant execute on function public.end_expired_demo() to service_role;

-- the sweep, as in 20261230000001_shop_receipts.sql, plus the two review buckets
create or replace function public.orphan_files(p_bucket text, p_limit integer default 200, p_older interval default interval '1 day')
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where p_bucket in ('work', 'request-files', 'receipts', 'review-photos', 'review-photos-public')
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
      when 'receipts' then
        not exists (select 1 from public.shop_receipts x where x.path = o.name)
      when 'review-photos' then
        not exists (select 1 from public.reviews x where x.photo = o.name)
      when 'review-photos-public' then
        not exists (select 1 from public.reviews x where x.photo_public = o.name)
    end
  order by o.created_at
  limit least(greatest(coalesce(p_limit, 200), 1), 1000)
$$;
comment on function public.orphan_files(text, integer, interval) is
  'Files in work, request-files, receipts, review-photos or review-photos-public that no row points to, a day or more after upload. Cron only.';
