-- New values used by the quotes migration. Postgres only lets a new enum value
-- be used once the transaction that added it has committed, so they come first.
alter type public.request_status add value 'won' after 'quoted';
alter type public.event_kind add value 'quote';
