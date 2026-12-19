-- What a staff member chose about the onboarding (CON-310): for now whether they hid the set-up guide
-- on Aujourd'hui. What the guide ticks is read from the atelier's own data, never stored here. It
-- sits in the person's own admin_prefs row, so it follows them across devices; the row's RLS
-- already limits it to its owner.

alter table public.admin_prefs add column onboarding jsonb not null default '{}'
  check (jsonb_typeof(onboarding) = 'object' and pg_column_size(onboarding) < 2048);
comment on column public.admin_prefs.onboarding is 'Onboarding choices of the person ({"guideHidden": true}); what is done is read from the data.';
