-- Saved views on every list (CON-231). The Boîte's list calls itself `requests` in the app (its
-- address), not `inbox`; Suppliers had no entry. `inbox` stays, so a row saved under it keeps working.
-- Remote databases need the owner's yes.
create or replace function public.view_page_cap(p_page text) returns text
language sql immutable set search_path = '' as $$
  select case p_page
    when 'clients' then 'sales.read'
    when 'inbox' then 'sales.read'
    when 'requests' then 'sales.read'
    when 'orders' then 'sales.read'
    when 'quotes' then 'sales.read'
    when 'sav' then 'sales.read'
    when 'products' then 'sales.read'
    when 'invoices' then 'invoices.read'
    when 'production' then 'production.work'
    when 'deliveries' then 'deliveries.read'
    when 'stock' then 'stock.read'
    when 'suppliers' then 'stock.read'
  end
$$;
