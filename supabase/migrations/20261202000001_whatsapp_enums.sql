-- Phase 9c: a client who first writes on WhatsApp becomes a request like any other, and
-- what the client writes there is its own kind of event: never mistaken for the atelier's answer.
alter type public.request_source add value if not exists 'whatsapp';
alter type public.event_kind add value if not exists 'whatsapp_in';
