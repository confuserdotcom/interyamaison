-- A1: the accountant reads material costs, order margins and purchase prices (read-only, D5)
create or replace function pg_temp.swap(p_fn regprocedure, p_old text, p_new text, p_n integer default 1) returns void
language plpgsql as $$
declare src text := pg_get_functiondef(p_fn); hits integer;
begin
  hits := (length(src) - length(replace(src, p_old, ''))) / length(p_old);
  if hits <> p_n then raise exception '% has % copies of the guard, expected %', p_fn, hits, p_n; end if;
  execute replace(src, p_old, p_new);
end $$;

select pg_temp.swap('public.order_cost(uuid)', 'if not public.is_manager() then', 'if not public.can(''purchasing.read'') then');
select pg_temp.swap('public.material_costs()', 'if not public.is_manager() then', 'if not public.can(''purchasing.read'') then');
select pg_temp.swap('public.purchase_costs(uuid)', 'if not public.is_manager() then', 'if not public.can(''purchasing.read'') then');
