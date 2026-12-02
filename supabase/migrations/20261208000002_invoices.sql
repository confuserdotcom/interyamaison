-- Phase 7: invoices and credit notes.
--
-- An invoice is made from an order, either for the whole order or one per payment (deposit, balance),
-- never both for the same order. Numbers run per year with no gap and are never reused: F-2027-0001
-- for invoices, AV-2027-0001 for credit notes. They come from a counter row taken inside the issuing
-- transaction, so a failed issue gives its number back. An issued invoice never changes. Only a credit
-- note that names it cancels it. Each invoice keeps a copy of the seller's and buyer's details as
-- they were that day, so later edits in Settings or on the client change nothing already issued.
-- Prices in the admin include VAT; the invoice splits each line into an amount before tax and its VAT.

-- Legal details (Settings, Facturation) -------------------------------------------------------
create table public.invoice_settings (
  id smallint primary key default 1 check (id = 1),
  legal_name text check (char_length(legal_name) between 1 and 160),
  legal_form text check (char_length(legal_form) <= 160),
  address text check (char_length(address) between 1 and 300),
  -- identifiant commun de l'entreprise: 15 digits
  ice text check (ice ~ '^[0-9]{15}$'),
  if_number text check (if_number ~ '^[0-9]{1,12}$'),
  rc text check (char_length(rc) between 1 and 80),
  patente text check (patente ~ '^[0-9]{1,12}$'),
  -- VAT in basis points: 2000 = 20 %; the rates Moroccan law knows
  vat_bp integer not null default 2000 check (vat_bp in (0, 700, 1000, 1400, 2000)),
  -- printed at the foot: bank details, payment terms
  footer text check (char_length(footer) <= 400),
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.invoice_settings (id) values (1);
create trigger invoice_settings_version before update on public.invoice_settings for each row execute function public.bump_version();
create trigger invoice_settings_activity after update on public.invoice_settings for each row execute function public.log_activity();

-- the button to issue stays off until every legal mention is there
create function public.invoicing_ready() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select legal_name is not null and address is not null and ice is not null
                          and if_number is not null and rc is not null and patente is not null
                     from public.invoice_settings where id = 1), false)
$$;

-- Invoices ------------------------------------------------------------------------------------------
create type public.invoice_kind as enum ('invoice', 'credit');

create table public.invoice_counters (
  kind public.invoice_kind not null,
  year integer not null,
  last integer not null,
  primary key (kind, year)
);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  kind public.invoice_kind not null,
  order_id uuid not null references public.orders (id) on delete restrict,
  -- an invoice for one payment; null: the whole order
  payment_id uuid references public.payments (id) on delete restrict,
  -- a credit note: the invoice it cancels (one credit note per invoice)
  credits uuid unique references public.invoices (id) on delete restrict,
  reason text check (char_length(reason) <= 500),
  issued_on date not null,
  lang text not null check (lang in ('fr', 'en')),
  seller jsonb not null,
  buyer jsonb not null,
  ht_c bigint not null,
  vat_c bigint not null,
  ttc_c bigint not null check (ttc_c >= 0),
  -- what the client had paid on the order when it was issued
  paid_c bigint not null default 0,
  -- the stored PDF, written once by our server
  pdf_path text,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  check (ttc_c = ht_c + vat_c),
  check ((kind = 'credit') = (credits is not null)),
  check ((kind = 'credit') = (reason is not null))
);
create index invoices_order on public.invoices (order_id);
create index invoices_issued on public.invoices (issued_on, number);

create table public.invoice_lines (
  invoice_id uuid not null references public.invoices (id) on delete restrict,
  position integer not null,
  label text not null,
  detail text,
  qty integer not null,
  unit_ht_c bigint not null,
  -- a discount, before tax
  discount_ht_c bigint not null default 0,
  vat_bp integer not null,
  ht_c bigint not null,
  vat_c bigint not null,
  ttc_c bigint not null,
  primary key (invoice_id, position),
  check (ttc_c = ht_c + vat_c)
);

-- what is issued stays as it was: no edit, no delete; only the PDF's path is written, once
create function public.invoices_frozen() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception 'invoice_frozen' using errcode = 'P0001'; end if;
  -- to_jsonb: invoice_lines has no pdf_path, and plpgsql would not skip old.pdf_path there
  if tg_table_name = 'invoices' and to_jsonb(old) ->> 'pdf_path' is null and to_jsonb(new) ->> 'pdf_path' is not null
     and (to_jsonb(new) - 'pdf_path') = (to_jsonb(old) - 'pdf_path') then
    return new;
  end if;
  raise exception 'invoice_frozen' using errcode = 'P0001';
end $$;
create trigger invoices_frozen before update or delete on public.invoices for each row execute function public.invoices_frozen();
create trigger invoice_lines_frozen before update or delete on public.invoice_lines for each row execute function public.invoices_frozen();
create trigger invoices_activity after insert on public.invoices for each row execute function public.log_activity();

-- the next number of the year, inside the caller's transaction: no gap, never reused
create function public.next_invoice_number(p_kind public.invoice_kind, p_on date) returns text
language plpgsql security definer set search_path = '' as $$
declare y integer := extract(year from p_on); n integer;
begin
  insert into public.invoice_counters (kind, year, last) values (p_kind, y, 1)
  on conflict (kind, year) do update set last = public.invoice_counters.last + 1
  returning last into n;
  return (case p_kind when 'invoice' then 'F-' else 'AV-' end) || y || '-' || lpad(n::text, 4, '0');
end $$;

-- the seller as printed today
create function public.invoice_seller() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'name', s.legal_name, 'form', s.legal_form, 'address', s.address, 'ice', s.ice, 'if', s.if_number,
    'rc', s.rc, 'patente', s.patente, 'footer', s.footer,
    'trade', b.name, 'email', b.email, 'phones', to_jsonb(b.phones), 'city', b.city)
  from public.invoice_settings s cross join public.business_facts b where s.id = 1 and b.id = 1
$$;

-- a price including VAT, split into the amount before tax
create function public.ht_of(p_ttc bigint, p_bp integer) returns bigint
language sql immutable set search_path = '' as $$
  select round(p_ttc::numeric * 10000 / (10000 + p_bp))::bigint
$$;

-- Issue an invoice for the whole order (p_payment null) or for one payment. p_buyer: {name, address, ice}.
create function public.issue_invoice(p_order uuid, p_payment uuid, p_buyer jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders; c public.clients; p public.payments; s public.invoice_settings;
  today date := public.today_local(); num text; inv uuid; lang text; m record;
  bname text := btrim(coalesce(p_buyer ->> 'name', ''));
  baddr text := btrim(coalesce(p_buyer ->> 'address', ''));
  bice text := nullif(btrim(coalesce(p_buyer ->> 'ice', '')), '');
  label text; ttc bigint; r record; pos integer := 0;
  t_ht bigint := 0; t_vat bigint := 0; l_ht bigint; l_unit bigint; lines jsonb := '[]';
begin
  perform public.check_team();
  if not public.invoicing_ready() then raise exception 'legal_missing' using errcode = 'P0001'; end if;
  select * into s from public.invoice_settings where id = 1;
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into c from public.clients where id = o.client_id;
  if bname = '' then bname := c.name; end if;
  if char_length(bname) > 160 then raise exception 'bad_buyer' using errcode = 'P0001'; end if;
  if char_length(baddr) > 300 then raise exception 'bad_buyer' using errcode = 'P0001'; end if;
  if bice is not null and bice !~ '^[0-9]{15}$' then raise exception 'bad_ice' using errcode = 'P0001'; end if;
  if c.kind = 'pro' and bice is null then raise exception 'ice_needed' using errcode = 'P0001'; end if;
  lang := case when c.lang = 'en' then 'en' else 'fr' end;

  -- a live invoice: issued and not cancelled by a credit note
  if exists (select 1 from public.invoices i where i.order_id = o.id and i.kind = 'invoice' and i.payment_id is null
              and not exists (select 1 from public.invoices a where a.credits = i.id)) then
    raise exception 'already_invoiced' using errcode = 'P0001';
  end if;

  if p_payment is null then
    if o.status = 'cancelled' then raise exception 'order_cancelled' using errcode = 'P0001'; end if;
    if exists (select 1 from public.invoices i where i.order_id = o.id and i.kind = 'invoice'
                and not exists (select 1 from public.invoices a where a.credits = i.id)) then
      raise exception 'has_payment_invoices' using errcode = 'P0001';
    end if;
  else
    select * into p from public.payments where id = p_payment and order_id = o.id;
    if p.id is null or p.voided_at is not null or p.kind = 'refund' then raise exception 'not_found' using errcode = 'P0001'; end if;
    if p.state <> 'received' then raise exception 'not_received' using errcode = 'P0001'; end if;
    if exists (select 1 from public.invoices i where i.payment_id = p.id
                and not exists (select 1 from public.invoices a where a.credits = i.id)) then
      raise exception 'already_invoiced' using errcode = 'P0001';
    end if;
  end if;

  -- the lines first, in memory; the invoice row is then written once, with its totals
  if p_payment is null then
    for r in select * from public.order_items where order_id = o.id order by position loop
      pos := pos + 1;
      ttc := r.qty * r.unit_c - r.discount_c;
      l_unit := public.ht_of(r.unit_c, s.vat_bp);
      -- no discount: quantity times unit price is the line; a discount: the line follows its own total
      l_ht := case when r.discount_c = 0 then r.qty * l_unit else public.ht_of(ttc, s.vat_bp) end;
      lines := lines || jsonb_build_object('position', pos, 'label', r.label, 'detail', r.detail, 'qty', r.qty,
        'unit_ht_c', l_unit, 'discount_ht_c', r.qty * l_unit - l_ht, 'ht_c', l_ht, 'vat_c', ttc - l_ht, 'ttc_c', ttc);
      t_ht := t_ht + l_ht; t_vat := t_vat + ttc - l_ht;
    end loop;
    if pos = 0 then raise exception 'no_lines' using errcode = 'P0001'; end if;
  else
    label := case lang
      when 'en' then case p.kind when 'deposit' then 'Deposit on order ' when 'balance' then 'Balance of order ' else 'Payment on order ' end
      else case p.kind when 'deposit' then 'Acompte sur la commande ' when 'balance' then 'Solde de la commande ' else 'Paiement sur la commande ' end
    end || o.number;
    ttc := p.amount_c;
    l_ht := public.ht_of(ttc, s.vat_bp);
    lines := jsonb_build_array(jsonb_build_object('position', 1, 'label', label,
      'detail', left((select string_agg(i.qty || ' × ' || i.label, ', ' order by i.position)
                        from public.order_items i where i.order_id = o.id and i.kind = 'item'), 1000),
      'qty', 1, 'unit_ht_c', l_ht, 'discount_ht_c', 0, 'ht_c', l_ht, 'vat_c', ttc - l_ht, 'ttc_c', ttc));
    t_ht := l_ht; t_vat := ttc - l_ht;
  end if;

  select * into m from public.order_money(o.id);
  num := public.next_invoice_number('invoice', today);
  insert into public.invoices (number, kind, order_id, payment_id, issued_on, lang, seller, buyer, ht_c, vat_c, ttc_c, paid_c)
  values (num, 'invoice', o.id, p_payment, today, lang, public.invoice_seller(),
          jsonb_strip_nulls(jsonb_build_object('name', bname, 'address', nullif(baddr, ''), 'ice', bice, 'city', c.city)),
          t_ht, t_vat, t_ht + t_vat, m.paid_c)
  returning id into inv;
  insert into public.invoice_lines (invoice_id, position, label, detail, qty, unit_ht_c, discount_ht_c, vat_bp, ht_c, vat_c, ttc_c)
  select inv, (l ->> 'position')::int, l ->> 'label', l ->> 'detail', (l ->> 'qty')::int, (l ->> 'unit_ht_c')::bigint,
         (l ->> 'discount_ht_c')::bigint, s.vat_bp, (l ->> 'ht_c')::bigint, (l ->> 'vat_c')::bigint, (l ->> 'ttc_c')::bigint
  from jsonb_array_elements(lines) l;

  insert into public.order_events (order_id, kind, meta)
  values (o.id, 'invoice', jsonb_build_object('invoice', inv, 'number', num, 'payment', p_payment, 'ttc_c', t_ht + t_vat));
  return num;
end $$;

-- Cancel an issued invoice with a credit note for its full amount (manager)
create function public.cancel_invoice(p_invoice uuid, p_reason text) returns text
language plpgsql security definer set search_path = '' as $$
declare i public.invoices; num text; cn uuid; why text := btrim(coalesce(p_reason, ''));
begin
  if not public.is_manager() then raise exception 'manager_only' using errcode = 'P0001'; end if;
  if why = '' or char_length(why) > 500 then raise exception 'reason_needed' using errcode = 'P0001'; end if;
  if not public.invoicing_ready() then raise exception 'legal_missing' using errcode = 'P0001'; end if;
  select * into i from public.invoices where id = p_invoice;
  if i.id is null or i.kind <> 'invoice' then raise exception 'not_found' using errcode = 'P0001'; end if;
  -- the order's lock keeps two cancels of the same invoice in line
  perform 1 from public.orders where id = i.order_id for update;
  if exists (select 1 from public.invoices where credits = i.id) then raise exception 'already_cancelled' using errcode = 'P0001'; end if;
  num := public.next_invoice_number('credit', public.today_local());
  insert into public.invoices (number, kind, order_id, payment_id, credits, reason, issued_on, lang, seller, buyer, ht_c, vat_c, ttc_c, paid_c)
  values (num, 'credit', i.order_id, i.payment_id, i.id, why, public.today_local(), i.lang, public.invoice_seller(), i.buyer,
          i.ht_c, i.vat_c, i.ttc_c, i.paid_c)
  returning id into cn;
  insert into public.invoice_lines (invoice_id, position, label, detail, qty, unit_ht_c, discount_ht_c, vat_bp, ht_c, vat_c, ttc_c)
  select cn, position, label, detail, qty, unit_ht_c, discount_ht_c, vat_bp, ht_c, vat_c, ttc_c from public.invoice_lines where invoice_id = i.id;
  insert into public.order_events (order_id, kind, body, meta)
  values (i.order_id, 'credit_note', why, jsonb_build_object('invoice', i.id, 'number', i.number, 'credit', cn, 'credit_number', num));
  return num;
end $$;

-- Storage: the issued PDFs, private; only our server reads and writes them.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('invoices', 'invoices', false, 5242880, array['application/pdf'])
    on conflict (id) do nothing;
  end if;
end $$;

-- Rights ------------------------------------------------------------------------------------------
alter table public.invoice_settings enable row level security;
alter table public.invoice_counters enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_lines enable row level security;
create policy "team reads invoice settings" on public.invoice_settings for select to authenticated using (public.is_team());
create policy "manager edits invoice settings" on public.invoice_settings
  for update to authenticated using (public.is_manager()) with check (public.is_manager());
create policy "team reads invoices" on public.invoices for select to authenticated using (public.is_team());
create policy "team reads invoice lines" on public.invoice_lines for select to authenticated using (public.is_team());

revoke all on public.invoice_settings, public.invoice_counters, public.invoices, public.invoice_lines from anon, authenticated;
grant select on public.invoice_settings, public.invoices, public.invoice_lines to authenticated;
grant update (legal_name, legal_form, address, ice, if_number, rc, patente, vat_bp, footer) on public.invoice_settings to authenticated;

revoke execute on function public.invoicing_ready() from public;
grant execute on function public.invoicing_ready() to authenticated;
revoke execute on function public.next_invoice_number(public.invoice_kind, date) from public, anon, authenticated;
revoke execute on function public.invoice_seller() from public, anon, authenticated;
revoke execute on function public.issue_invoice(uuid, uuid, jsonb) from public, anon;
grant execute on function public.issue_invoice(uuid, uuid, jsonb) to authenticated;
revoke execute on function public.cancel_invoice(uuid, text) from public, anon;
grant execute on function public.cancel_invoice(uuid, text) to authenticated;
