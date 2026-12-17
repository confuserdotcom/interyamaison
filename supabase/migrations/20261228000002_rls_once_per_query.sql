-- The access rules ask who the caller is once per query, not once per row (CON-249).
--
-- A rule written `using (public.can('sales.read'))` is evaluated for every row the query reads, and
-- a view such as production_board reads three more tables per order through their own rules. On
-- 1,663 workshop rows that cost 1.1 to 1.6 s a read, so /admin/production took about 8 s. Written
-- `using ((select public.can('sales.read')))`, Postgres works it out once per query (an InitPlan).
--
-- The calls wrapped read only the caller (their role, their sign-in step, their id), which does not
-- change within a query: every rule gives exactly the same rows as before, only faster. They are
-- is_team(), is_manager(), auth_role(), auth.uid() and can('…') with a constant. A call that
-- depends on the row, such as can(view_page_cap(page)), stays as it is.
--
-- Each rule is read back from pg_policies and written again with the calls wrapped. A call already
-- wrapped shows as `SELECT …` there and is skipped, so running this twice changes nothing.
-- Remote databases need the owner's yes.

create function pg_temp.once(e text) returns text language sql immutable as $$
  select regexp_replace(
         regexp_replace(
         regexp_replace(e,
           '(?<!SELECT )(?<![.a-z_])(is_team|is_manager|auth_role)\(\)', '(select public.\1())', 'g'),
           '(?<!SELECT )(?<![.a-z_])can\(''([a-z._]+)''::text\)', '(select public.can(''\1''::text))', 'g'),
           '(?<!SELECT )auth\.uid\(\)', '(select auth.uid())', 'g')
$$;

do $$
declare
  r record;
  q text;
  c text;
  n integer := 0;
begin
  for r in select tablename, policyname, qual, with_check from pg_policies where schemaname = 'public' loop
    q := pg_temp.once(r.qual);
    c := pg_temp.once(r.with_check);
    if q is distinct from r.qual or c is distinct from r.with_check then
      execute format('alter policy %I on public.%I', r.policyname, r.tablename)
        || case when q is distinct from r.qual then format(' using (%s)', q) else '' end
        || case when c is distinct from r.with_check then format(' with check (%s)', c) else '' end;
      n := n + 1;
    end if;
  end loop;
  raise notice 'rules asking once per query: % changed', n;
end $$;
