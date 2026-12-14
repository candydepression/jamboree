-- currant: series (a jam that repeats). Decided by Sido 2026-12-14.
--
-- How it works
--   * A series is a rule ("every tuesday", "every other tuesday", "first friday of the month") plus
--     the settings copied to each new date.
--   * Every date is an ordinary jam (own lineup, chat, tracker, "we're on", fizzle, pushes), linked
--     by jams.series_id + jams.occurs_on. Nothing new for the map, the rules or the pushes to learn.
--   * Dates appear only 7 days ahead, to keep the spontaneous feel (app_settings, editable in the
--     dashboard). An hourly job adds the next date when it comes into range.
--   * A venue the organizer runs: every date is "on" as soon as it appears. Homes and public spots
--     are not.
--   * Only the organizer manages the series. A place host manages only their place, per date.
--   * Someone else's offered place is never carried to future dates.
--   * A jam at a home is never public (applies to every jam, not only series).
--   * One series link always opens the next date.
--
-- Also fixes two gaps found in review: a per-jam listener cap, and deleting a place that a live
-- jam is using.

-- 1. Settings the dashboard can change without a migration ------------------------------------

create table public.app_settings (
  key text primary key,
  value jsonb not null,
  note text not null
);
alter table public.app_settings enable row level security;
revoke insert, update, delete on public.app_settings from anon, authenticated;
create policy "signed-in people read app settings" on public.app_settings
  for select to authenticated using (true);

insert into public.app_settings (key, value, note) values
  ('series_lookahead_days', '7',
   'a series date appears this many days before it happens (Sido 2026-12-14: 7, keeps it spontaneous)'),
  ('series_auto_on_place_kinds', '["venue"]',
   'place kinds where a series date is "on" as soon as it appears, when the organizer owns the place. [] turns it off');

create function private.setting(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select value from public.app_settings where key = p_key
$$;

-- 2. Tables -----------------------------------------------------------------------------------

create type public.series_freq as enum ('weekly', 'monthly');

create table public.series (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid references public.profiles (id) on delete set null,

  -- The rule.
  --   weekly:  every 1 or 2 weeks on `weekday`, counted from anchor_on.
  --   monthly: the nth (1-4) or last (-1) `weekday` of every month.
  freq public.series_freq not null,
  every smallint not null default 1,
  weekday smallint not null check (weekday between 0 and 6),      -- 0 = sunday (postgres dow)
  nth smallint check (nth in (1, 2, 3, 4, -1)),
  anchor_on date not null,                                        -- the first date
  tz text not null default 'America/Los_Angeles',
  local_time time not null,                                       -- wall-clock start, same across DST
  length interval check (length > interval '0'),                  -- empty = 3 hours, like jams.ends_at

  -- Copied to every new date.
  what text not null check (char_length(what) between 1 and 80),
  words text check (char_length(words) <= 500),
  area_id smallint not null references public.areas (id),
  place_id uuid references public.places (id) on delete set null, -- only the organizer's own place or a public spot
  open_to_everyone boolean not null default false,
  invite_open boolean not null default true,
  max_listeners smallint check (max_listeners >= 0),
  organizer_instrument_id smallint references public.instruments (id),

  -- One link for the whole series; it opens the next date.
  invite_token text not null unique default translate(encode(extensions.gen_random_bytes(9), 'base64'), '+/', '-_'),

  ended_at timestamptz,                                           -- "stop repeating"
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  check ((freq = 'weekly' and every in (1, 2) and nth is null)
      or (freq = 'monthly' and every = 1 and nth is not null)),
  check (extract(dow from anchor_on)::int = weekday)
);
create index series_live on public.series (id) where ended_at is null;
create index series_organizer on public.series (organizer_id);
create trigger series_touch before update on public.series
  for each row execute function private.touch_updated_at();

create table public.series_needs (
  series_id uuid not null references public.series (id) on delete cascade,
  instrument_id smallint not null references public.instruments (id),
  spots smallint not null default 1 check (spots between 1 and 20),
  primary key (series_id, instrument_id)
);

alter table public.jams
  add column series_id uuid references public.series (id) on delete set null,
  add column occurs_on date,                                  -- the rule's date (Seattle); never moves
  add column series_overrides text[] not null default '{}',   -- fields changed for "just this date"
  add column skipped boolean not null default false,          -- closed by "skip this date"
  add column max_listeners smallint check (max_listeners >= 0), -- per-jam cap; empty = the place's
  add constraint jams_series_date check (series_id is null or occurs_on is not null);
-- The guard against making a date twice. A skipped, closed or fizzled date keeps its row, so it is
-- never made again either.
create unique index jams_series_occurrence on public.jams (series_id, occurs_on) where series_id is not null;

-- One push per person per kind for a series-wide change (see private.notify).
alter table public.push_outbox add column dedupe_key text;
create unique index push_outbox_dedupe on public.push_outbox (user_id, dedupe_key) where dedupe_key is not null;

alter table public.jam_events drop constraint jam_events_kind_check;
alter table public.jam_events add constraint jam_events_kind_check check (kind in (
  'created', 'joined', 'left', 'removed', 'closed', 'edited', 'clash',
  'place_offered', 'offer_taken_back', 'offer_passed', 'place_set', 'place_pulled',
  'on', 'more_time', 'fizzle_heads_up', 'fizzled', 'place_reminder',
  'still_going_asked', 'still_going', 'wrapped', 'invited',
  'skipped', 'series_ended'));   -- new; silent in on_jam_event, the series functions push directly

-- 3. A jam at a home is never public (Sido 2026-12-14) ----------------------------------------
-- Turning "public" on at a home is refused. Setting a home on a public jam narrows it to friends.

create function private.homes_stay_private() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.open_to_everyone and new.place_id is not null
     and exists (select from public.places where id = new.place_id and kind = 'home') then
    if tg_op = 'UPDATE' and not old.open_to_everyone and old.place_id is not distinct from new.place_id then
      raise exception 'home_not_public';
    end if;
    new.open_to_everyone := false;
  end if;
  return new;
end $$;
create trigger jams_homes_stay_private before insert or update of open_to_everyone, place_id on public.jams
  for each row execute function private.homes_stay_private();

update public.jams j set open_to_everyone = false
  from public.places p
  where p.id = j.place_id and p.kind = 'home' and j.open_to_everyone;

-- 4. Who sees and manages a series ------------------------------------------------------------

alter table public.series enable row level security;
alter table public.series_needs enable row level security;
revoke insert, update, delete on public.series, public.series_needs from anon, authenticated;

-- You see a series if you organize it or can see one of its live dates.
create function private.can_see_series(p_series uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.series s where s.id = p_series and s.organizer_id = p_user)
      or exists (select from public.jams j where j.series_id = p_series and j.status in ('forming', 'on')
                 and private.can_see_jam(j.id, p_user))
$$;

create function private.can_manage_series(p_series uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user is not null and exists (
    select from public.series where id = p_series and organizer_id = p_user and ended_at is null)
$$;

create policy "series you can see" on public.series
  for select to authenticated using (private.can_see_series(id, (select auth.uid())));
create policy "needs of series you can see" on public.series_needs
  for select to authenticated using (private.can_see_series(series_id, (select auth.uid())));

-- "every tuesday" / "every other tuesday" / "first friday of the month" / "last friday of the month"
create function private.series_label(s public.series) returns text
language sql immutable set search_path = '' as $$
  select case
    when s.freq = 'weekly' and s.every = 1 then 'every '
    when s.freq = 'weekly' then 'every other '
    when s.nth = -1 then 'last '
    else (array['first', 'second', 'third', 'fourth'])[s.nth] || ' '
  end
  || (array['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'])[s.weekday + 1]
  || case when s.freq = 'monthly' then ' of the month' else '' end
$$;

-- 5. Listener cap per jam (then the place's, then "as many as players" at a public spot) -------

create or replace function private.check_room(p_jam uuid, p_role public.member_role) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  pl public.places;
  jam_cap smallint;
  players int; listeners int;
begin
  select p.* into pl from public.jams j join public.places p on p.id = j.place_id where j.id = p_jam;
  select max_listeners into jam_cap from public.jams where id = p_jam;
  select count(*) filter (where role in ('starter', 'player')), count(*) filter (where role = 'listener')
    into players, listeners
    from public.jam_members where jam_id = p_jam and left_at is null;
  if pl.id is null then return; end if;
  if p_role = 'player' and pl.max_players is not null and players >= pl.max_players then
    raise exception 'full';
  end if;
  if p_role = 'listener' and listeners >= coalesce(jam_cap, pl.max_listeners,
       case when pl.owner_id is null then players end, 2147483647) then
    raise exception 'full';
  end if;
  if pl.max_total is not null and players + listeners >= pl.max_total then
    raise exception 'full';
  end if;
end $$;

-- 6. Push dedupe: same signature, reads an optional transaction-local batch id ---------------

create or replace function private.notify(p_user uuid, p_kind text, p_jam uuid, p_event bigint, p_body text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  mode public.push_mode;
  batch text := nullif(current_setting('currant.push_batch', true), '');
begin
  if p_user is null then return; end if;
  select pp.mode into mode from public.push_prefs pp where pp.user_id = p_user and pp.kind = p_kind;
  mode := coalesce(mode, 'ping');
  if mode = 'off' and not private.must_arrive(p_kind) then return; end if;
  insert into public.push_outbox (user_id, kind, jam_id, event_id, body, quiet, dedupe_key)
  values (p_user, p_kind, p_jam, p_event, p_body, mode <> 'ping', batch || ':' || p_kind)
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
end $$;

-- 7. The dates of a rule (pure date maths, no loop over days) ---------------------------------

create function private.series_dates(s public.series, p_from date, p_to date) returns setof date
language plpgsql immutable set search_path = '' as $$
declare d date; m date; last_day date; step int;
begin
  p_from := greatest(p_from, s.anchor_on);
  if p_from > p_to then return; end if;
  if s.freq = 'weekly' then
    step := 7 * s.every;
    d := s.anchor_on + ((p_from - s.anchor_on + step - 1) / step) * step;
    while d <= p_to loop
      return next d;
      d := d + step;
    end loop;
  else
    m := date_trunc('month', p_from)::date;
    while m <= p_to loop
      if s.nth > 0 then
        d := m + ((s.weekday - extract(dow from m)::int + 7) % 7) + (s.nth - 1) * 7;
      else
        last_day := (m + interval '1 month - 1 day')::date;
        d := last_day - ((extract(dow from last_day)::int - s.weekday + 7) % 7);
      end if;
      if d between p_from and p_to then return next d; end if;
      m := (m + interval '1 month')::date;
    end loop;
  end if;
end $$;

-- Is a series date "on" as soon as it appears? Only at a place the organizer owns, of a kind in
-- app_settings (venue by default). Never someone else's place, never a home by default.
create function private.series_auto_on(s public.series) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.places p
    where p.id = s.place_id and p.owner_id = s.organizer_id
      and coalesce(private.setting('series_auto_on_place_kinds'), '[]'::jsonb) ? p.kind::text)
$$;

-- Put the series place on one date, then go on if the series says so.
create function private.series_put_place(p_jam uuid, p_series public.series, p_actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare pl public.places;
begin
  select * into pl from public.places where id = p_series.place_id;
  if not found then return; end if;
  if pl.owner_id is not null then
    insert into public.place_offers (jam_id, place_id, offered_by, status, decided_at)
    values (p_jam, pl.id, p_actor, 'picked', now())
    on conflict do nothing;
  end if;
  update public.jams set place_id = pl.id, place_set_at = now(), area_id = coalesce(pl.area_id, area_id)
    where id = p_jam;
  perform private.log(p_jam, 'place_set', p_actor, pl.owner_id, jsonb_build_object('place', pl.name, 'place_id', pl.id));
  if private.series_auto_on(p_series) then
    update public.jams set status = 'on', on_at = now() where id = p_jam and status = 'forming';
    perform private.log(p_jam, 'on', p_actor, null, jsonb_build_object('auto', true));
  end if;
end $$;

-- 8. Making the upcoming dates (safe to run any number of times) -----------------------------

create function private.fill_series(p_series uuid) returns int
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
    insert into public.jams (starter_id, what, words, starts_at, ends_at, area_id, open_to_everyone,
                             invite_open, max_listeners, series_id, occurs_on)
    values (s.organizer_id, s.what, s.words, st, st + s.length, s.area_id, s.open_to_everyone,
            s.invite_open, s.max_listeners, s.id, d)
    on conflict (series_id, occurs_on) where series_id is not null do nothing
    returning id into jam;
    continue when jam is null;

    insert into public.jam_members (jam_id, user_id, role, instrument_id)
    values (jam, s.organizer_id, 'starter', s.organizer_instrument_id);
    insert into public.jam_needs (jam_id, instrument_id, spots)
      select jam, instrument_id, spots from public.series_needs where series_id = s.id;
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

create function private.fill_all_series() returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select id from public.series where ended_at is null and organizer_id is not null loop
    perform private.fill_series(r.id);
  end loop;
end $$;

-- 9. Editing: one core used by "just this date" and "this and every date after" --------------

create function private.edit_jam_core(p_jam uuid, p_actor uuid, p_changes jsonb) returns jsonb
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
    open_to_everyone = case when p_changes ? 'open_to_everyone' then (p_changes ->> 'open_to_everyone')::boolean else open_to_everyone end,
    invite_open = case when p_changes ? 'invite_open' then (p_changes ->> 'invite_open')::boolean else invite_open end,
    max_listeners = case when p_changes ? 'max_listeners' then (p_changes ->> 'max_listeners')::smallint else max_listeners end,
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
  if n.max_listeners is distinct from j.max_listeners then detail := detail || jsonb_build_object('max_listeners', n.max_listeners); end if;

  if p_changes ? 'needs' then
    delete from public.jam_needs where jam_id = p_jam;
    insert into public.jam_needs (jam_id, instrument_id, spots)
      select p_jam, (x ->> 'instrument_id')::smallint, coalesce((x ->> 'spots')::smallint, 1)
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

-- "just this date" is the normal edit. On a series date it also remembers what this date changed,
-- so a later "this and every date after" leaves those fields alone.
create or replace function public.edit_jam(p_jam uuid, p_changes jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); j public.jams; is_host boolean; detail jsonb;
begin
  j := private.lock_jam(p_jam);
  if j.status not in ('forming', 'on') then raise exception 'not_open'; end if;
  is_host := private.jam_place_owner(p_jam) = me;
  -- The place host can only open the jam to everyone; everything else is the starter's.
  if j.starter_id is distinct from me
     and not (is_host and (select array_agg(k) from jsonb_object_keys(p_changes) k) <@ array['open_to_everyone']) then
    raise exception 'starter_only';
  end if;
  detail := private.edit_jam_core(p_jam, me, p_changes);
  if j.series_id is not null and detail <> '{}'::jsonb then
    update public.jams set series_overrides = array(
        select distinct k from unnest(series_overrides || array(select jsonb_object_keys(p_changes))) k order by k)
      where id = p_jam;
  end if;
end $$;

-- Picking a different place for one series date is a "just this date" change too.
create function private.mark_place_override() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.series_id is not null and new.status in ('forming', 'on')
     and new.place_id is distinct from old.place_id
     and current_setting('currant.series_writer', true) is distinct from 'on'
     and not 'place_id' = any (new.series_overrides) then
    new.series_overrides := array_append(new.series_overrides, 'place_id');
  end if;
  return new;
end $$;
create trigger jams_mark_place_override before update of place_id on public.jams
  for each row execute function private.mark_place_override();

-- 10. Series actions (organizer only) --------------------------------------------------------

-- "make it repeat" on a jam you started. The jam becomes the first date; its weekday and time set
-- the rule. p_freq 'weekly' with p_every 1 or 2; 'monthly' repeats the same nth (or last) weekday.
create function public.make_series(p_jam uuid, p_freq public.series_freq, p_every smallint default 1,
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
                             what, words, area_id, place_id, open_to_everyone, invite_open, max_listeners,
                             organizer_instrument_id)
  values (me, p_freq, p_every, extract(dow from d)::int, nth, d, tz, t,
          case when j.ends_at is not null then j.ends_at - j.starts_at end,
          j.what, j.words, j.area_id,
          -- someone else's place was offered for this date only; it isn't carried
          case when pl.owner_id is null or pl.owner_id = me then pl.id end,
          j.open_to_everyone, j.invite_open, j.max_listeners,
          (select instrument_id from public.jam_members where jam_id = j.id and user_id = me and left_at is null))
  returning id into sid;
  insert into public.series_needs (series_id, instrument_id, spots)
    select sid, instrument_id, spots from public.jam_needs where jam_id = j.id;
  update public.jams set series_id = sid, occurs_on = d where id = j.id;
  perform set_config('currant.series_writer', '', true);
  perform private.fill_series(sid);
  return sid;
end $$;

-- "this and every date after". Changes: what, words, local_time ("19:30"), length ("3 hours" or
-- null), needs, place_id (null = no place), open_to_everyone, invite_open, max_listeners.
-- Dates already started are left alone; fields changed for "just this date" are left alone.
create function public.edit_series(p_series uuid, p_from date, p_changes jsonb) returns void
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
    if pl.kind = 'home' and coalesce((p_changes ->> 'open_to_everyone')::boolean, s.open_to_everyone) then
      raise exception 'home_not_public';
    end if;
  end if;

  update public.series set
    what = case when p_changes ? 'what' then trim(p_changes ->> 'what') else what end,
    words = case when p_changes ? 'words' then nullif(trim(p_changes ->> 'words'), '') else words end,
    local_time = case when p_changes ? 'local_time' then (p_changes ->> 'local_time')::time else local_time end,
    length = case when p_changes ? 'length' then (p_changes ->> 'length')::interval else length end,
    place_id = case when p_changes ? 'place_id' then (p_changes ->> 'place_id')::uuid else place_id end,
    open_to_everyone = case when p_changes ? 'open_to_everyone' then (p_changes ->> 'open_to_everyone')::boolean else open_to_everyone end,
    invite_open = case when p_changes ? 'invite_open' then (p_changes ->> 'invite_open')::boolean else invite_open end,
    max_listeners = case when p_changes ? 'max_listeners' then (p_changes ->> 'max_listeners')::smallint else max_listeners end
  where id = p_series
  returning * into s;
  if p_changes ? 'needs' then
    delete from public.series_needs where series_id = p_series;
    insert into public.series_needs (series_id, instrument_id, spots)
      select p_series, (x ->> 'instrument_id')::smallint, coalesce((x ->> 'spots')::smallint, 1)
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

-- Close one series date and tell everyone in it (uses the "closed" push setting).
create function private.series_close_date(p_jam uuid, p_actor uuid, p_kind text, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jams; ev bigint; u uuid;
begin
  j := private.lock_jam(p_jam);
  if j.status not in ('forming', 'on') then return; end if;
  update public.jams set status = 'closed', ended_at = now(), skipped = (p_kind = 'skipped') where id = p_jam;
  update public.place_offers set status = 'passed', decided_at = now()
    where jam_id = p_jam and status in ('offered', 'picked');
  ev := private.log(p_jam, p_kind, p_actor);
  for u in select private.everyone_in(p_jam, p_actor) loop
    perform private.notify(u, 'closed', p_jam, ev, p_body);
  end loop;
end $$;

-- "skip this date". Works for a date already posted (it closes, everyone in it hears) or one not
-- posted yet (a closed placeholder takes its slot, so it is never made).
create function public.skip_date(p_series uuid, p_on date) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); s public.series; jid uuid; st timestamptz;
begin
  if not private.can_manage_series(p_series, me) then raise exception 'organizer_only'; end if;
  select * into s from public.series where id = p_series for update;
  if not exists (select from private.series_dates(s, p_on, p_on)) then raise exception 'not_a_date'; end if;
  st := (p_on + s.local_time) at time zone s.tz;
  select id into jid from public.jams where series_id = p_series and occurs_on = p_on;
  if jid is not null then
    if (select starts_at from public.jams where id = jid) <= now() then raise exception 'already_started'; end if;
    perform private.series_close_date(jid, me, 'skipped',
      'no ' || s.what || ' on ' || lower(trim(to_char(p_on, 'Day'))) || ', '
        || lower(to_char(p_on, 'Mon FMDD')) || '. the next one is still on.');
  else
    if st <= now() then raise exception 'already_started'; end if;
    insert into public.jams (starter_id, what, starts_at, area_id, status, ended_at, series_id, occurs_on, skipped)
    values (s.organizer_id, s.what, st, s.area_id, 'closed', now(), s.id, p_on, true);
  end if;
end $$;

-- "stop repeating". Closes every date that hasn't started; a date already happening stays.
create function public.end_series(p_series uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); s public.series; r record;
begin
  if not private.can_manage_series(p_series, me) then raise exception 'organizer_only'; end if;
  update public.series set ended_at = now() where id = p_series returning * into s;
  perform set_config('currant.push_batch', gen_random_uuid()::text, true);
  for r in select id from public.jams
           where series_id = p_series and status in ('forming', 'on') and starts_at > now() loop
    perform private.series_close_date(r.id, me, 'series_ended', s.what || ' stopped repeating. no more dates.');
  end loop;
  perform set_config('currant.push_batch', '', true);
end $$;

-- The series page: the rule, and the dates you can see. The organizer also sees skipped dates.
create function public.series_page(p_series uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.me(); s public.series;
begin
  if not private.can_see_series(p_series, me) then raise exception 'not_found'; end if;
  select * into s from public.series where id = p_series;
  return jsonb_build_object(
    'id', s.id, 'what', s.what, 'repeats', private.series_label(s), 'local_time', s.local_time,
    'ended', s.ended_at is not null,
    'on_automatically', private.series_auto_on(s),
    'organizer', (select jsonb_build_object('id', p.id, 'name', p.name) from public.profiles p where p.id = s.organizer_id),
    'you_manage', private.can_manage_series(s.id, me),
    'invite_token', case when s.organizer_id = me then s.invite_token end,
    'dates', (select coalesce(jsonb_agg(jsonb_build_object(
        'jam_id', j.id, 'occurs_on', j.occurs_on, 'starts_at', j.starts_at, 'status', j.status,
        'skipped', j.skipped, 'changed', j.series_overrides <> '{}',
        'players', (select count(*) from public.jam_members m
                    where m.jam_id = j.id and m.left_at is null and m.role <> 'listener'))
        order by j.occurs_on), '[]'::jsonb)
      from public.jams j
      where j.series_id = s.id and j.end_at > now()
        and (s.organizer_id = me or private.can_see_jam(j.id, me))));
end $$;

-- 11. The jam page, the map and the link learn about series -----------------------------------

-- jam_page: adds 'series' ({id, repeats, you_manage}) to the existing answer.
alter function public.jam_page(uuid) rename to jam_page_base;
revoke all on function public.jam_page_base(uuid) from public, anon, authenticated;
alter function public.jam_page_base(uuid) set schema private;

create function public.jam_page(p_jam uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare out jsonb; s public.series;
begin
  out := private.jam_page_base(p_jam);
  if out ? 'removed' then return out; end if;
  select se.* into s from public.series se join public.jams j on j.series_id = se.id where j.id = p_jam;
  return out || jsonb_build_object('series', case when s.id is null then null else jsonb_build_object(
    'id', s.id, 'repeats', private.series_label(s), 'ended', s.ended_at is not null,
    'you_manage', private.can_manage_series(s.id, private.me())) end);
end $$;

-- map_jams: same rows, plus `repeats` ("every tuesday") for the list's area line.
drop function public.map_jams(int);
create function public.map_jams(p_days int default 7)
returns table (
  jam_id uuid, what text, status public.jam_status, starts_at timestamptz, end_at timestamptz,
  fizzles_at timestamptz, lat double precision, lng double precision, area text,
  players int, listeners int, needs jsonb, friend_in_it boolean, you_are_in boolean, has_place boolean,
  friends text[], series_id uuid, repeats text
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
         j.place_id is not null,
         array(select pr.name from public.jam_members m join public.profiles pr on pr.id = m.user_id
               where m.jam_id = j.id and m.left_at is null and private.are_friends(m.user_id, auth.uid())
               order by m.joined_at),
         j.series_id,
         case when se.id is not null and se.ended_at is null then private.series_label(se) end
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

-- The link page: a series link opens the next date that can be joined from a link. It also hands
-- back that date's own token, so joining works exactly like a normal invite link.
create or replace function public.invite_preview(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with target as (
    select j.id from public.jams j
    where j.invite_token = p_token
    union all
    (select j.id from public.series s join public.jams j on j.series_id = s.id
     where s.invite_token = p_token and s.ended_at is null and s.invite_open
       and j.invite_open and j.status in ('forming', 'on') and j.end_at > now()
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
  where j.invite_open and j.status in ('forming', 'on')
  limit 1
$$;

-- 12. Places going away, accounts going away -------------------------------------------------

-- Deleting a place a live jam is using: pull it properly first (back to forming, "don't go" push),
-- instead of failing on the no-place-no-on check or vanishing silently.
create function private.before_place_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select id from public.jams where place_id = old.id and status in ('forming', 'on') loop
    perform private.pull_place(r.id, null);
  end loop;
  return old;
end $$;
create trigger places_before_delete before delete on public.places
  for each row execute function private.before_place_delete();

create or replace function private.before_profile_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  update public.series set ended_at = now() where organizer_id = old.id and ended_at is null;
  for r in select id from public.jams where starter_id = old.id and status in ('forming', 'on') loop
    perform private.close(r.id, null);
  end loop;
  for r in select m.jam_id from public.jam_members m join public.jams j on j.id = m.jam_id
           where m.user_id = old.id and m.left_at is null and j.status in ('forming', 'on') loop
    perform private.leave(r.jam_id, old.id, 'left');
  end loop;
  return old;
end $$;

-- 13. Schedule and grants ---------------------------------------------------------------------

do $$
begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('currant-series', '5 * * * *', 'select private.fill_all_series()');
  end if;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.are_friends(uuid, uuid), private.blocked_between(uuid, uuid),
  private.is_active_member(uuid, uuid), private.jam_place_owner(uuid),
  private.can_see_jam(uuid, uuid), private.can_see_place(uuid, uuid),
  private.can_see_series(uuid, uuid) to authenticated;            -- used by RLS policies

revoke all on function public.make_series(uuid, public.series_freq, smallint, boolean),
  public.edit_series(uuid, date, jsonb), public.skip_date(uuid, date), public.end_series(uuid),
  public.series_page(uuid), public.jam_page(uuid), public.map_jams(int) from public, anon;
grant execute on function public.make_series(uuid, public.series_freq, smallint, boolean),
  public.edit_series(uuid, date, jsonb), public.skip_date(uuid, date), public.end_series(uuid),
  public.series_page(uuid), public.jam_page(uuid), public.map_jams(int) to authenticated;
revoke all on function public.invite_preview(text) from public;
grant execute on function public.invite_preview(text) to anon, authenticated;
