-- every call to or from an outside service, for the services page and debugging
create table public.integration_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  service text not null,
  direction text not null check (direction in ('out', 'in')),
  kind text not null,
  ok boolean not null,
  external_id text,
  detail jsonb not null default '{}',
  -- a webhook delivered twice is recorded once (idempotency by the service's own id)
  unique (service, external_id)
);
create index integration_events_recent on public.integration_events (service, at desc);
alter table public.integration_events enable row level security;

create policy "manager reads service events" on public.integration_events
  for select to authenticated using (public.is_manager());

-- written only by the server with the service key
revoke all on public.integration_events from anon, authenticated;
grant select on public.integration_events to authenticated;
