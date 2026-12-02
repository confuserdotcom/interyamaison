-- Phase 7 (invoices): new enum values first, in their own transaction, so the next migration can use them.
alter type public.order_event_kind add value if not exists 'invoice';
alter type public.order_event_kind add value if not exists 'credit_note';
