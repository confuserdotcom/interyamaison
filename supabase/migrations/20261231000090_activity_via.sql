-- How a change was made, next to who made it (CON-332, ADR 0030): by hand on a screen, by the
-- admin assistant for the person, from the Claude app (MCP), or by the system itself.
--
-- `via` is a label for the owner, NOT a security control: anyone signed in can send the header
-- from their own browser. No policy, function or page may allow or refuse something because of it.

alter table public.activity
  add column via text not null default 'screen'
  constraint activity_via_known check (via in ('screen', 'assistant', 'mcp', 'system'));

-- "what did the assistant do": few rows among many, newest first
create index activity_via on public.activity (via, id desc) where via <> 'screen';

create or replace function public.log_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  -- PostgREST puts the request's headers here. The setting is missing in a plain SQL session, and an
  -- empty string once a pooled connection has served a request: neither may refuse the write.
  v_via text := nullif(current_setting('request.headers', true), '')::json ->> 'x-interya-via';
begin
  insert into public.activity (actor, table_name, row_id, action, before, after, via)
  values (
    auth.uid(), tg_table_name,
    case when tg_op = 'DELETE' then old.id::text else new.id::text end,
    lower(tg_op),
    case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end,
    case when v_via in ('assistant', 'mcp', 'system') then v_via else 'screen' end
  );
  return null;
end $$;
