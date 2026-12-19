-- CON-313: a request the team writes down for a client who phones or walks in. Its channel says
-- how the client came: on the phone, at the showroom, or another way (WhatsApp is already a source).
-- On their own, before they are used: a new enum value cannot be used in the transaction that adds it.
alter type public.request_source add value if not exists 'phone';
alter type public.request_source add value if not exists 'showroom';
alter type public.request_source add value if not exists 'other';
