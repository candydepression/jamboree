-- currant release 1: 22 tables in five groups (people, places, jams, pushes, safety).
-- Who-sees-what rules: 20261204000003. Actions: 20261204000004. Timers and pushes: 20261204000005.
-- Times are stored in UTC; Seattle (America/Los_Angeles) is the only city in release 1.

create schema private;
grant usage on schema private to anon, authenticated, service_role;

create type public.jam_status as enum ('forming', 'on', 'wrapped', 'fizzled', 'closed');
create type public.member_role as enum ('starter', 'player', 'listener');
create type public.left_how as enum ('left', 'removed', 'closed', 'switched');
create type public.place_kind as enum ('home', 'venue', 'outdoors', 'public_spot');
create type public.offer_status as enum ('offered', 'picked', 'passed', 'taken_back');
create type public.friend_status as enum ('requested', 'accepted');
create type public.push_mode as enum ('ping', 'quiet', 'off');
create type public.report_status as enum ('open', 'actioned', 'dismissed');
create type public.feedback_status as enum ('new', 'triaged', 'done');

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

-- 1. People ---------------------------------------------------------------------------------

-- Seattle neighborhoods. People and jams are only ever placed at this level until a jam is on.
create table public.areas (
  id smallint generated always as identity primary key,
  name text not null unique,
  city text not null default 'seattle',
  lat double precision not null,
  lng double precision not null
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  -- first name + last initial, or a stage name, shown as typed.
  name text not null default '' check (char_length(name) <= 40),
  handle text unique check (handle ~ '^[a-z0-9_.]{3,24}$'),
  bio text check (char_length(bio) <= 300),
  area_id smallint references public.areas (id),
  photo_path text,
  links jsonb not null default '[]'::jsonb check (jsonb_typeof(links) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Only the owner reads this. Everyone else gets "21+" yes/no, and gender only if shown.
create table public.profile_private (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  birth_year smallint check (birth_year between 1900 and 2100),
  gender text check (char_length(gender) <= 40),
  show_gender boolean not null default false
);

create table public.profile_instruments (
  user_id uuid not null references public.profiles (id) on delete cascade,
  instrument_id smallint not null references public.instruments (id),
  is_main boolean not null default false,
  primary key (user_id, instrument_id)
);

create table public.profile_genres (
  user_id uuid not null references public.profiles (id) on delete cascade,
  genre_id smallint not null references public.genres (id),
  primary key (user_id, genre_id)
);

-- One row per pair (lower id first). Requests quietly expire after 30 days.
create table public.friendships (
  user_lo uuid not null references public.profiles (id) on delete cascade,
  user_hi uuid not null references public.profiles (id) on delete cascade,
  requested_by uuid not null references public.profiles (id) on delete cascade,
  status public.friend_status not null default 'requested',
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (user_lo, user_hi),
  check (user_lo < user_hi),
  check (requested_by in (user_lo, user_hi))
);
create index friendships_hi on public.friendships (user_hi);

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked on public.blocks (blocked_id);

-- 2. Places ---------------------------------------------------------------------------------

-- A home, a venue someone helps run, an outdoor spot, or a public spot anyone can add (no owner).
-- rough_lat/rough_lng is all anyone sees before a jam is on: rounded to about 1 km.
create table public.places (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  kind public.place_kind not null,
  name text not null check (char_length(name) between 1 and 60),
  area_id smallint references public.areas (id),
  rough_lat double precision,
  rough_lng double precision,
  max_players smallint check (max_players > 0),
  max_listeners smallint check (max_listeners >= 0),
  max_total smallint check (max_total > 0),
  -- shoes off, parking, pets, kids, noise, gear on hand: free text per key, shown as typed.
  house_rules jsonb not null default '{}'::jsonb check (jsonb_typeof(house_rules) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'public_spot') = (owner_id is null))
);
create index places_owner on public.places (owner_id);

-- Locked: no one reads this table directly except the owner. Everyone else goes through
-- public.get_address(), which only answers once the jam is on and you are in it.
create table public.place_addresses (
  place_id uuid primary key references public.places (id) on delete cascade,
  address text not null check (char_length(address) <= 200),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180)
);

-- 3. Jams -----------------------------------------------------------------------------------

create table public.jams (
  id uuid primary key default gen_random_uuid(),
  starter_id uuid references public.profiles (id) on delete set null,
  what text not null check (char_length(what) between 1 and 80),
  words text check (char_length(words) <= 500),
  starts_at timestamptz not null,
  ends_at timestamptz,                                  -- empty = start + 3 hours
  status public.jam_status not null default 'forming',
  place_id uuid references public.places (id) on delete set null,
  place_set_at timestamptz,
  area_id smallint not null references public.areas (id), -- where it shows before it's on
  open_to_everyone boolean not null default false,
  invite_open boolean not null default false,
  invite_token text not null unique default translate(encode(extensions.gen_random_bytes(9), 'base64'), '+/', '-_'),
  -- Clock rules, kept up to date by a trigger from starts_at/ends_at and the extensions below.
  fizzle_extra interval not null default '0',          -- "give it more time": +30 min a tap
  end_extra interval not null default '0',             -- "still going": +1 hour a tap
  fizzles_at timestamptz not null,
  end_at timestamptz not null,
  heads_up_sent_at timestamptz,
  place_reminder_sent_at timestamptz,
  still_going_asked_at timestamptz,
  on_at timestamptz,
  ended_at timestamptz,                                 -- wrapped, fizzled or closed
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at),
  check ((status = 'on') <= (place_id is not null))    -- no place, no "on"
);
create index jams_live on public.jams (starts_at) where status in ('forming', 'on');
create index jams_starter on public.jams (starter_id);

-- Who the starter needs, by instrument.
create table public.jam_needs (
  jam_id uuid not null references public.jams (id) on delete cascade,
  instrument_id smallint not null references public.instruments (id),
  spots smallint not null default 1 check (spots between 1 and 20),
  primary key (jam_id, instrument_id)
);

-- The lineup and the listeners. Leaving keeps the row (left_at), so history stays true.
create table public.jam_members (
  id uuid primary key default gen_random_uuid(),
  jam_id uuid not null references public.jams (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.member_role not null,
  instrument_id smallint references public.instruments (id),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  left_how public.left_how,
  check ((left_at is null) = (left_how is null)),
  check (role = 'listener' or instrument_id is not null or role = 'starter')
);
create unique index jam_members_one_active on public.jam_members (jam_id, user_id) where left_at is null;
create index jam_members_user on public.jam_members (user_id) where left_at is null;

create table public.place_offers (
  id uuid primary key default gen_random_uuid(),
  jam_id uuid not null references public.jams (id) on delete cascade,
  place_id uuid not null references public.places (id) on delete cascade,
  offered_by uuid not null references public.profiles (id) on delete cascade,
  status public.offer_status not null default 'offered',
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index place_offers_one_open on public.place_offers (jam_id, place_id)
  where status in ('offered', 'picked');

-- Every change to a jam, in order. The jam's history, and the source of every push about it.
create table public.jam_events (
  id bigint generated always as identity primary key,
  jam_id uuid not null references public.jams (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in (
    'created', 'joined', 'left', 'removed', 'closed', 'edited', 'clash',
    'place_offered', 'offer_taken_back', 'offer_passed', 'place_set', 'place_pulled',
    'on', 'more_time', 'fizzle_heads_up', 'fizzled', 'place_reminder',
    'still_going_asked', 'still_going', 'wrapped')),
  subject_id uuid references public.profiles (id) on delete set null, -- who it's about, if not the actor
  detail jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);
create index jam_events_jam on public.jam_events (jam_id, id);

-- Chat. Deleted about 24 hours after the jam ends. A deleted account's messages stay, unnamed.
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  jam_id uuid not null references public.jams (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index messages_jam on public.messages (jam_id, created_at);

-- 4. Pushes ---------------------------------------------------------------------------------

create table public.push_tokens (
  token text primary key,                              -- Expo push token
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);
create index push_tokens_user on public.push_tokens (user_id);

-- Per kind of push: ping (sound), quiet (no sound), off. No row = the default for that kind.
create table public.push_prefs (
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  mode public.push_mode not null,
  primary key (user_id, kind)
);

-- Pushes waiting to go out. Written by the database, sent by the send-push function.
create table public.push_outbox (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  jam_id uuid references public.jams (id) on delete cascade,
  event_id bigint references public.jam_events (id) on delete set null,
  body text not null,
  quiet boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed', 'no_device')),
  tries smallint not null default 0,
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index push_outbox_pending on public.push_outbox (id) where status = 'pending';

-- 5. Safety and feedback --------------------------------------------------------------------

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles (id) on delete set null,
  reported_user_id uuid references public.profiles (id) on delete set null,
  jam_id uuid references public.jams (id) on delete set null,
  reason text not null check (char_length(reason) between 1 and 1000),
  chat_copy jsonb,                                     -- saved at report time; outlives chat deletion
  status public.report_status not null default 'open',
  created_at timestamptz not null default now()
);

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(body) between 1 and 2000),
  screen text,
  app_version text,
  status public.feedback_status not null default 'new',
  triage_note text,
  created_at timestamptz not null default now()
);

create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();
create trigger places_touch before update on public.places
  for each row execute function private.touch_updated_at();
create trigger jams_touch before update on public.jams
  for each row execute function private.touch_updated_at();

-- Clock rules: fizzles 30 min after start (+ "more time"), ends at end time or start + 3 h (+ "still going").
create function private.jams_derive_times() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.fizzles_at := new.starts_at + interval '30 minutes' + new.fizzle_extra;
  new.end_at := coalesce(new.ends_at, new.starts_at + interval '3 hours') + new.end_extra;
  return new;
end $$;
create trigger jams_times before insert or update of starts_at, ends_at, fizzle_extra, end_extra
  on public.jams for each row execute function private.jams_derive_times();

-- Rough point and area for a place, from its locked address.
create function private.nearest_area(p_lat double precision, p_lng double precision) returns smallint
language sql stable set search_path = '' as $$
  -- Nearest neighborhood center, or none if it's more than about 25 km from any (out of town).
  select a.id from public.areas a
  where (a.lat - p_lat) ^ 2 + ((a.lng - p_lng) * cos(radians(p_lat))) ^ 2 < (25.0 / 111) ^ 2
  order by (a.lat - p_lat) ^ 2 + ((a.lng - p_lng) * cos(radians(p_lat))) ^ 2
  limit 1
$$;

create function private.place_address_saved() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.places
  set rough_lat = round(new.lat::numeric, 2)::double precision,
      rough_lng = round(new.lng::numeric, 2)::double precision,
      area_id = private.nearest_area(new.lat, new.lng)
  where id = new.place_id;
  return new;
end $$;
create trigger place_addresses_saved after insert or update on public.place_addresses
  for each row execute function private.place_address_saved();

-- New sign-ups get an empty profile; the app asks for a name next.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'name', ''), 40));
  insert into public.profile_private (user_id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

revoke execute on all functions in schema private from public, anon, authenticated;

-- Seattle neighborhoods with approximate centers (good to a few hundred meters; edit in the dashboard).
insert into public.areas (name, lat, lng) values
  ('ballard', 47.668, -122.384), ('fremont', 47.651, -122.350), ('wallingford', 47.661, -122.334),
  ('green lake', 47.679, -122.326), ('greenwood', 47.691, -122.355), ('phinney ridge', 47.676, -122.354),
  ('university district', 47.661, -122.313), ('ravenna', 47.675, -122.300), ('wedgwood', 47.690, -122.290),
  ('northgate', 47.708, -122.325), ('lake city', 47.719, -122.295), ('capitol hill', 47.623, -122.319),
  ('first hill', 47.609, -122.324), ('central district', 47.608, -122.299), ('madison park', 47.635, -122.278),
  ('montlake', 47.640, -122.304), ('eastlake', 47.641, -122.326), ('south lake union', 47.626, -122.337),
  ('queen anne', 47.637, -122.357), ('magnolia', 47.650, -122.400), ('interbay', 47.650, -122.378),
  ('belltown', 47.615, -122.348), ('downtown', 47.607, -122.336), ('international district', 47.598, -122.324),
  ('beacon hill', 47.567, -122.308), ('mount baker', 47.578, -122.290), ('columbia city', 47.559, -122.286),
  ('rainier beach', 47.522, -122.268), ('georgetown', 47.548, -122.321), ('west seattle', 47.571, -122.386);
