-- The language a staff member reads the admin in (CON-97, ADR 0007): fr or en, null for no choice
-- (the app then uses this device's cookie, then French). It sits in the same row as the sidebar
-- choices (CON-91), so it follows the person across devices. The row's RLS already limits it to
-- its owner.

alter table public.admin_prefs add column lang text check (lang in ('fr', 'en'));
comment on column public.admin_prefs.lang is 'Admin language the person chose (fr or en); null means no choice yet.';
