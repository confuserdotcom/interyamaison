-- New values used by the production migration. Postgres only lets a new enum value
-- be used once the transaction that added it has committed, so they come first.
alter type public.order_event_kind add value if not exists 'step';
alter type public.order_event_kind add value if not exists 'photo';
