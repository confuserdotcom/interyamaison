-- A1 follow-up: the tables and functions added while the five roles were being built (reminders,
-- invoices, files sent with requests, gallery, journal, AI, after-sales) ask for capabilities too (D5).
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

-- Client reminders: whoever reads sales sees the list; whoever writes sales marks one sent -------
select pg_temp.swap('public.reminders_todo()',
  'if public.auth_role() is null then raise exception ''forbidden'' using errcode = ''42501''; end if;',
  'perform public.check_can(''sales.read'');');
select pg_temp.swap('public.reminder_sent_by_hand(text, text)',
  'if public.auth_role() is null then raise exception ''forbidden'' using errcode = ''42501''; end if;',
  'perform public.check_can(''sales.write'');');

-- Invoices: whoever takes a payment issues its invoice; owner and manager cancel; the accountant reads
select pg_temp.need('public.issue_invoice(uuid, uuid, jsonb)', 'payments.write');
select pg_temp.swap('public.cancel_invoice(uuid, text)', 'if not public.is_manager() then', 'if not public.can(''invoices.write'') then');
alter policy "team reads invoices" on public.invoices using (public.is_team() or public.can('invoices.read'));
alter policy "team reads invoice lines" on public.invoice_lines using (public.is_team() or public.can('invoices.read'));
alter policy "team reads invoice settings" on public.invoice_settings using (public.is_team() or public.can('invoices.read'));
-- the seller's legal identity on every invoice belongs to the owner, like the company facts
drop policy "manager edits invoice settings" on public.invoice_settings;
create policy "owner edits invoice settings" on public.invoice_settings for update to authenticated
  using (public.can('company.manage')) with check (public.can('company.manage'));

-- Files sent with a request ---------------------------------------------------------------------
alter policy "team reads request files" on public.request_files using (public.is_team() or public.can('sales.read'));

-- Our work: the client's answer and the photos on the site -------------------------------------
select pg_temp.need('public.set_gallery_ok(uuid, boolean)', 'sales.write');
select pg_temp.need('public.publish_gallery_photo(uuid, text, integer, integer, text, text)', 'sales.write');
select pg_temp.need('public.unpublish_gallery_photo(uuid)', 'sales.write');
alter policy "team reads gallery" on public.gallery_photos using (public.is_team() or public.can('sales.read'));

-- Journal: the catalogue roles write the site's articles ---------------------------------------
alter policy "team writes articles" on public.journal_articles with check (public.can('catalogue.write'));
alter policy "team edits articles" on public.journal_articles using (public.can('catalogue.write')) with check (public.can('catalogue.write'));
alter policy "manager deletes articles" on public.journal_articles using (public.can('catalogue.write'));

-- AI: prompts are settings (automations); jobs stay with the team that queues them --------------
alter policy "manager edits prompts" on public.ai_prompts using (public.can('automations')) with check (public.can('automations'));

-- After-sales: sales roles open and work cases; the accountant reads them -----------------------
alter policy "team reads cases" on public.aftersales_cases using (public.is_team() or public.can('sales.read'));
alter policy "team opens cases" on public.aftersales_cases with check (public.can('sales.write'));
alter policy "team updates cases" on public.aftersales_cases using (public.can('sales.write')) with check (public.can('sales.write'));
select pg_temp.swap('public.add_case_photo(uuid, text)', 'if not public.is_team() then raise exception ''forbidden''; end if;',
  'perform public.check_can(''sales.write'');');
