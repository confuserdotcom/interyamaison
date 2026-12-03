-- A1: reads follow the matrix where the artisan's screens don't need the table.
-- The artisan's production and delivery views are security-invoker and still read clients, orders,
-- order_items and deliveries; prices on those rows are hidden by the screens only (column grants: see /cso).
alter policy "team reads payments" on public.payments using (public.can('sales.read'));
alter policy "team reads payment links" on public.payment_links using (public.can('sales.read'));
alter policy "team reads quotes" on public.quotes using (public.can('sales.read'));
alter policy "team reads quote lines" on public.quote_lines using (public.can('sales.read'));
alter policy "team reads requests" on public.requests using (public.can('sales.read'));
alter policy "team reads timeline" on public.request_events using (public.can('sales.read'));
alter policy "team reads client links" on public.client_links using (public.can('sales.read'));
alter policy "team reads leads" on public.leads using (public.can('sales.read'));
alter policy "team reads shop orders" on public.shop_orders using (public.can('sales.read'));
alter policy "team reads whatsapp contacts" on public.whatsapp_contacts using (public.can('sales.read'));
-- the artisan receives deliveries from suppliers, so purchases stay readable to whoever moves stock
alter policy "team reads purchases" on public.purchase_orders using (public.can('purchasing.read') or public.can('stock.move'));
alter policy "team reads purchase lines" on public.purchase_lines using (public.can('purchasing.read') or public.can('stock.move'));
alter policy "team reads suppliers" on public.suppliers using (public.can('purchasing.read') or public.can('stock.move'));
