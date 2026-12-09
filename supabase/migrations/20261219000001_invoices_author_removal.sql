-- CON-96: removing a staff account that issued an invoice failed with `invoice_frozen`.
-- invoices.created_by references profiles `on delete set null`, and the frozen trigger refused that
-- update too. It now lets through exactly one more change: the database's own foreign-key action
-- clearing created_by (pg_trigger_depth() > 1: it runs inside the cascade, never from a client),
-- with every other column unchanged. A hand-made update of created_by is still refused.
-- Same pattern as shop_rate_sets_frozen (20261218000001).

create or replace function public.invoices_frozen() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception 'invoice_frozen' using errcode = 'P0001'; end if;
  -- to_jsonb: invoice_lines has no pdf_path, and plpgsql would not skip old.pdf_path there
  if tg_table_name = 'invoices' and to_jsonb(old) ->> 'pdf_path' is null and to_jsonb(new) ->> 'pdf_path' is not null
     and (to_jsonb(new) - 'pdf_path') = (to_jsonb(old) - 'pdf_path') then
    return new;
  end if;
  -- an account removed: the foreign key's `on delete set null`, and only that
  if tg_table_name = 'invoices' and pg_trigger_depth() > 1
     and to_jsonb(old) ->> 'created_by' is not null and to_jsonb(new) ->> 'created_by' is null
     and (to_jsonb(new) - 'created_by') = (to_jsonb(old) - 'created_by') then
    return new;
  end if;
  raise exception 'invoice_frozen' using errcode = 'P0001';
end $$;
