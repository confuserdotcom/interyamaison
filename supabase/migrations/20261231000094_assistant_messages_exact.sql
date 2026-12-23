-- The assistant's messages come back exactly as they were stored (CON-334, ADR 0030).
-- `jsonb` sorts the keys of an object. The model's API is sent the whole conversation again each time, and
-- a tool call whose keys moved is a changed conversation: the prompt cache is lost, and the API may
-- refuse it. `json` keeps the text as it was written. Nothing searches inside a message, which is all
-- `jsonb` is better at.
do $$
declare v_check text;
begin
  -- the check on `content` calls jsonb functions, so it goes before the type changes
  for v_check in
    select conname from pg_constraint
     where conrelid = 'public.assistant_messages'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%jsonb_%content%'
  loop
    execute format('alter table public.assistant_messages drop constraint %I', v_check);
  end loop;
end $$;
alter table public.assistant_messages alter column content type json using content::json;
alter table public.assistant_messages add constraint assistant_messages_content_check
  check (json_typeof(content) = 'array' and json_array_length(content) > 0);

drop function public.assistant_append(uuid, uuid, integer, jsonb);
-- the same as before, reading `json`
create function public.assistant_append(p_person uuid, p_conversation uuid, p_after integer, p_messages json) returns integer
language plpgsql security definer set search_path = '' as $$
declare c public.assistant_conversations; v_last integer; v_n integer;
begin
  select * into c from public.assistant_conversations where id = p_conversation and owner_id = p_person for update;
  if c.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if c.closed_at is not null then raise exception 'closed' using errcode = 'P0001'; end if;
  select coalesce(max(seq), 0) into v_last from public.assistant_messages where conversation_id = c.id;
  if p_after is distinct from v_last then raise exception 'out_of_order' using errcode = 'P0001'; end if;
  insert into public.assistant_messages (conversation_id, seq, role, content)
  select c.id, v_last + m.n::integer, m.v ->> 'role', m.v -> 'content'
    from json_array_elements(p_messages) with ordinality as m (v, n);
  get diagnostics v_n = row_count;
  return v_last + v_n;
end $$;
revoke execute on function public.assistant_append(uuid, uuid, integer, json) from public, anon, authenticated;
grant execute on function public.assistant_append(uuid, uuid, integer, json) to service_role;
