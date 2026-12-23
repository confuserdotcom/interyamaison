-- The admin assistant's memory and its bill (CON-333, ADR 0030).
--
-- A conversation belongs to one person and nobody else reads it, not even the owner. Its messages are
-- only ever added: Claude ties its thinking to the exact messages before it and refuses an edited
-- history. The server writes everything (service role), so nobody can put words in the assistant's
-- mouth from their browser; a person may only rename or close a conversation of their own.
--
-- `public.can('team')` is true for every active person of the team, once their second step is done
-- where their role asks for one: a stolen password alone does not open a conversation.

create table public.assistant_conversations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  -- one model and one prompt for the whole conversation: the cache and the thinking do not carry over
  model text not null check (char_length(model) between 1 and 80),
  prompt_version text not null check (char_length(prompt_version) between 1 and 40),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index assistant_conversations_owner on public.assistant_conversations (owner_id, created_at desc);
comment on table public.assistant_conversations is 'Admin assistant: one conversation per task, private to its owner (ADR 0030).';

create table public.assistant_messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.assistant_conversations (id) on delete cascade,
  -- place in the conversation, from 1, with no hole: two tabs cannot both write message 4
  seq integer not null check (seq >= 1),
  role text not null check (role in ('user', 'assistant', 'system')),
  -- the content blocks exactly as sent to or received from the model
  content jsonb not null check (jsonb_typeof(content) = 'array' and jsonb_array_length(content) > 0),
  created_at timestamptz not null default now(),
  unique (conversation_id, seq)
);
comment on table public.assistant_messages is 'Admin assistant: messages, only ever added. No one may change or delete one, the server included.';

create table public.assistant_attachments (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.assistant_conversations (id) on delete cascade,
  -- in the private `uploads` bucket, which has no storage policy: only the server reads and signs
  path text not null unique check (path ~ '^assistant/[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|jpg|png)$'),
  width integer not null check (width between 1 and 10000),
  height integer not null check (height between 1 and 10000),
  -- what the model read in the photo, so the photo is not paid for again
  reading text check (char_length(reading) <= 4000),
  created_at timestamptz not null default now(),
  constraint assistant_attachments_own_folder check (split_part(path, '/', 2) = conversation_id::text)
);
create index assistant_attachments_conversation on public.assistant_attachments (conversation_id);

-- One row per call to the model, written BEFORE the call with the most it can cost, then settled with
-- what it did cost. A call that dies halfway keeps its estimate, so the caps never undercount.
create table public.assistant_usage (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  -- the bill outlives the person and the conversation
  person_id uuid references auth.users (id) on delete set null,
  conversation_id uuid references public.assistant_conversations (id) on delete set null,
  model text not null check (char_length(model) between 1 and 80),
  state text not null default 'open' check (state in ('open', 'settled')),
  input_tokens integer not null default 0 check (input_tokens >= 0),
  cache_read_tokens integer not null default 0 check (cache_read_tokens >= 0),
  cache_write_tokens integer not null default 0 check (cache_write_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  -- millionths of a US dollar, the currency of the bill: a small call costs far less than a cent
  cost_microusd bigint not null check (cost_microusd >= 0),
  tools text[] not null default '{}',
  latency_ms integer check (latency_ms >= 0),
  stop_reason text check (char_length(stop_reason) <= 60)
);
create index assistant_usage_at on public.assistant_usage (at);
create index assistant_usage_conversation on public.assistant_usage (conversation_id);
create index assistant_usage_person on public.assistant_usage (person_id, at);
comment on column public.assistant_usage.cost_microusd is 'Millionths of a US dollar. While state is open: the most the call can cost.';

-- Who reads and writes ----------------------------------------------------------------------
alter table public.assistant_conversations enable row level security;
alter table public.assistant_messages enable row level security;
alter table public.assistant_attachments enable row level security;
alter table public.assistant_usage enable row level security;

create policy "own conversations" on public.assistant_conversations for select to authenticated
  using (owner_id = (select auth.uid()) and (select public.can('team')));
-- a closed conversation stays closed
create policy "rename or close own conversation" on public.assistant_conversations for update to authenticated
  using (owner_id = (select auth.uid()) and closed_at is null and (select public.can('team')))
  with check (owner_id = (select auth.uid()));
-- these two follow the conversation's own policy
create policy "own messages" on public.assistant_messages for select to authenticated
  using (exists (select 1 from public.assistant_conversations c where c.id = conversation_id));
create policy "own attachments" on public.assistant_attachments for select to authenticated
  using (exists (select 1 from public.assistant_conversations c where c.id = conversation_id));
-- figures only, no words from a conversation: the owner and the manager see everyone's
create policy "own usage, or all for the owner and the manager" on public.assistant_usage for select to authenticated
  using ((select public.is_manager()) or (person_id = (select auth.uid()) and (select public.can('team'))));

revoke all on public.assistant_conversations, public.assistant_messages, public.assistant_attachments, public.assistant_usage
  from anon, authenticated, service_role;
grant select on public.assistant_conversations, public.assistant_messages, public.assistant_attachments, public.assistant_usage
  to authenticated, service_role;
grant update (title, closed_at) on public.assistant_conversations to authenticated;
-- the service role skips the policies but not these grants: even the server cannot rewrite a message
grant insert on public.assistant_conversations, public.assistant_attachments to service_role;
grant update (reading) on public.assistant_attachments to service_role;

-- Adding messages -----------------------------------------------------------------------------
-- All of them or none, after message `p_after` (0 for a new conversation). Returns the last place.
create function public.assistant_append(p_person uuid, p_conversation uuid, p_after integer, p_messages jsonb) returns integer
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
    from jsonb_array_elements(p_messages) with ordinality as m (v, n);
  get diagnostics v_n = row_count;
  return v_last + v_n;
end $$;

-- The caps ------------------------------------------------------------------------------------
-- Called before every call to the model. Holds the most the call can cost if both the person and the
-- company stay within the day's caps, and answers with the row to settle; else says which cap is
-- reached. One at a time (the lock), so two tabs cannot both spend the last of the budget. The day is
-- the atelier's day.
create function public.assistant_hold(
  p_person uuid, p_conversation uuid, p_model text, p_max_cost bigint, p_person_cap bigint, p_company_cap bigint
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  tz constant text := 'Africa/Casablanca';
  v_from timestamptz; v_person bigint; v_company bigint; v_id uuid;
begin
  if p_max_cost is null or p_max_cost < 0 or p_person_cap is null or p_company_cap is null then
    raise exception 'bad_amount' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.assistant_conversations where id = p_conversation and owner_id = p_person and closed_at is null) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtext('assistant_hold'));
  v_from := date_trunc('day', clock_timestamp() at time zone tz) at time zone tz;
  select coalesce(sum(cost_microusd), 0), coalesce(sum(cost_microusd) filter (where person_id = p_person), 0)
    into v_company, v_person from public.assistant_usage where at >= v_from;
  if v_person + p_max_cost > p_person_cap then return jsonb_build_object('refused', 'person'); end if;
  if v_company + p_max_cost > p_company_cap then return jsonb_build_object('refused', 'company'); end if;
  insert into public.assistant_usage (at, person_id, conversation_id, model, cost_microusd)
  values (clock_timestamp(), p_person, p_conversation, p_model, p_max_cost) returning id into v_id;
  return jsonb_build_object('id', v_id);
end $$;

-- What the call really used. Once only: a settled row never changes again. False when there was
-- nothing left to settle.
create function public.assistant_settle(
  p_id uuid, p_cost bigint, p_input integer, p_cache_read integer, p_cache_write integer, p_output integer,
  p_tools text[], p_latency_ms integer, p_stop_reason text
) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.assistant_usage
     set state = 'settled', cost_microusd = p_cost, input_tokens = p_input, cache_read_tokens = p_cache_read,
         cache_write_tokens = p_cache_write, output_tokens = p_output, tools = coalesce(p_tools, '{}'),
         latency_ms = p_latency_ms, stop_reason = left(p_stop_reason, 60)
   where id = p_id and state = 'open';
  return found;
end $$;

revoke execute on function public.assistant_append(uuid, uuid, integer, jsonb) from public, anon, authenticated;
revoke execute on function public.assistant_hold(uuid, uuid, text, bigint, bigint, bigint) from public, anon, authenticated;
revoke execute on function public.assistant_settle(uuid, bigint, integer, integer, integer, integer, text[], integer, text) from public, anon, authenticated;
grant execute on function public.assistant_append(uuid, uuid, integer, jsonb) to service_role;
grant execute on function public.assistant_hold(uuid, uuid, text, bigint, bigint, bigint) to service_role;
grant execute on function public.assistant_settle(uuid, bigint, integer, integer, integer, integer, text[], integer, text) to service_role;
