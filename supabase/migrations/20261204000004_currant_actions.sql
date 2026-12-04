-- currant: every action that changes a jam, as one database function each. The app calls these;
-- it cannot write jams, lineups or offers directly. Each action records one jam_events row, and
-- pushes are made from those rows (20261204000005).
--
-- Errors the app can show are raised with a short code first, e.g. 'busy:<jam id>', 'full',
-- 'not_found'. Everything else is a bug.

-- Small internals ------------------------------------------------------------------------------

create function private.me() returns uuid
language plpgsql stable set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'not_signed_in'; end if;
  return u;
end $$;

create function private.log(p_jam uuid, p_kind text, p_actor uuid, p_subject uuid default null,
                            p_detail jsonb default '{}'::jsonb) returns bigint
language sql security definer set search_path = '' as $$
  insert into public.jam_events (jam_id, kind, actor_id, subject_id, detail)
  values (p_jam, p_kind, p_actor, p_subject, coalesce(p_detail, '{}'::jsonb))
  returning id
$$;

-- The other live jam this person is in that overlaps this time window, if any.
-- One jam at a time: playing, listening, starting or offering all count.
create function private.busy_with(p_user uuid, p_from timestamptz, p_to timestamptz, p_except uuid)
returns uuid
language sql stable security definer set search_path = '' as $$
  select j.id from public.jam_members m join public.jams j on j.id = m.jam_id
  where m.user_id = p_user and m.left_at is null and j.status in ('forming', 'on')
    and j.id is distinct from p_except
    and tstzrange(j.starts_at, j.end_at) && tstzrange(p_from, p_to)
  limit 1
$$;

create function private.lock_jam(p_jam uuid) returns public.jams
language plpgsql security definer set search_path = '' as $$
declare j public.jams;
begin
  select * into j from public.jams where id = p_jam for update;
  if not found then raise exception 'not_found'; end if;
  return j;
end $$;

-- The place is pulled: back to forming, address locks again. If the jam had already started,
-- it gets 30 more minutes before it can fizzle, so people have time to find another place.
create function private.pull_place(p_jam uuid, p_actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jams; pname text;
begin
  j := private.lock_jam(p_jam);
  if j.place_id is null then return; end if;
  select name into pname from public.places where id = j.place_id;
  update public.place_offers set status = 'taken_back', decided_at = now()
    where jam_id = p_jam and place_id = j.place_id and status = 'picked';
  update public.jams set
    status = 'forming', place_id = null, place_set_at = null, on_at = null,
    place_reminder_sent_at = null, heads_up_sent_at = null,
    fizzle_extra = fizzle_extra + greatest(interval '0', (now() + interval '30 minutes') - fizzles_at)
  where id = p_jam;
  perform private.log(p_jam, 'place_pulled', p_actor, null, jsonb_build_object('place', pname));
end $$;

-- Close a jam for everyone (the starter's "close this jam", the starter leaving, or deleting
-- their account). People stay in the lineup history; the jam just ends.
create function private.close(p_jam uuid, p_actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jams;
begin
  j := private.lock_jam(p_jam);
  if j.status not in ('forming', 'on') then return; end if;
  update public.jams set status = 'closed', ended_at = now() where id = p_jam;
  update public.place_offers set status = 'passed', decided_at = now()
    where jam_id = p_jam and status = 'offered';
  perform private.log(p_jam, 'closed', p_actor);
end $$;

create function private.leave(p_jam uuid, p_user uuid, p_how public.left_how) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jams;
begin
  j := private.lock_jam(p_jam);
  if not private.is_active_member(p_jam, p_user) then return; end if;
  if j.starter_id = p_user then
    perform private.close(p_jam, p_user);
    return;
  end if;
  update public.jam_members set left_at = now(), left_how = p_how
    where jam_id = p_jam and user_id = p_user and left_at is null;
  -- If the place host leaves, the place goes with them. Their open offers go too.
  if private.jam_place_owner(p_jam) = p_user then
    perform private.pull_place(p_jam, p_user);
  end if;
  update public.place_offers o set status = 'taken_back', decided_at = now()
    from public.places p
    where o.place_id = p.id and o.jam_id = p_jam and p.owner_id = p_user and o.status = 'offered';
  perform private.log(p_jam, case p_how when 'removed' then 'removed' else 'left' end,
                      case p_how when 'removed' then auth.uid() else p_user end, p_user,
                      jsonb_build_object('how', p_how));
end $$;

-- Limits come from the place once it's set. A public spot with no host: as many listeners as players.
create function private.check_room(p_jam uuid, p_role public.member_role) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  pl public.places;
  players int; listeners int;
begin
  select p.* into pl from public.jams j join public.places p on p.id = j.place_id where j.id = p_jam;
  select count(*) filter (where role in ('starter', 'player')), count(*) filter (where role = 'listener')
    into players, listeners
    from public.jam_members where jam_id = p_jam and left_at is null;
  if pl.id is null then return; end if;
  if p_role = 'player' and pl.max_players is not null and players >= pl.max_players then
    raise exception 'full';
  end if;
  if p_role = 'listener' and listeners >= coalesce(pl.max_listeners,
       case when pl.owner_id is null then players end, 2147483647) then
    raise exception 'full';
  end if;
  if pl.max_total is not null and players + listeners >= pl.max_total then
    raise exception 'full';
  end if;
end $$;

create function private.join(p_jam uuid, p_user uuid, p_role public.member_role, p_instrument smallint,
                             p_token text, p_switch boolean, p_offering boolean default false)
returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jams; other uuid;
begin
  j := private.lock_jam(p_jam);
  if p_role not in ('player', 'listener') then raise exception 'bad_role'; end if;
  if j.status not in ('forming', 'on') then raise exception 'not_open'; end if;
  -- Listeners only ever join jams that are on (a place host offering their place is the exception).
  if p_role = 'listener' and j.status <> 'on' and not p_offering then raise exception 'not_on_yet'; end if;
  if p_role = 'player' and p_instrument is null then raise exception 'pick_instrument'; end if;
  if exists (select from public.jam_members where jam_id = p_jam and user_id = p_user and left_how = 'removed') then
    raise exception 'not_found';
  end if;
  if private.blocked_between(p_user, j.starter_id) then raise exception 'not_found'; end if;
  if not (private.can_see_jam(p_jam, p_user)
          or (p_token is not null and j.invite_open and p_token = j.invite_token)) then
    raise exception 'not_found';
  end if;
  if private.is_active_member(p_jam, p_user) then raise exception 'already_in'; end if;
  perform private.check_room(p_jam, p_role);

  other := private.busy_with(p_user, j.starts_at, j.end_at, p_jam);
  if other is not null then
    if not p_switch then raise exception 'busy:%', other; end if;
    perform private.leave(other, p_user, 'switched');
  end if;

  insert into public.jam_members (jam_id, user_id, role, instrument_id)
  values (p_jam, p_user, p_role, case when p_role = 'player' then p_instrument end);
  perform private.log(p_jam, 'joined', p_user, null,
    jsonb_build_object('role', p_role, 'instrument_id', p_instrument));
end $$;

-- Starting a jam ------------------------------------------------------------------------------

-- p_needs: [{"instrument_id": 4, "spots": 1}, ...]
create function public.create_jam(
  p_what text, p_starts_at timestamptz, p_instrument_id smallint default null,
  p_words text default null, p_ends_at timestamptz default null, p_needs jsonb default '[]'::jsonb,
  p_open_to_everyone boolean default false, p_invite_open boolean default false,
  p_switch boolean default false
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  area smallint; jam uuid; other uuid; ends timestamptz;
begin
  select area_id into area from public.profiles where id = me and name <> '';
  if not found then raise exception 'finish_profile'; end if;
  if area is null then raise exception 'set_area'; end if;
  if p_starts_at < now() - interval '15 minutes' or p_starts_at > now() + interval '30 days' then
    raise exception 'bad_time';
  end if;
  ends := coalesce(p_ends_at, p_starts_at + interval '3 hours');
  other := private.busy_with(me, p_starts_at, ends, null);
  if other is not null then
    if not p_switch then raise exception 'busy:%', other; end if;
    perform private.leave(other, me, 'switched');
  end if;

  insert into public.jams (starter_id, what, words, starts_at, ends_at, area_id, open_to_everyone, invite_open)
  values (me, trim(p_what), nullif(trim(p_words), ''), p_starts_at, p_ends_at, area,
          p_open_to_everyone, p_invite_open)
  returning id into jam;
  insert into public.jam_members (jam_id, user_id, role, instrument_id) values (jam, me, 'starter', p_instrument_id);
  insert into public.jam_needs (jam_id, instrument_id, spots)
    select jam, (n ->> 'instrument_id')::smallint, coalesce((n ->> 'spots')::smallint, 1)
    from jsonb_array_elements(coalesce(p_needs, '[]'::jsonb)) n;
  perform private.log(jam, 'created', me);
  return jam;
end $$;

-- Edit anything, any time. p_changes holds only what changed, e.g.
-- {"starts_at": "...", "ends_at": null, "what": "...", "words": "...", "needs": [...],
--  "open_to_everyone": true, "invite_open": true}
-- Everyone in gets a push naming the change. Anyone whose other jam now overlaps is asked to pick one.
create function public.edit_jam(p_jam uuid, p_changes jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  j public.jams; n public.jams;
  detail jsonb := '{}'::jsonb;
  is_host boolean;
  r record; other uuid;
begin
  j := private.lock_jam(p_jam);
  if j.status not in ('forming', 'on') then raise exception 'not_open'; end if;
  is_host := private.jam_place_owner(p_jam) = me;
  -- The place host can only open the jam to everyone; everything else is the starter's.
  if j.starter_id is distinct from me
     and not (is_host and (select array_agg(k) from jsonb_object_keys(p_changes) k) <@ array['open_to_everyone']) then
    raise exception 'starter_only';
  end if;
  if p_changes ? 'starts_at' and (p_changes ->> 'starts_at')::timestamptz < now() - interval '15 minutes' then
    raise exception 'bad_time';
  end if;

  update public.jams set
    what = case when p_changes ? 'what' then trim(p_changes ->> 'what') else what end,
    words = case when p_changes ? 'words' then nullif(trim(p_changes ->> 'words'), '') else words end,
    starts_at = case when p_changes ? 'starts_at' then (p_changes ->> 'starts_at')::timestamptz else starts_at end,
    ends_at = case when p_changes ? 'ends_at' then (p_changes ->> 'ends_at')::timestamptz else ends_at end,
    open_to_everyone = case when p_changes ? 'open_to_everyone' then (p_changes ->> 'open_to_everyone')::boolean else open_to_everyone end,
    invite_open = case when p_changes ? 'invite_open' then (p_changes ->> 'invite_open')::boolean else invite_open end,
    heads_up_sent_at = case when p_changes ? 'starts_at' then null else heads_up_sent_at end,
    place_reminder_sent_at = case when p_changes ? 'starts_at' then null else place_reminder_sent_at end
  where id = p_jam
  returning * into n;

  if n.what is distinct from j.what then detail := detail || jsonb_build_object('what', jsonb_build_array(j.what, n.what)); end if;
  if n.words is distinct from j.words then detail := detail || jsonb_build_object('words', true); end if;
  if n.starts_at is distinct from j.starts_at then detail := detail || jsonb_build_object('starts_at', jsonb_build_array(j.starts_at, n.starts_at)); end if;
  if n.end_at is distinct from j.end_at then detail := detail || jsonb_build_object('end_at', jsonb_build_array(j.end_at, n.end_at)); end if;
  if n.open_to_everyone is distinct from j.open_to_everyone then detail := detail || jsonb_build_object('open_to_everyone', n.open_to_everyone); end if;
  if n.invite_open is distinct from j.invite_open then detail := detail || jsonb_build_object('invite_open', n.invite_open); end if;

  if p_changes ? 'needs' then
    delete from public.jam_needs where jam_id = p_jam;
    insert into public.jam_needs (jam_id, instrument_id, spots)
      select p_jam, (x ->> 'instrument_id')::smallint, coalesce((x ->> 'spots')::smallint, 1)
      from jsonb_array_elements(p_changes -> 'needs') x;
    detail := detail || jsonb_build_object('needs', true);
  end if;

  if detail = '{}'::jsonb then return; end if;
  perform private.log(p_jam, 'edited', me, null, detail);

  if detail ? 'starts_at' or detail ? 'end_at' then
    for r in select user_id from public.jam_members where jam_id = p_jam and left_at is null loop
      other := private.busy_with(r.user_id, n.starts_at, n.end_at, p_jam);
      if other is not null then
        perform private.log(p_jam, 'clash', me, r.user_id, jsonb_build_object('other_jam', other));
      end if;
    end loop;
  end if;
end $$;

create function public.close_jam(p_jam uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); j public.jams;
begin
  j := private.lock_jam(p_jam);
  if j.starter_id is distinct from me then raise exception 'starter_only'; end if;
  perform private.close(p_jam, me);
end $$;

create function public.give_more_time(p_jam uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); j public.jams;
begin
  j := private.lock_jam(p_jam);
  if j.starter_id is distinct from me then raise exception 'starter_only'; end if;
  if j.status <> 'forming' then raise exception 'not_forming'; end if;
  update public.jams set fizzle_extra = fizzle_extra + interval '30 minutes', heads_up_sent_at = null
    where id = p_jam returning * into j;
  perform private.log(p_jam, 'more_time', me, null, jsonb_build_object('fizzles_at', j.fizzles_at));
  return j.fizzles_at;
end $$;

-- Joining and leaving -------------------------------------------------------------------------

-- "i'm down to play" (role player, with what you're bringing) or "i'll come listen".
-- p_token: the invite link's token, for people who came from a link and aren't friends yet.
-- p_switch: "leave thursday jam and join this one" when you're already in an overlapping jam.
create function public.join_jam(p_jam uuid, p_role public.member_role, p_instrument_id smallint default null,
                                p_token text default null, p_switch boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.join(p_jam, private.me(), p_role, p_instrument_id, p_token, p_switch);
end $$;

create function public.leave_jam(p_jam uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.leave(p_jam, private.me(), 'left');
end $$;

-- The place host removes someone (the starter does it at a public spot or before a place is set).
-- They're out of that jam for good and only see "you're no longer in thursday jam".
create function public.remove_from_jam(p_jam uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); j public.jams; host uuid;
begin
  j := private.lock_jam(p_jam);
  host := private.jam_place_owner(p_jam);
  if not (me = host or (host is null and me = j.starter_id)) then raise exception 'host_only'; end if;
  if p_user = j.starter_id or p_user = me then raise exception 'cannot_remove'; end if;
  perform private.leave(p_jam, p_user, 'removed');
end $$;

-- Places ------------------------------------------------------------------------------------

-- Save one of "my places" with its locked address in one step. p_id null = new place.
create function public.save_my_place(
  p_kind public.place_kind, p_name text, p_address text, p_lat double precision, p_lng double precision,
  p_max_players smallint default null, p_max_listeners smallint default null, p_max_total smallint default null,
  p_house_rules jsonb default '{}'::jsonb, p_id uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); pid uuid;
begin
  if p_kind = 'public_spot' then raise exception 'use_add_public_spot'; end if;
  if p_id is null then
    insert into public.places (owner_id, created_by, kind, name, max_players, max_listeners, max_total, house_rules)
    values (me, me, p_kind, trim(p_name), p_max_players, p_max_listeners, p_max_total, coalesce(p_house_rules, '{}'))
    returning id into pid;
  else
    update public.places set kind = p_kind, name = trim(p_name), max_players = p_max_players,
      max_listeners = p_max_listeners, max_total = p_max_total, house_rules = coalesce(p_house_rules, '{}')
    where id = p_id and owner_id = me returning id into pid;
    if pid is null then raise exception 'not_found'; end if;
  end if;
  insert into public.place_addresses (place_id, address, lat, lng) values (pid, trim(p_address), p_lat, p_lng)
  on conflict (place_id) do update set address = excluded.address, lat = excluded.lat, lng = excluded.lng;
  return pid;
end $$;

-- Anyone can add a public spot (a park, a cafe); anyone can use it later.
create function public.add_public_spot(p_name text, p_address text, p_lat double precision, p_lng double precision)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); pid uuid;
begin
  insert into public.places (owner_id, created_by, kind, name) values (null, me, 'public_spot', trim(p_name))
    returning id into pid;
  insert into public.place_addresses (place_id, address, lat, lng) values (pid, trim(p_address), p_lat, p_lng);
  return pid;
end $$;

-- Offer one of your places to a forming jam. Offering means you're in it (playing or listening)
-- and fine with everyone already in. Limits come from the place's settings.
create function public.offer_place(p_jam uuid, p_place uuid, p_role public.member_role default 'player',
                                   p_instrument_id smallint default null, p_switch boolean default false)
returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); j public.jams; pl public.places;
begin
  j := private.lock_jam(p_jam);
  select * into pl from public.places where id = p_place and owner_id = me;
  if not found then raise exception 'not_your_place'; end if;
  if j.status <> 'forming' or j.place_id is not null then raise exception 'needs_no_place'; end if;
  if not private.is_active_member(p_jam, me) then
    perform private.join(p_jam, me, p_role, p_instrument_id, null, p_switch, true);
  end if;
  insert into public.place_offers (jam_id, place_id, offered_by) values (p_jam, p_place, me)
    on conflict do nothing;
  perform private.log(p_jam, 'place_offered', me, null, jsonb_build_object('place', pl.name, 'place_id', pl.id));
end $$;

-- "take my place back": an open offer is withdrawn; a picked place is pulled from the jam.
create function public.take_back_place(p_jam uuid, p_place uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); j public.jams; pname text;
begin
  j := private.lock_jam(p_jam);
  select name into pname from public.places where id = p_place and owner_id = me;
  if not found then raise exception 'not_your_place'; end if;
  if j.place_id = p_place then
    perform private.pull_place(p_jam, me);
  else
    update public.place_offers set status = 'taken_back', decided_at = now()
      where jam_id = p_jam and place_id = p_place and status = 'offered';
    if found then perform private.log(p_jam, 'offer_taken_back', me, null, jsonb_build_object('place', pname)); end if;
  end if;
end $$;

-- Only the starter sets the place: an offered place, a public spot, or one of their own places.
-- Everyone else who offered is asked: stay to play, come listen, or leave.
create function public.set_place(p_jam uuid, p_place uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); j public.jams; pl public.places; r record;
begin
  j := private.lock_jam(p_jam);
  if j.starter_id is distinct from me then raise exception 'starter_only'; end if;
  if j.status <> 'forming' then raise exception 'not_forming'; end if;
  select * into pl from public.places where id = p_place;
  if not found then raise exception 'not_found'; end if;
  if not (pl.kind = 'public_spot' or pl.owner_id = me
          or exists (select from public.place_offers where jam_id = p_jam and place_id = p_place and status = 'offered')) then
    raise exception 'not_offered';
  end if;

  if j.place_id is not null then
    update public.place_offers set status = 'passed', decided_at = now()
      where jam_id = p_jam and place_id = j.place_id and status = 'picked';
  end if;
  if pl.owner_id is not null then
    update public.place_offers set status = 'picked', decided_at = now()
      where jam_id = p_jam and place_id = p_place and status = 'offered';
    if not found then
      insert into public.place_offers (jam_id, place_id, offered_by, status, decided_at)
      values (p_jam, p_place, me, 'picked', now());
    end if;
  end if;
  for r in
    update public.place_offers set status = 'passed', decided_at = now()
    where jam_id = p_jam and status = 'offered' and place_id <> p_place
    returning offered_by
  loop
    perform private.log(p_jam, 'offer_passed', me, r.offered_by, jsonb_build_object('place', pl.name));
  end loop;

  update public.jams set place_id = p_place, place_set_at = now(), area_id = coalesce(pl.area_id, area_id)
    where id = p_jam;
  perform private.log(p_jam, 'place_set', me, pl.owner_id, jsonb_build_object('place', pl.name, 'place_id', pl.id));
end $$;

-- "we're on": the starter taps it and it just goes. Needs a place. The address unlocks.
create function public.go_on(p_jam uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); j public.jams;
begin
  j := private.lock_jam(p_jam);
  if j.starter_id is distinct from me then raise exception 'starter_only'; end if;
  if j.status <> 'forming' then raise exception 'not_forming'; end if;
  if j.place_id is null then raise exception 'no_place'; end if;
  update public.jams set status = 'on', on_at = now() where id = p_jam;
  perform private.log(p_jam, 'on', me);
end $$;

-- "still going": keeps it on another hour. Starter or place host.
create function public.still_going(p_jam uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); j public.jams;
begin
  j := private.lock_jam(p_jam);
  if me is distinct from j.starter_id and me is distinct from private.jam_place_owner(p_jam) then
    raise exception 'starter_or_host_only';
  end if;
  if j.status <> 'on' then raise exception 'not_on'; end if;
  update public.jams set end_extra = end_extra + interval '1 hour', still_going_asked_at = null
    where id = p_jam returning * into j;
  perform private.log(p_jam, 'still_going', me, null, jsonb_build_object('end_at', j.end_at));
  return j.end_at;
end $$;

-- Reading ------------------------------------------------------------------------------------

-- The address, only once the jam is on and you're in it (or it's your place).
create function public.get_address(p_jam uuid)
returns table (place_name text, address text, lat double precision, lng double precision)
language sql stable security definer set search_path = '' as $$
  select p.name, a.address, a.lat, a.lng
  from public.jams j
  join public.places p on p.id = j.place_id
  join public.place_addresses a on a.place_id = p.id
  where j.id = p_jam
    and ((j.status = 'on' and private.is_active_member(j.id, auth.uid())) or p.owner_id = auth.uid())
$$;

-- The map: live jams you can see between now and the next 7 days. Before a place is set a jam
-- sits at the starter's neighborhood; after, at the place's rough point. Never an address.
create function public.map_jams(p_days int default 7)
returns table (
  jam_id uuid, what text, status public.jam_status, starts_at timestamptz, end_at timestamptz,
  fizzles_at timestamptz, lat double precision, lng double precision, area text,
  players int, listeners int, needs jsonb, friend_in_it boolean, you_are_in boolean, has_place boolean
)
language sql stable security definer set search_path = '' as $$
  select j.id, j.what, j.status, j.starts_at, j.end_at, j.fizzles_at,
         coalesce(p.rough_lat, a.lat), coalesce(p.rough_lng, a.lng), a.name,
         (select count(*)::int from public.jam_members m where m.jam_id = j.id and m.left_at is null and m.role <> 'listener'),
         (select count(*)::int from public.jam_members m where m.jam_id = j.id and m.left_at is null and m.role = 'listener'),
         (select coalesce(jsonb_agg(jsonb_build_object('instrument', i.name, 'spots', n.spots,
                   'filled', (select count(*) from public.jam_members m where m.jam_id = j.id and m.left_at is null
                              and m.instrument_id = n.instrument_id))), '[]')
            from public.jam_needs n join public.instruments i on i.id = n.instrument_id where n.jam_id = j.id),
         exists (select from public.jam_members m where m.jam_id = j.id and m.left_at is null
                 and private.are_friends(m.user_id, auth.uid())),
         private.is_active_member(j.id, auth.uid()),
         j.place_id is not null
  from public.jams j
  join public.areas a on a.id = j.area_id
  left join public.places p on p.id = j.place_id
  where j.status in ('forming', 'on')
    and j.end_at > now()
    and j.starts_at < now() + make_interval(days => greatest(1, least(p_days, 14)))
    and private.can_see_jam(j.id, auth.uid())
  order by j.starts_at
$$;

-- For the empty map: how many live jams this week you can't see ("add a friend to see them").
create function public.hidden_jam_count() returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.jams j
  where j.status in ('forming', 'on') and j.end_at > now() and j.starts_at < now() + interval '7 days'
    and not private.can_see_jam(j.id, auth.uid())
$$;

-- Everything the jam page needs in one call (tracker, lineup, needs, offers, what's next).
create function public.jam_page(p_jam uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.me(); j public.jams; pl public.places; out jsonb; my public.jam_members;
begin
  if not private.can_see_jam(p_jam, me) then
    if exists (select from public.jam_members where jam_id = p_jam and user_id = me and left_how = 'removed') then
      return jsonb_build_object('removed', true, 'what', (select what from public.jams where id = p_jam));
    end if;
    raise exception 'not_found';
  end if;
  select * into j from public.jams where id = p_jam;
  select * into pl from public.places where id = j.place_id;
  select * into my from public.jam_members where jam_id = p_jam and user_id = me and left_at is null;

  out := jsonb_build_object(
    'id', j.id, 'what', j.what, 'words', j.words, 'status', j.status,
    'starts_at', j.starts_at, 'end_at', j.end_at, 'fizzles_at', j.fizzles_at, 'ended_at', j.ended_at,
    'area', (select name from public.areas where id = j.area_id),
    'open_to_everyone', j.open_to_everyone, 'invite_open', j.invite_open,
    'invite_token', case when me = j.starter_id or (j.invite_open and my.id is not null) then j.invite_token end,
    -- Tracker: 1 formed, 2 place, 3 on.
    'step', case when j.status = 'on' then 3 when j.place_id is not null then 2 else 1 end,
    'starter', (select jsonb_build_object('id', p.id, 'name', p.name) from public.profiles p where p.id = j.starter_id),
    'you', case when my.id is null then null else jsonb_build_object(
      'role', my.role, 'instrument_id', my.instrument_id,
      'is_starter', me = j.starter_id, 'is_host', pl.owner_id = me) end,
    'place', case when pl.id is null then null else jsonb_build_object(
      'id', pl.id, 'name', pl.name, 'kind', pl.kind, 'house_rules', pl.house_rules,
      'host', (select jsonb_build_object('id', p.id, 'name', p.name) from public.profiles p where p.id = pl.owner_id),
      'max_players', pl.max_players, 'max_listeners', pl.max_listeners, 'max_total', pl.max_total) end,
    'lineup', (select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', m.user_id, 'name', p.name, 'role', m.role, 'instrument', i.name, 'joined_at', m.joined_at,
        'friend', private.are_friends(m.user_id, me)) order by m.joined_at), '[]')
      from public.jam_members m join public.profiles p on p.id = m.user_id
      left join public.instruments i on i.id = m.instrument_id
      where m.jam_id = j.id and m.left_at is null),
    'needs', (select coalesce(jsonb_agg(jsonb_build_object('instrument_id', n.instrument_id, 'instrument', i.name,
        'spots', n.spots, 'filled', (select count(*) from public.jam_members m where m.jam_id = j.id
          and m.left_at is null and m.instrument_id = n.instrument_id))), '[]')
      from public.jam_needs n join public.instruments i on i.id = n.instrument_id where n.jam_id = j.id),
    'offers', case when j.status = 'forming' then (select coalesce(jsonb_agg(jsonb_build_object(
        'place_id', o.place_id, 'place', p.name, 'kind', p.kind, 'area', a.name, 'house_rules', p.house_rules,
        'offered_by', o.offered_by)), '[]')
      from public.place_offers o join public.places p on p.id = o.place_id left join public.areas a on a.id = p.area_id
      where o.jam_id = j.id and o.status = 'offered') end
  );
  return out;
end $$;

-- The invite web page and link preview: works without signing in, only if the starter opened the
-- link. Never the address, never anyone's phone number.
create function public.invite_preview(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'jam_id', j.id, 'what', j.what, 'words', j.words, 'status', j.status, 'starts_at', j.starts_at,
    'area', a.name, 'starter', s.name,
    'going', (select coalesce(jsonb_agg(jsonb_build_object('name', p.name, 'role', m.role, 'instrument', i.name)
                order by m.joined_at), '[]')
              from public.jam_members m join public.profiles p on p.id = m.user_id
              left join public.instruments i on i.id = m.instrument_id
              where m.jam_id = j.id and m.left_at is null))
  from public.jams j
  join public.areas a on a.id = j.area_id
  left join public.profiles s on s.id = j.starter_id
  where j.invite_token = p_token and j.invite_open and j.status in ('forming', 'on')
$$;

-- People -------------------------------------------------------------------------------------

-- Your area from the phone's location, rounded to the neighborhood. The location itself is not kept.
create function public.set_my_area(p_lat double precision, p_lng double precision) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); a smallint;
begin
  a := private.nearest_area(p_lat, p_lng);
  update public.profiles set area_id = a where id = me;
  return (select name from public.areas where id = a);
end $$;

-- "21+" only, never the birth year.
create function public.is_21_plus(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select birth_year is not null and birth_year <= extract(year from now())::int - 21
  from public.profile_private where user_id = p_user
$$;

create function public.request_friend(p_user uuid) returns public.friend_status
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); f public.friendships;
begin
  if p_user = me then raise exception 'not_yourself'; end if;
  if private.blocked_between(me, p_user) then raise exception 'not_found'; end if;
  select * into f from public.friendships where user_lo = least(me, p_user) and user_hi = greatest(me, p_user);
  if found and f.status = 'accepted' then return 'accepted'; end if;
  if found and f.requested_by = p_user and f.created_at > now() - interval '30 days' then
    update public.friendships set status = 'accepted', accepted_at = now()
      where user_lo = f.user_lo and user_hi = f.user_hi;
    return 'accepted';
  end if;
  insert into public.friendships (user_lo, user_hi, requested_by)
  values (least(me, p_user), greatest(me, p_user), me)
  on conflict (user_lo, user_hi) do update set requested_by = me, created_at = now(), status = 'requested';
  return 'requested';
end $$;

create function public.accept_friend(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  update public.friendships set status = 'accepted', accepted_at = now()
  where user_lo = least(me, p_user) and user_hi = greatest(me, p_user)
    and status = 'requested' and requested_by = p_user and created_at > now() - interval '30 days';
  if not found then raise exception 'not_found'; end if;
end $$;

-- Unfriend, decline a request, or cancel one you sent.
create function public.remove_friend(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  delete from public.friendships where user_lo = least(me, p_user) and user_hi = greatest(me, p_user);
end $$;

-- Blocking also ends any friendship.
create function private.on_block() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.friendships
  where user_lo = least(new.blocker_id, new.blocked_id) and user_hi = greatest(new.blocker_id, new.blocked_id);
  return new;
end $$;
create trigger blocks_end_friendship after insert on public.blocks
  for each row execute function private.on_block();

-- Played together: both were in a jam that went on. Not yet friends = a suggestion.
create function public.friend_suggestions() returns table (user_id uuid, name text, jams int)
language sql stable security definer set search_path = '' as $$
  select o.user_id, p.name, count(distinct j.id)::int
  from public.jam_members me_m
  join public.jams j on j.id = me_m.jam_id and j.on_at is not null
  join public.jam_members o on o.jam_id = j.id and o.user_id <> me_m.user_id and o.left_how is distinct from 'removed'
  join public.profiles p on p.id = o.user_id
  where me_m.user_id = auth.uid() and me_m.left_how is distinct from 'removed'
    and not private.are_friends(o.user_id, auth.uid())
    and not private.blocked_between(o.user_id, auth.uid())
  group by o.user_id, p.name
  order by 3 desc, 2
  limit 20
$$;

-- Report someone. If it's about a jam you're in, a copy of its chat is saved with the report.
create function public.report_person(p_user uuid, p_reason text, p_jam uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); rid uuid; chat jsonb;
begin
  if p_jam is not null and exists (select from public.jam_members where jam_id = p_jam and user_id = me) then
    select jsonb_agg(jsonb_build_object('sender_id', sender_id, 'body', body, 'at', created_at) order by created_at)
      into chat from public.messages where jam_id = p_jam;
  end if;
  insert into public.reports (reporter_id, reported_user_id, jam_id, reason, chat_copy)
  values (me, p_user, p_jam, p_reason, chat) returning id into rid;
  return rid;
end $$;

create function public.save_push_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  insert into public.push_tokens (token, user_id, platform) values (p_token, me, p_platform)
  on conflict (token) do update set user_id = me, platform = excluded.platform, updated_at = now();
end $$;

-- Deleting an account: their jams close (everyone is told), they leave any jam they're in.
-- Their chat messages stay, with no name.
create function private.before_profile_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select id from public.jams where starter_id = old.id and status in ('forming', 'on') loop
    perform private.close(r.id, null);
  end loop;
  for r in select m.jam_id from public.jam_members m join public.jams j on j.id = m.jam_id
           where m.user_id = old.id and m.left_at is null and j.status in ('forming', 'on') loop
    perform private.leave(r.jam_id, old.id, 'left');
  end loop;
  return old;
end $$;
create trigger profiles_before_delete before delete on public.profiles
  for each row execute function private.before_profile_delete();

-- Who may call what ---------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.are_friends(uuid, uuid), private.blocked_between(uuid, uuid),
  private.is_active_member(uuid, uuid), private.jam_place_owner(uuid),
  private.can_see_jam(uuid, uuid), private.can_see_place(uuid, uuid) to authenticated;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.invite_preview(text) to anon;
