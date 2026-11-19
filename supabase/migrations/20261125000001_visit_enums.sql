-- Phase 5c: a new timeline entry on requests for visits. A new enum value can't be
-- used in the transaction that adds it, so it gets a migration of its own.
alter type public.event_kind add value if not exists 'visit';
