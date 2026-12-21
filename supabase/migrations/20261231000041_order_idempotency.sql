-- An order sent twice is stored once (CON-393).
--
-- On a weak phone network the first "send" can reach the server while its answer is lost; the
-- client taps again and, before this, the atelier got two orders (and the client maybe two card
-- payments). The checkout now sends one key per attempt, kept while the cart and the form are
-- unchanged. A second insert with the same key fails on this constraint, and placeOrder answers
-- the first order's ref instead of storing a new one.
--
-- Null for orders from before this change and for rows written by hand: a unique constraint lets
-- any number of nulls through. The key is not a secret and says nothing about the client.
-- RLS is unchanged: the column sits on a table whose policies already cover every row.

alter table public.shop_orders
  add column idempotency_key uuid,
  add constraint shop_orders_idempotency_key_unique unique (idempotency_key);

-- set once by the server when the order is stored; staff have no reason to change it
revoke update (idempotency_key) on public.shop_orders from authenticated;
