-- A quote's save writes only the lines that changed (CON-242).
--
-- put_quote_lines used to delete every line and insert them all again, so each save wrote every
-- line twice into `activity`, even when only the note changed. A draft saves itself as it is typed
-- (CON-184), so that grew quickly and hid the real changes. Now:
--   - a line sent with the same values in the same place is not touched;
--   - a line whose words or amounts changed, in the same place, is updated;
--   - a line that moved is deleted and inserted again with the same id: the (quote, position) key
--     is checked row by row, so moving lines in place could collide;
--   - a new line is inserted, a line no longer sent is deleted.
-- Ids are kept, as before; save_quote's discount check compares with the stored line by id. An id
-- that belongs to another quote is never taken over: that line is added as a new one.
-- The quote's total is worked out as before. Remote databases need the owner's yes.

create or replace function public.put_quote_lines(p_quote uuid, p_lines jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare t bigint;
begin
  if jsonb_typeof(coalesce(p_lines, '[]'::jsonb)) <> 'array' then raise exception 'bad_lines' using errcode = 'P0001'; end if;
  if jsonb_array_length(coalesce(p_lines, '[]'::jsonb)) > 50 then raise exception 'too_many_lines' using errcode = 'P0001'; end if;

  create temp table incoming on commit drop as
  select (case when exists (select 1 from public.quote_lines o where o.id = nullif(l ->> 'id', '')::uuid and o.quote_id = p_quote)
               then nullif(l ->> 'id', '')::uuid end) as id,
         i::integer as position,
         coalesce(nullif(l ->> 'kind', ''), 'item')::public.line_kind as kind,
         btrim(l ->> 'label') as label,
         nullif(btrim(coalesce(l ->> 'detail', '')), '') as detail,
         coalesce((l ->> 'qty')::integer, 1) as qty,
         (l ->> 'unit_c')::bigint as unit_c,
         coalesce((l ->> 'discount_c')::bigint, 0) as discount_c,
         nullif(l -> 'design', 'null'::jsonb) as design
    from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) with ordinality as x (l, i);

  -- gone, or moved: out first, so no two lines ever hold the same place
  delete from public.quote_lines o
   where o.quote_id = p_quote
     and not exists (select 1 from incoming n where n.id = o.id and n.position = o.position);

  update public.quote_lines o
     set kind = n.kind, label = n.label, detail = n.detail, qty = n.qty, unit_c = n.unit_c, discount_c = n.discount_c, design = n.design
    from incoming n
   where n.id = o.id and o.quote_id = p_quote and n.position = o.position
     and (o.kind, o.label, o.detail, o.qty, o.unit_c, o.discount_c, o.design)
         is distinct from (n.kind, n.label, n.detail, n.qty, n.unit_c, n.discount_c, n.design);

  insert into public.quote_lines (id, quote_id, position, kind, label, detail, qty, unit_c, discount_c, design)
  select coalesce(n.id, gen_random_uuid()), p_quote, n.position, n.kind, n.label, n.detail, n.qty, n.unit_c, n.discount_c, n.design
    from incoming n
   where not exists (select 1 from public.quote_lines o where o.id = n.id and o.quote_id = p_quote);

  drop table incoming;
  select coalesce(sum(qty * unit_c - discount_c), 0) into t from public.quote_lines where quote_id = p_quote;
  update public.quotes set total_c = t where id = p_quote;
  return t;
end $$;
revoke execute on function public.put_quote_lines(uuid, jsonb) from public, anon, authenticated;
