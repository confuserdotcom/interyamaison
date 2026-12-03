-- Saved designs (CON-18, ADR 0001): a client saves what they made in the studio and comes back
-- to it, or shares it, with a private link. No accounts: the long secret in the link is the key,
-- as for the client's order link (client_links).
--
-- Nobody lists designs. A visitor reaches one only through open_design / save_design /
-- update_design, which take the token. The team reads them all (to answer a request or a quote
-- made from one).
--
-- The document is checked twice. The server checks it fully first (lib/design/document.ts
-- parseDocument: the same limits as a studio link). The database only guards the shape and the
-- size, so a call that skips the server still cannot store junk or fill the disk.

-- the shape of a design document, version 1: an object with v = 1 and 1 to 50 items, at most 64 KB
create function public.design_ok(p_doc jsonb) returns boolean
language sql immutable set search_path = '' as $$
  -- coalesce: a missing key makes the test null, and a null check passes a constraint and
  -- slips past "if not"; it must be a plain false
  select coalesce(
       jsonb_typeof(p_doc) = 'object'
       and p_doc -> 'v' = '1'::jsonb
       and jsonb_typeof(p_doc -> 'items') = 'array'
       and jsonb_array_length(p_doc -> 'items') between 1 and 50
       and octet_length(p_doc::text) <= 65536,
     false)
$$;

create table public.designs (
  id uuid primary key default gen_random_uuid(),
  -- 256 bits from two random uuids (public.new_token)
  token text not null unique check (token ~ '^[0-9a-f]{64}$'),
  document jsonb not null check (public.design_ok(document)),
  -- a phone number or e-mail the client chose to leave with the design; optional
  contact text check (contact is null or char_length(contact) between 3 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- The visitor's side ----------------------------------------------------------------------
-- Rate limits: per visitor (the server passes a keyed hash of the address, never the address)
-- and for the whole site, so a script calling these with made-up hashes is still held back.
create function public.design_rate(p_ip_hash text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if nullif(p_ip_hash, '') is not null and not public.take_rate_limit('design:' || p_ip_hash, 30, interval '1 hour') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  if not public.take_rate_limit('design:all', 2000, interval '1 hour') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
end $$;

-- Saves a new design; returns its token, the secret for the link.
create function public.save_design(p_doc jsonb, p_contact text default null, p_ip_hash text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare tok text := public.new_token();
begin
  perform public.design_rate(p_ip_hash);
  if not public.design_ok(p_doc) then raise exception 'invalid_design' using errcode = '22023'; end if;
  insert into public.designs (token, document, contact) values (tok, p_doc, nullif(btrim(coalesce(p_contact, '')), ''));
  return tok;
end $$;

-- The design behind a token: {document, updated_at}, or null for a wrong token.
create function public.open_design(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('document', d.document, 'updated_at', d.updated_at)
    from public.designs d
   where p_token ~ '^[0-9a-f]{64}$' and d.token = p_token
$$;

-- Saves over the design behind a token (the link stays the same). False for a wrong token.
create function public.update_design(p_token text, p_doc jsonb, p_ip_hash text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform public.design_rate(p_ip_hash);
  if not public.design_ok(p_doc) then raise exception 'invalid_design' using errcode = '22023'; end if;
  update public.designs set document = p_doc, updated_at = now()
   where p_token ~ '^[0-9a-f]{64}$' and token = p_token;
  return found;
end $$;

-- Rights ------------------------------------------------------------------------------------
alter table public.designs enable row level security;
-- no insert, update or delete policy: visitors write only through the functions above
create policy "team reads designs" on public.designs for select to authenticated
  using (public.is_team() or public.can('sales.read'));
revoke all on public.designs from anon, authenticated;
grant select on public.designs to authenticated;

revoke execute on function public.design_rate(text) from public, anon, authenticated;
revoke execute on function public.save_design(jsonb, text, text) from public;
revoke execute on function public.open_design(text) from public;
revoke execute on function public.update_design(text, jsonb, text) from public;
grant execute on function public.save_design(jsonb, text, text) to anon, authenticated;
grant execute on function public.open_design(text) to anon, authenticated;
grant execute on function public.update_design(text, jsonb, text) to anon, authenticated;
