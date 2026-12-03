-- Link an atelier order to the web order it came from (CON-23, ADR 0002).
--
-- Set only by the "convert to atelier order" function (CON-24). Unique, so a web order is
-- converted once at most. "on delete restrict": a web order that became atelier work stays as the
-- record of the sale. Who reads it follows the orders table (team only); nobody outside the
-- server writes it, because authenticated may only update (status, due_on, note) on orders.
alter table public.orders
  add column shop_order_id uuid unique references public.shop_orders (id) on delete restrict;
