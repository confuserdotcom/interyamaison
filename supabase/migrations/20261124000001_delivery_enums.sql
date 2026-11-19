-- Phase 5b: a new timeline entry for deliveries. A new enum value can't be used in
-- the transaction that adds it, so it gets a migration of its own.
alter type public.order_event_kind add value if not exists 'delivery';
