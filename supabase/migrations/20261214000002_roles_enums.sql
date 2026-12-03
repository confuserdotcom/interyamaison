-- A1: three more roles. New enum values must be committed before any statement uses them,
-- so they live alone in this migration (D30).
alter type public.app_role add value if not exists 'owner' before 'manager';
alter type public.app_role add value if not exists 'artisan';
alter type public.app_role add value if not exists 'accountant';
