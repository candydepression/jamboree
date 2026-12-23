-- v2, piece 1: start a jam (Sido OK'd the data changes 2026-12-22 8:07 PM PT, with these picks:
-- "open" spreads one step, tags later, free days table now, nearby = about 5 miles).
--
--   * jams + series: "who can see it" (reach: friends / friends of friends / public) and "does it
--     spread" (open / closed) replace open_to_everyone. The "join from a link" switch is gone: a
--     link just opens the jam.
--   * jam_needs + series_needs: no counts. A row means "looking for bass", a nudge, never a limit.
--   * profiles.usual_reach: what the start sheet starts from.
--   * free_days: the days someone said they're free (or "not tonight").
--   * jam_asks: one ask per person per jam, so nobody is asked twice; "not this time" is kept.
--   * create_jam takes the new fields and a place, and sends the first asks.

create type public.reach as enum ('friends', 'fof', 'public');

-- 1. Columns --------------------------------------------------------------------------------

alter table public.jams
  add column reach public.reach not null default 'friends',
  add column spreads boolean not null default true;
-- Carry today's behavior over: opened = public; the rest reached friends of friends.
update public.jams set reach = case when open_to_everyone then 'public' else 'fof' end::public.reach;

alter table public.series
  add column reach public.reach not null default 'friends',
  add column spreads boolean not null default true;
update public.series set reach = case when open_to_everyone then 'public' else 'fof' end::public.reach;

alter table public.profiles add column usual_reach public.reach not null default 'friends';

-- The old trigger watches open_to_everyone; it goes before the column does.
drop trigger jams_homes_stay_private on public.jams;
alter table public.jams drop column open_to_everyone, drop column invite_open;
alter table public.series drop column open_to_everyone, drop column invite_open;
alter table public.jam_needs drop column spots;
alter table public.series_needs drop column spots;

-- 2. New tables -----------------------------------------------------------------------------

-- A day someone is free to be asked (Seattle date). One row per person per day; "not_tonight"
-- replaces it and stops that day's asks. Free never changes who can see a jam.
create table public.free_days (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('tonight', 'planned', 'not_tonight')),
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.free_days enable row level security;
create policy "your own free days" on public.free_days for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.free_days from anon;

-- Every ask that went out. Written only by the database.
create table public.jam_asks (
  jam_id uuid not null references public.jams (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null default 'ask' check (kind in ('ask', 'play_tonight', 'missing_sound', 'place')),
  sent_at timestamptz not null default now(),
  answer text check (answer in ('in', 'not_this_time')),
  answered_at timestamptz,
  primary key (jam_id, user_id)
);
create index jam_asks_user on public.jam_asks (user_id);
alter table public.jam_asks enable row level security;
revoke insert, update, delete on public.jam_asks from anon, authenticated;
create policy "your own asks" on public.jam_asks for select to authenticated using (user_id = auth.uid());

-- 3. The one rule: who can see a jam ---------------------------------------------------------
--   * anyone who is or was in it (unless removed)
--   * while forming or on, and no block with the starter, the host or anyone in it:
--       public: everyone
--       friends: the starter's friends
--       fof: the starter's friends and their friends
--       open (spreads): also the friends of anyone in it
--       always: people invited, and hosts who offered their place

create or replace function private.can_see_jam(p_jam uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user is not null and exists (
    select from public.jams j
    where j.id = p_jam
      and not exists (
        select from public.jam_members r
        where r.jam_id = j.id and r.user_id = p_user and r.left_how = 'removed')
      and (
        exists (select from public.jam_members m where m.jam_id = j.id and m.user_id = p_user)
        or (
          j.status in ('forming', 'on')
          and not private.blocked_between(p_user, j.starter_id)
          and not coalesce(private.blocked_between(p_user, private.jam_place_owner(j.id)), false)
          and not private.blocked_in_jam(j.id, p_user)
          and (
            j.reach = 'public'
            or private.are_friends(j.starter_id, p_user)
            or (j.reach = 'fof' and exists (
                  select from public.friendships f
                  where f.status = 'accepted' and (f.user_lo = p_user or f.user_hi = p_user)
                    and private.are_friends(j.starter_id,
                          case when f.user_lo = p_user then f.user_hi else f.user_lo end)))
            or (j.spreads and exists (
                  select from public.jam_members m
                  where m.jam_id = j.id and m.left_at is null and private.are_friends(m.user_id, p_user)))
            or exists (select from public.jam_invites i where i.jam_id = j.id and i.user_id = p_user)
            or exists (
              select from public.place_offers o join public.places p on p.id = o.place_id
              where o.jam_id = j.id and o.status in ('offered', 'picked') and p.owner_id = p_user)
          )
        )
      )
  )
$$;

-- A home is never wider than friends of friends. Widening a home jam to public is refused;
-- setting a home on a public jam narrows it.
create or replace function private.homes_stay_private() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.reach = 'public' and new.place_id is not null
     and exists (select from public.places where id = new.place_id and kind = 'home') then
    if tg_op = 'UPDATE' and old.reach <> 'public' and old.place_id is not distinct from new.place_id then
      raise exception 'home_not_public';
    end if;
    new.reach := 'fof';
  end if;
  return new;
end $$;
create trigger jams_homes_stay_private before insert or update of reach, place_id on public.jams
  for each row execute function private.homes_stay_private();

-- 4. Asks -----------------------------------------------------------------------------------

-- Miles between two points (haversine).
create function private.miles(lat1 double precision, lng1 double precision,
                              lat2 double precision, lng2 double precision) returns double precision
language sql immutable set search_path = '' as $$
  select 3958.8 * 2 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2)
    + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)))
$$;

-- One ask to everyone who can see the jam and fits: free that day (or up tonight), not "not
-- tonight", their neighborhood within about 5 miles, not in it already, never asked before.
-- Blocks are inside can_see_jam. The push names the area, never an address. Returns how many.
create function private.send_asks(p_jam uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  j public.jams; on_day date; who text; body text; r record; n int := 0;
  tz constant text := 'America/Los_Angeles';
  near constant double precision := coalesce((private.setting('ask_miles'))::double precision, 5);
  ja public.areas;
begin
  select * into j from public.jams where id = p_jam;
  if j.status not in ('forming', 'on') then return 0; end if;
  on_day := (j.starts_at at time zone tz)::date;
  select * into ja from public.areas where id = j.area_id;
  select coalesce(nullif(p.name, ''), 'someone') into who from public.profiles p where p.id = j.starter_id;
  body := who || '''s jamming '
    || case when on_day = (now() at time zone tz)::date then 'tonight'
            else trim(to_char(j.starts_at at time zone tz, 'FMday')) end
    || ' ' || private.hm(j.starts_at) || ' near ' || ja.name || '.'
    || coalesce(' ' || nullif(left(j.words, 60), ''), '') || ' you in?';

  for r in
    select f.user_id from public.free_days f
    join public.profiles p on p.id = f.user_id
    join public.areas a on a.id = p.area_id
    where f.day = on_day and f.kind in ('tonight', 'planned')
      and f.user_id is distinct from j.starter_id
      and not private.is_active_member(p_jam, f.user_id)
      and not exists (select from public.jam_asks x where x.jam_id = p_jam and x.user_id = f.user_id)
      and private.miles(a.lat, a.lng, ja.lat, ja.lng) <= near
      and private.can_see_jam(p_jam, f.user_id)
  loop
    insert into public.jam_asks (jam_id, user_id, kind) values (p_jam, r.user_id, 'ask');
    perform private.notify(r.user_id, 'ask', p_jam, null, body);
    n := n + 1;
  end loop;
  return n;
end $$;

-- "not this time" on an ask.
create function public.pass_ask(p_jam uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.jam_asks set answer = 'not_this_time', answered_at = now()
    where jam_id = p_jam and user_id = private.me() and answer is null;
  if not found then raise exception 'not_found'; end if;
end $$;

-- 5. Post it --------------------------------------------------------------------------------

drop function public.create_jam(text, timestamptz, smallint, text, timestamptz, jsonb, boolean, boolean, boolean, smallint);
-- p_reach empty = your usual. p_place: your own place or a public spot ("at my place" / "a public
-- spot"); empty = "need a place". p_needs: [{"instrument_id": 4}, ...].
create function public.create_jam(
  p_what text, p_starts_at timestamptz, p_instrument_id smallint default null,
  p_words text default null, p_ends_at timestamptz default null, p_needs jsonb default '[]'::jsonb,
  p_reach public.reach default null, p_spreads boolean default true,
  p_switch boolean default false, p_area_id smallint default null, p_place uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  area smallint; usual public.reach; jam uuid; other uuid; ends timestamptz; pl public.places;
begin
  select coalesce(p_area_id, area_id), usual_reach into area, usual
    from public.profiles where id = me and name <> '';
  if not found then raise exception 'finish_profile'; end if;
  if p_place is not null then
    select * into pl from public.places where id = p_place;
    if not found or not (pl.kind = 'public_spot' or pl.owner_id = me) then raise exception 'not_your_place'; end if;
    area := coalesce(pl.area_id, area);
  end if;
  if area is null then raise exception 'set_area'; end if;
  if not exists (select from public.areas where id = area) then raise exception 'set_area'; end if;
  if p_starts_at < now() - interval '15 minutes' or p_starts_at > now() + interval '30 days' then
    raise exception 'bad_time';
  end if;
  ends := coalesce(p_ends_at, p_starts_at + interval '3 hours');
  other := private.busy_with(me, p_starts_at, ends, null);
  if other is not null then
    if not p_switch then raise exception 'busy:%', other; end if;
    perform private.leave(other, me, 'switched');
  end if;

  insert into public.jams (starter_id, what, words, starts_at, ends_at, area_id, reach, spreads)
  values (me, trim(p_what), nullif(trim(p_words), ''), p_starts_at, p_ends_at, area,
          coalesce(p_reach, usual), coalesce(p_spreads, true))
  returning id into jam;
  insert into public.jam_members (jam_id, user_id, role, instrument_id) values (jam, me, 'starter', p_instrument_id);
  insert into public.jam_needs (jam_id, instrument_id)
    select distinct jam, (n ->> 'instrument_id')::smallint
    from jsonb_array_elements(coalesce(p_needs, '[]'::jsonb)) n;
  perform private.log(jam, 'created', me);
  if p_place is not null then perform public.set_place(jam, p_place); end if;
  perform private.send_asks(jam);
  return jam;
end $$;
revoke all on function public.create_jam(text, timestamptz, smallint, text, timestamptz, jsonb, public.reach, boolean, boolean, smallint, uuid) from public, anon;
grant execute on function public.create_jam(text, timestamptz, smallint, text, timestamptz, jsonb, public.reach, boolean, boolean, smallint, uuid) to authenticated;

-- 6. Joining from a link: the link opens the jam, no switch ----------------------------------

create or replace function private."join"(p_jam uuid, p_user uuid, p_role public.member_role, p_instrument smallint,
  p_token text, p_switch boolean, p_offering boolean default false) returns void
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
  if not (private.can_see_jam(p_jam, p_user) or (p_token is not null and p_token = j.invite_token)) then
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
  update public.jam_asks set answer = 'in', answered_at = now()
    where jam_id = p_jam and user_id = p_user and answer is null;
  perform private.log(p_jam, 'joined', p_user, null,
    jsonb_build_object('role', p_role, 'instrument_id', p_instrument));
end $$;

-- 7. Edits ----------------------------------------------------------------------------------

create or replace function private.edit_jam_core(p_jam uuid, p_actor uuid, p_changes jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare j public.jams; n public.jams; detail jsonb := '{}'::jsonb; r record; other uuid;
begin
  j := private.lock_jam(p_jam);
  if j.status not in ('forming', 'on') then raise exception 'not_open'; end if;
  if p_changes ? 'starts_at' and (p_changes ->> 'starts_at')::timestamptz < now() - interval '15 minutes' then
    raise exception 'bad_time';
  end if;

  update public.jams set
    what = case when p_changes ? 'what' then trim(p_changes ->> 'what') else what end,
    words = case when p_changes ? 'words' then nullif(trim(p_changes ->> 'words'), '') else words end,
    starts_at = case when p_changes ? 'starts_at' then (p_changes ->> 'starts_at')::timestamptz else starts_at end,
    ends_at = case when p_changes ? 'ends_at' then (p_changes ->> 'ends_at')::timestamptz else ends_at end,
    reach = case when p_changes ? 'reach' then (p_changes ->> 'reach')::public.reach else reach end,
    spreads = case when p_changes ? 'spreads' then (p_changes ->> 'spreads')::boolean else spreads end,
    max_listeners = case when p_changes ? 'max_listeners' then (p_changes ->> 'max_listeners')::smallint else max_listeners end,
    heads_up_sent_at = case when p_changes ? 'starts_at' then null else heads_up_sent_at end,
    place_reminder_sent_at = case when p_changes ? 'starts_at' then null else place_reminder_sent_at end
  where id = p_jam
  returning * into n;

  if n.what is distinct from j.what then detail := detail || jsonb_build_object('what', jsonb_build_array(j.what, n.what)); end if;
  if n.words is distinct from j.words then detail := detail || jsonb_build_object('words', true); end if;
  if n.starts_at is distinct from j.starts_at then detail := detail || jsonb_build_object('starts_at', jsonb_build_array(j.starts_at, n.starts_at)); end if;
  if n.end_at is distinct from j.end_at then detail := detail || jsonb_build_object('end_at', jsonb_build_array(j.end_at, n.end_at)); end if;
  if n.reach is distinct from j.reach then detail := detail || jsonb_build_object('reach', n.reach); end if;
  if n.spreads is distinct from j.spreads then detail := detail || jsonb_build_object('spreads', n.spreads); end if;
  if n.max_listeners is distinct from j.max_listeners then detail := detail || jsonb_build_object('max_listeners', n.max_listeners); end if;

  if p_changes ? 'needs' then
    delete from public.jam_needs where jam_id = p_jam;
    insert into public.jam_needs (jam_id, instrument_id)
      select distinct p_jam, (x ->> 'instrument_id')::smallint
      from jsonb_array_elements(p_changes -> 'needs') x;
    detail := detail || jsonb_build_object('needs', true);
  end if;

  if detail = '{}'::jsonb then return detail; end if;
  perform private.log(p_jam, 'edited', p_actor, null, detail);

  if detail ? 'starts_at' or detail ? 'end_at' then
    for r in select user_id from public.jam_members where jam_id = p_jam and left_at is null loop
      other := private.busy_with(r.user_id, n.starts_at, n.end_at, p_jam);
      if other is not null then
        perform private.log(p_jam, 'clash', p_actor, r.user_id, jsonb_build_object('other_jam', other));
      end if;
    end loop;
  end if;
  return detail;
end $$;

create or replace function public.edit_jam(p_jam uuid, p_changes jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); j public.jams; is_host boolean; detail jsonb;
begin
  j := private.lock_jam(p_jam);
  if j.status not in ('forming', 'on') then raise exception 'not_open'; end if;
  is_host := private.jam_place_owner(p_jam) = me;
  -- The place host can only change who sees it; everything else is the starter's.
  if j.starter_id is distinct from me
     and not (is_host and (select array_agg(k) from jsonb_object_keys(p_changes) k) <@ array['reach', 'spreads']) then
    raise exception 'starter_only';
  end if;
  detail := private.edit_jam_core(p_jam, me, p_changes);
  if j.series_id is not null and detail <> '{}'::jsonb then
    update public.jams set series_overrides = array(
        select distinct k from unnest(series_overrides || array(select jsonb_object_keys(p_changes))) k order by k)
      where id = p_jam;
  end if;
end $$;

-- 8. Series ---------------------------------------------------------------------------------

create or replace function private.fill_series(p_series uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  s public.series; today date; d date; st timestamptz; jam uuid; other uuid;
  made int := 0;
  days int := coalesce((private.setting('series_lookahead_days'))::int, 7);
begin
  select * into s from public.series where id = p_series for update;   -- one writer per series
  if not found or s.ended_at is not null or s.organizer_id is null then return 0; end if;
  today := (now() at time zone s.tz)::date;
  perform set_config('currant.series_writer', 'on', true);   -- the series' own place isn't a per-date change

  for d in select * from private.series_dates(s, today, today + days) loop
    st := (d + s.local_time) at time zone s.tz;                         -- same wall-clock time across DST
    continue when st <= now();
    continue when exists (select from public.jams where series_id = s.id and occurs_on = d);

    jam := null;
    insert into public.jams (starter_id, what, words, starts_at, ends_at, area_id, reach, spreads,
                             max_listeners, series_id, occurs_on)
    values (s.organizer_id, s.what, s.words, st, st + s.length, s.area_id, s.reach, s.spreads,
            s.max_listeners, s.id, d)
    on conflict (series_id, occurs_on) where series_id is not null do nothing
    returning id into jam;
    continue when jam is null;

    insert into public.jam_members (jam_id, user_id, role, instrument_id)
    values (jam, s.organizer_id, 'starter', s.organizer_instrument_id);
    insert into public.jam_needs (jam_id, instrument_id)
      select jam, instrument_id from public.series_needs where series_id = s.id;
    perform private.log(jam, 'created', s.organizer_id, null,
                        jsonb_build_object('series_id', s.id, 'occurs_on', d));
    if s.place_id is not null then
      perform private.series_put_place(jam, s, s.organizer_id);
    end if;

    -- Already said yes to something else that evening: post it anyway, ask them to pick one.
    other := private.busy_with(s.organizer_id, st, (select end_at from public.jams where id = jam), jam);
    if other is not null then
      perform private.log(jam, 'clash', s.organizer_id, s.organizer_id, jsonb_build_object('other_jam', other));
    end if;
    made := made + 1;
  end loop;
  perform set_config('currant.series_writer', '', true);
  return made;
end $$;

create or replace function public.make_series(p_jam uuid, p_freq public.series_freq, p_every smallint default 1,
  p_last boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me(); j public.jams; pl public.places; sid uuid;
  tz constant text := 'America/Los_Angeles';
  d date; t time; nth smallint;
begin
  j := private.lock_jam(p_jam);
  if j.starter_id is distinct from me then raise exception 'starter_only'; end if;
  if j.status not in ('forming', 'on') then raise exception 'not_open'; end if;
  if j.series_id is not null then raise exception 'already_repeats'; end if;
  d := (j.starts_at at time zone tz)::date;
  t := (j.starts_at at time zone tz)::time;

  if p_freq = 'weekly' then
    if p_every not in (1, 2) then raise exception 'bad_rule'; end if;
  else
    p_every := 1;
    if p_last then
      if date_trunc('month', d + 7) = date_trunc('month', d) then raise exception 'date_not_in_rule'; end if;
      nth := -1;
    else
      nth := (extract(day from d)::int - 1) / 7 + 1;
      if nth > 4 then raise exception 'date_not_in_rule'; end if;   -- a 5th weekday isn't in most months
    end if;
  end if;

  select * into pl from public.places where id = j.place_id;
  perform set_config('currant.series_writer', 'on', true);
  insert into public.series (organizer_id, freq, every, weekday, nth, anchor_on, tz, local_time, length,
                             what, words, area_id, place_id, reach, spreads, max_listeners,
                             organizer_instrument_id)
  values (me, p_freq, p_every, extract(dow from d)::int, nth, d, tz, t,
          case when j.ends_at is not null then j.ends_at - j.starts_at end,
          j.what, j.words, j.area_id,
          -- someone else's place was offered for this date only; it isn't carried
          case when pl.owner_id is null or pl.owner_id = me then pl.id end,
          j.reach, j.spreads, j.max_listeners,
          (select instrument_id from public.jam_members where jam_id = j.id and user_id = me and left_at is null))
  returning id into sid;
  insert into public.series_needs (series_id, instrument_id)
    select sid, instrument_id from public.jam_needs where jam_id = j.id;
  update public.jams set series_id = sid, occurs_on = d where id = j.id;
  perform set_config('currant.series_writer', '', true);
  perform private.fill_series(sid);
  return sid;
end $$;

create or replace function public.edit_series(p_series uuid, p_from date, p_changes jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me(); s public.series; r record; ch jsonb; st timestamptz; pl public.places;
begin
  if not private.can_manage_series(p_series, me) then raise exception 'organizer_only'; end if;
  select * into s from public.series where id = p_series for update;
  if p_changes ? 'place_id' and p_changes ->> 'place_id' is not null then
    select * into pl from public.places where id = (p_changes ->> 'place_id')::uuid;
    if not found or not (pl.owner_id is null or pl.owner_id = s.organizer_id) then
      raise exception 'not_your_place';
    end if;
    if pl.kind = 'home' and coalesce((p_changes ->> 'reach')::public.reach, s.reach) = 'public' then
      raise exception 'home_not_public';
    end if;
  end if;

  update public.series set
    what = case when p_changes ? 'what' then trim(p_changes ->> 'what') else what end,
    words = case when p_changes ? 'words' then nullif(trim(p_changes ->> 'words'), '') else words end,
    local_time = case when p_changes ? 'local_time' then (p_changes ->> 'local_time')::time else local_time end,
    length = case when p_changes ? 'length' then (p_changes ->> 'length')::interval else length end,
    place_id = case when p_changes ? 'place_id' then (p_changes ->> 'place_id')::uuid else place_id end,
    reach = case when p_changes ? 'reach' then (p_changes ->> 'reach')::public.reach else reach end,
    spreads = case when p_changes ? 'spreads' then (p_changes ->> 'spreads')::boolean else spreads end,
    max_listeners = case when p_changes ? 'max_listeners' then (p_changes ->> 'max_listeners')::smallint else max_listeners end
  where id = p_series
  returning * into s;
  if p_changes ? 'needs' then
    delete from public.series_needs where series_id = p_series;
    insert into public.series_needs (series_id, instrument_id)
      select distinct p_series, (x ->> 'instrument_id')::smallint
      from jsonb_array_elements(p_changes -> 'needs') x;
  end if;

  perform set_config('currant.push_batch', gen_random_uuid()::text, true);  -- one push per person per kind
  perform set_config('currant.series_writer', 'on', true);
  for r in select id, occurs_on, series_overrides, place_id from public.jams
           where series_id = p_series and occurs_on >= p_from
             and status in ('forming', 'on') and starts_at > now()
           order by occurs_on loop
    ch := (p_changes - array['local_time', 'length', 'place_id']) - r.series_overrides;
    if (p_changes ? 'local_time' or p_changes ? 'length')
       and not (r.series_overrides && array['starts_at', 'ends_at']) then
      st := (r.occurs_on + s.local_time) at time zone s.tz;
      ch := ch || jsonb_build_object('starts_at', st, 'ends_at', st + s.length);
    end if;
    if ch <> '{}'::jsonb then perform private.edit_jam_core(r.id, me, ch); end if;
    if p_changes ? 'place_id' and not ('place_id' = any (r.series_overrides))
       and r.place_id is distinct from s.place_id then
      perform private.pull_place(r.id, me);
      if s.place_id is not null then perform private.series_put_place(r.id, s, me); end if;
    end if;
  end loop;
  perform set_config('currant.series_writer', '', true);
  perform set_config('currant.push_batch', '', true);
  perform private.fill_series(p_series);
end $$;

-- 9. What screens read ----------------------------------------------------------------------

create or replace function private.jam_page_base(p_jam uuid) returns jsonb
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
    'reach', j.reach, 'spreads', j.spreads,
    -- Anyone in it can pass the link on; the link only opens the jam.
    'invite_token', case when my.id is not null then j.invite_token end,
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
    -- Who's needed: a nudge. "filled" = how many in it play that (0 = "no bass yet").
    'needs', (select coalesce(jsonb_agg(jsonb_build_object('instrument_id', n.instrument_id, 'instrument', i.name,
        'filled', (select count(*) from public.jam_members m where m.jam_id = j.id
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

create or replace function public.jam_page(p_jam uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare out jsonb; s public.series; me uuid := private.me();
begin
  out := private.jam_page_base(p_jam);
  if out ? 'removed' then return out; end if;
  out := jsonb_set(out, '{lineup}', coalesce((
    select jsonb_agg(e order by ord) from jsonb_array_elements(out -> 'lineup') with ordinality as x(e, ord)
    where not private.blocked_between((e ->> 'user_id')::uuid, me)), '[]'::jsonb));
  select se.* into s from public.series se join public.jams j on j.series_id = se.id where j.id = p_jam;
  return out || jsonb_build_object(
    'series', case when s.id is null then null else jsonb_build_object(
      'id', s.id, 'repeats', private.series_label(s), 'ended', s.ended_at is not null,
      'you_manage', private.can_manage_series(s.id, me)) end,
    -- "it's out. 12 people ... got an ask." The starter only.
    'asks_sent', case when (out -> 'you' ->> 'is_starter')::boolean
                      then (select count(*) from public.jam_asks where jam_id = p_jam) end);
end $$;

create or replace function public.invite_preview(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with target as (
    select j.id from public.jams j
    where j.invite_token = p_token
    union all
    (select j.id from public.series s join public.jams j on j.series_id = s.id
     where s.invite_token = p_token and s.ended_at is null
       and j.status in ('forming', 'on') and j.end_at > now()
     order by j.starts_at
     limit 1)
  )
  select jsonb_build_object(
    'jam_id', j.id, 'what', j.what, 'words', j.words, 'status', j.status, 'starts_at', j.starts_at,
    'area', a.name, 'starter', st.name, 'token', j.invite_token,
    'repeats', case when se.id is not null and se.ended_at is null then private.series_label(se) end,
    'going', (select coalesce(jsonb_agg(jsonb_build_object('name', p.name, 'role', m.role, 'instrument', i.name)
                order by m.joined_at), '[]')
              from public.jam_members m join public.profiles p on p.id = m.user_id
              left join public.instruments i on i.id = m.instrument_id
              where m.jam_id = j.id and m.left_at is null))
  from target t
  join public.jams j on j.id = t.id
  join public.areas a on a.id = j.area_id
  left join public.profiles st on st.id = j.starter_id
  left join public.series se on se.id = j.series_id
  where j.status in ('forming', 'on')
  limit 1
$$;

-- The map and home list gain the reach mark; needs lose the count.
drop function public.map_jams(int);
create function public.map_jams(p_days int default 7)
returns table (jam_id uuid, what text, status public.jam_status, starts_at timestamptz, end_at timestamptz,
               fizzles_at timestamptz, lat double precision, lng double precision, area text,
               players int, listeners int, needs jsonb, friend_in_it boolean, you_are_in boolean,
               has_place boolean, friends text[], series_id uuid, repeats text, reach public.reach)
language sql stable security definer set search_path = '' as $$
  select j.id, j.what, j.status, j.starts_at, j.end_at, j.fizzles_at,
         coalesce(p.rough_lat, a.lat), coalesce(p.rough_lng, a.lng), a.name,
         (select count(*)::int from public.jam_members m where m.jam_id = j.id and m.left_at is null and m.role <> 'listener'),
         (select count(*)::int from public.jam_members m where m.jam_id = j.id and m.left_at is null and m.role = 'listener'),
         (select coalesce(jsonb_agg(jsonb_build_object('instrument', i.name,
                   'filled', (select count(*) from public.jam_members m where m.jam_id = j.id and m.left_at is null
                              and m.instrument_id = n.instrument_id))), '[]')
            from public.jam_needs n join public.instruments i on i.id = n.instrument_id where n.jam_id = j.id),
         exists (select from public.jam_members m where m.jam_id = j.id and m.left_at is null
                 and private.are_friends(m.user_id, auth.uid())),
         private.is_active_member(j.id, auth.uid()),
         j.place_id is not null,
         array(select pr.name from public.jam_members m join public.profiles pr on pr.id = m.user_id
               where m.jam_id = j.id and m.left_at is null and private.are_friends(m.user_id, auth.uid())
               order by m.joined_at),
         j.series_id,
         case when se.id is not null and se.ended_at is null then private.series_label(se) end,
         j.reach
  from public.jams j
  join public.areas a on a.id = j.area_id
  left join public.places p on p.id = j.place_id
  left join public.series se on se.id = j.series_id
  where j.status in ('forming', 'on')
    and j.end_at > now()
    and j.starts_at < now() + make_interval(days => greatest(1, least(p_days, 14)))
    and private.can_see_jam(j.id, auth.uid())
  order by j.starts_at
$$;

-- 10. Grants --------------------------------------------------------------------------------

revoke all on function private.miles(double precision, double precision, double precision, double precision) from public;
revoke all on function private.send_asks(uuid) from public, anon, authenticated;
revoke all on function public.pass_ask(uuid) from public, anon;
grant execute on function public.pass_ask(uuid) to authenticated;
revoke all on function public.map_jams(int) from public, anon;
grant execute on function public.map_jams(int) to authenticated;
