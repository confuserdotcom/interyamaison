-- A conversation starts only when its first call fits the day's caps (CON-434, ADR 0030).
-- Before this the conversation was made first and the caps were asked after, so a person over their cap
-- left one empty conversation for each try, without limit.
-- No new table: the row-level security of assistant_conversations is unchanged.

-- The rule of the caps, in one place for starting and for holding: 'person', 'company', or null when the
-- cost fits. Call it with the 'assistant_hold' lock taken, so nobody spends between the answer and its use.
create function public.assistant_cap_reached(p_person uuid, p_max_cost bigint, p_person_cap bigint, p_company_cap bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare
  -- the day is the atelier's day
  tz constant text := 'Africa/Casablanca';
  v_from timestamptz; v_person bigint; v_company bigint;
begin
  if p_max_cost is null or p_max_cost < 0 or p_person_cap is null or p_company_cap is null then
    raise exception 'bad_amount' using errcode = 'P0001';
  end if;
  v_from := date_trunc('day', clock_timestamp() at time zone tz) at time zone tz;
  select coalesce(sum(cost_microusd), 0), coalesce(sum(cost_microusd) filter (where person_id = p_person), 0)
    into v_company, v_person from public.assistant_usage where at >= v_from;
  if v_person + p_max_cost > p_person_cap then return 'person'; end if;
  if v_company + p_max_cost > p_company_cap then return 'company'; end if;
  return null;
end $$;

-- the same as before, with the rule above
create or replace function public.assistant_hold(
  p_person uuid, p_conversation uuid, p_model text, p_max_cost bigint, p_person_cap bigint, p_company_cap bigint
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_over text; v_id uuid;
begin
  if not exists (select 1 from public.assistant_conversations where id = p_conversation and owner_id = p_person and closed_at is null) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtext('assistant_hold'));
  v_over := public.assistant_cap_reached(p_person, p_max_cost, p_person_cap, p_company_cap);
  if v_over is not null then return jsonb_build_object('refused', v_over); end if;
  insert into public.assistant_usage (at, person_id, conversation_id, model, cost_microusd)
  values (clock_timestamp(), p_person, p_conversation, p_model, p_max_cost) returning id into v_id;
  return jsonb_build_object('id', v_id);
end $$;

-- A new conversation, or which cap refuses it. Nothing is held yet: the call that follows holds its own cost.
create function public.assistant_start(
  p_person uuid, p_title text, p_model text, p_prompt_version text, p_max_cost bigint, p_person_cap bigint, p_company_cap bigint
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_over text; v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('assistant_hold'));
  v_over := public.assistant_cap_reached(p_person, p_max_cost, p_person_cap, p_company_cap);
  if v_over is not null then return jsonb_build_object('refused', v_over); end if;
  insert into public.assistant_conversations (owner_id, title, model, prompt_version)
  values (p_person, p_title, p_model, p_prompt_version) returning id into v_id;
  return jsonb_build_object('id', v_id);
end $$;

revoke execute on function public.assistant_cap_reached(uuid, bigint, bigint, bigint) from public, anon, authenticated, service_role;
revoke execute on function public.assistant_start(uuid, text, text, text, bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.assistant_start(uuid, text, text, text, bigint, bigint, bigint) to service_role;
