create or replace function public.drive_exchange(
  p_op text, p_room text, p_key text, p_seat integer, p_payload jsonb, p_now bigint
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  r public.private_drive%rowtype;
  v_host boolean := p_seat = 0;
  v_setup jsonb;
begin
  if p_seat not in (0, 1) or p_room !~ '^[0-9a-f]{64}$' or p_key !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('_status', 400, 'error', 'request');
  end if;
  if p_op = 'create' then
    if not v_host or coalesce(p_payload->>'host', '') !~ '^[A-Za-z0-9_-]{43}$' then
      return jsonb_build_object('_status', 403, 'error', 'closed');
    end if;
    if coalesce(p_payload->'setup'->>'sector', '') !~ '^[0-5]$'
       or coalesce(p_payload->'setup'->>'sky', '') !~ '^[0-2]$'
       or coalesce(p_payload->'setup'->>'weather', '') !~ '^[0-3]$'
       or coalesce(p_payload->'setup'->>'car', '') !~ '^[0-2]$' then
      return jsonb_build_object('_status', 400, 'error', 'request');
    end if;
    v_setup := jsonb_build_object(
      'sector', (p_payload->'setup'->>'sector')::integer,
      'sky', (p_payload->'setup'->>'sky')::integer,
      'weather', (p_payload->'setup'->>'weather')::integer,
      'car', (p_payload->'setup'->>'car')::integer
    );
    if p_payload->>'motion' = '2' then v_setup := v_setup || jsonb_build_object('motion', 2); end if;
    select * into r from public.private_drive where slot = 1 for update;
    if not found then
      insert into public.private_drive(slot, room, host_key, guest_key, pin, setup, opened, start_at,
        host_seen, guest_seen, host_frame, guest_frame, offer, answer)
      values (1, p_room, p_key, null, null, v_setup, p_now, 0, p_now, 0, null, null, null, null)
      on conflict (slot) do nothing;
      select * into r from public.private_drive where slot = 1 for update;
    end if;
    if r.room = p_room and r.host_key = p_key then
      update public.private_drive set host_seen = p_now where slot = 1 returning * into r;
    elsif coalesce(p_payload->>'replace', 'false')::boolean
       or r.host_seen < p_now - 120000 or r.opened < p_now - 7200000
       or (r.start_at = 0 and r.opened < p_now - 900000) then
      update public.private_drive set room = p_room, host_key = p_key, guest_key = null, pin = null,
        setup = v_setup, opened = p_now, start_at = 0, host_seen = p_now, guest_seen = 0,
        host_frame = null, guest_frame = null, offer = null, answer = null
      where slot = 1 returning * into r;
    else
      return jsonb_build_object('_status', 409, 'error', 'busy');
    end if;
  elsif p_op = 'join' then
    if v_host or coalesce(p_payload->>'pin', '') !~ '^\d{4}$' then
      return jsonb_build_object('_status', 400, 'error', 'request');
    end if;
    update public.private_drive set guest_seen = p_now, guest_key = p_key, pin = p_payload->>'pin',
      setup = case when p_payload->>'motion' = '2' then setup else setup - 'motion' end
    where slot = 1 and room = p_room and opened > p_now - 900000 and host_seen > p_now - 120000
      and start_at = 0 and (guest_key is null or guest_key = p_key or guest_seen < p_now - 45000)
    returning * into r;
    if not found then return jsonb_build_object('_status', 403, 'error', 'closed'); end if;
  elsif p_op = 'close' then
    delete from public.private_drive where slot = 1 and room = p_room
      and ((p_seat = 0 and host_key = p_key) or (p_seat = 1 and guest_key = p_key));
    if not found then return jsonb_build_object('_status', 403, 'error', 'closed'); end if;
    return jsonb_build_object('closed', true);
  elsif p_op = 'admit' then
    if not v_host or coalesce(p_payload->>'pin', '') !~ '^\d{4}$' then
      return jsonb_build_object('_status', 400, 'error', 'request');
    end if;
    update public.private_drive set start_at = case when start_at = 0 then p_now + 4700 else start_at end,
      host_seen = p_now
    where slot = 1 and room = p_room and host_key = p_key and pin = p_payload->>'pin'
      and guest_key is not null and guest_seen > p_now - 45000 and opened > p_now - 7200000
      and (start_at > 0 or opened > p_now - 900000)
    returning * into r;
    if not found then return jsonb_build_object('_status', 409, 'error', 'away'); end if;
  elsif p_op = 'sync' or p_op = 'resume' then
    if v_host then
      update public.private_drive set host_seen = p_now,
        host_frame = case when p_payload ? 'frame' then p_payload->>'frame' else host_frame end,
        offer = case when p_payload ? 'signal' then p_payload->>'signal' else offer end
      where slot = 1 and room = p_room and host_key = p_key and opened > p_now - 7200000
        and host_seen > p_now - 120000
        and ((start_at = 0 and opened > p_now - 900000) or (start_at > 0 and guest_seen > p_now - 120000))
      returning * into r;
    else
      update public.private_drive set guest_seen = p_now,
        guest_frame = case when p_payload ? 'frame' then p_payload->>'frame' else guest_frame end,
        answer = case when p_payload ? 'signal' then p_payload->>'signal' else answer end
      where slot = 1 and room = p_room and guest_key = p_key and opened > p_now - 7200000
        and host_seen > p_now - 120000
        and ((start_at = 0 and opened > p_now - 900000) or (start_at > 0 and guest_seen > p_now - 120000))
      returning * into r;
    end if;
    if not found then return jsonb_build_object('_status', 403, 'error', 'closed'); end if;
  else
    return jsonb_build_object('_status', 400, 'error', 'request');
  end if;
  return jsonb_build_object(
    'now', p_now, 'start', r.start_at, 'setup', r.setup,
    'expires', r.opened + case when r.start_at > 0 then 7200000 else 900000 end,
    'pin', case when r.guest_key is not null and (not v_host or r.start_at > 0 or r.guest_seen > p_now - 45000) then r.pin else null end,
    'seen', case when v_host then r.guest_seen else r.host_seen end,
    'frame', case when v_host then r.guest_frame else r.host_frame end,
    'mine', case when p_op = 'resume' then case when v_host then r.host_frame else r.guest_frame end else null end,
    'signal', case when v_host then r.answer else r.offer end
  );
end;
$$;
revoke all on function public.drive_exchange(text, text, text, integer, jsonb, bigint) from public, anon, authenticated;
grant execute on function public.drive_exchange(text, text, text, integer, jsonb, bigint) to service_role;
