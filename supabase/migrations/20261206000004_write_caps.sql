-- A1: every write RPC and policy that only asked "is this a team member" now asks for the capability (D5),
-- so the accountant (read-only) and the artisan (work only) are refused by the database, not just the screen.
create or replace function pg_temp.swap(p_fn regprocedure, p_old text, p_new text, p_n integer default 1) returns void
language plpgsql as $$
declare src text := pg_get_functiondef(p_fn); hits integer;
begin
  hits := (length(src) - length(replace(src, p_old, ''))) / length(p_old);
  if hits <> p_n then raise exception '% has % copies of the guard, expected %', p_fn, hits, p_n; end if;
  execute replace(src, p_old, p_new);
end $$;

create or replace function pg_temp.need(p_fn regprocedure, p_cap text) returns void language sql as $$
  select pg_temp.swap(p_fn, 'perform public.check_team();', format('perform public.check_can(%L);', p_cap));
$$;

select pg_temp.need('public.create_quote(uuid,uuid,jsonb)', 'sales.write');
select pg_temp.need('public.save_quote(uuid,integer,jsonb)', 'sales.write');
select pg_temp.need('public.send_quote(uuid,integer,text)', 'sales.write');
select pg_temp.need('public.revise_quote(uuid)', 'sales.write');
select pg_temp.need('public.accept_quote(uuid,integer)', 'sales.write');
select pg_temp.need('public.decline_quote(uuid,text)', 'sales.write');
select pg_temp.need('public.record_payment(uuid,public.pay_kind,public.pay_method,bigint,date,text)', 'payments.write');
select pg_temp.need('public.courier_paid(uuid,date)', 'payments.write');
select pg_temp.need('public.void_payment(uuid,text)', 'payments.write');
select pg_temp.need('public.create_payment_link(uuid,public.pay_kind,bigint,integer)', 'payments.write');
select pg_temp.need('public.cancel_payment_link(uuid)', 'payments.write');
select pg_temp.need('public.change_price(uuid,integer,bigint,text)', 'sales.write');
select pg_temp.need('public.cancel_order(uuid,integer,text,text)', 'sales.write');
select pg_temp.need('public.client_link_for(uuid,uuid)', 'sales.write');
select pg_temp.need('public.extend_client_link(uuid,integer)', 'sales.write');
select pg_temp.need('public.reset_client_link(uuid)', 'sales.write');
select pg_temp.need('public.set_item_steps(uuid,public.step_kind[])', 'sales.write');
select pg_temp.need('public.show_order_photo(uuid,boolean)', 'production.work');
select pg_temp.need('public.save_delivery(uuid,integer,uuid,jsonb)', 'deliveries.write');
select pg_temp.need('public.delivery_step(uuid,public.delivery_status,text,text)', 'deliveries.write');
select pg_temp.need('public.add_delivery_photo(uuid,text)', 'deliveries.write');
select pg_temp.need('public.save_appointment(uuid,integer,jsonb)', 'sales.write');
select pg_temp.need('public.appointment_step(uuid,integer,public.appointment_status,jsonb)', 'sales.write');
select pg_temp.need('public.add_appointment_photo(uuid,text)', 'sales.write');
select pg_temp.need('public.save_supplier(uuid,integer,jsonb)', 'purchasing.write');
select pg_temp.need('public.save_material(uuid,integer,jsonb)', 'purchasing.write');
select pg_temp.need('public.reserve_order(uuid,jsonb)', 'sales.write');
select pg_temp.need('public.reserve_by_hand(uuid,uuid,numeric)', 'sales.write');
select pg_temp.need('public.drop_reservation(uuid)', 'sales.write');
select pg_temp.need('public.save_purchase(uuid,integer,jsonb)', 'purchasing.write');
select pg_temp.need('public.send_purchase(uuid,integer)', 'purchasing.write');
select pg_temp.need('public.receive_purchase(uuid,integer,jsonb)', 'stock.move');
select pg_temp.need('public.cancel_purchase(uuid,integer)', 'purchasing.write');

alter policy "team edits clients" on public.clients using (public.can('sales.write')) with check (public.can('sales.write'));
alter policy "team moves orders" on public.orders using (public.can('sales.write')) with check (public.can('sales.write'));
alter policy "team updates requests" on public.requests using (public.can('sales.write')) with check (public.can('sales.write'));
alter policy "team writes order notes and replies" on public.order_events with check (
  public.can('sales.write') and actor = auth.uid() and kind in ('note', 'whatsapp', 'call', 'email'));
alter policy "team writes replies and notes" on public.request_events with check (
  public.can('sales.write') and actor = auth.uid() and kind in ('whatsapp', 'call', 'email', 'note'));
