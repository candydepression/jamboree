-- currant: Sido's Dec 11 decisions, applied to the database.
--  1. Friends of friends see a jam (not only friends of people in it).
--  2. You can invite one specific friend to a jam; they then see it and get a push.
--  3. Sign-up no longer asks for a neighborhood: a jam gets its rough spot from the phone's
--     location when you make it, and your profile shows a neighborhood only if you set one.
--  4. The starter and the place host can both remove someone.
--  5. Every push can be muted, including the "don't go" ones.
--  6. "join from a link?" defaults to yes.
-- Additive only: one new table, one new event kind, replaced functions. No data is removed.

-- 2. Invites --------------------------------------------------------------------------------

create table public.jam_invites (
  jam_id uuid not null references public.jams (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  invited_by uuid references public.profiles (id) on delete set null,
  instrument_id smallint references public.instruments (id),
  created_at timestamptz not null default now(),
  primary key (jam_id, user_id)
);
alter table public.jam_invites enable row level security;
revoke insert, update, delete on public.jam_invites from anon, authenticated;
create policy "your invites, sent or received" on public.jam_invites for select to authenticated
  using (user_id = auth.uid() or invited_by = auth.uid());

alter table public.jam_events drop constraint jam_events_kind_check;
alter table public.jam_events add constraint jam_events_kind_check check (kind in (
  'created', 'joined', 'left', 'removed', 'closed', 'edited', 'clash',
  'place_offered', 'offer_taken_back', 'offer_passed', 'place_set', 'place_pulled',
  'on', 'more_time', 'fizzle_heads_up', 'fizzled', 'place_reminder',
  'still_going_asked', 'still_going', 'wrapped', 'invited'));

-- 1 + 2. Who sees a jam ---------------------------------------------------------------------
--   * anyone who is or was in it (unless they were removed)
--   * while it's forming or on: everyone if it's opened; friends of anyone in it, and their
--     friends; anyone invited to it; owners of places offered to it
--   * never across a block with the starter or the place owner, never after being removed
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
          and (
            j.open_to_everyone
            or exists (select from public.jam_invites i where i.jam_id = j.id and i.user_id = p_user)
            or exists (
              select from public.place_offers o join public.places p on p.id = o.place_id
              where o.jam_id = j.id and o.status in ('offered', 'picked') and p.owner_id = p_user)
            or exists (
              -- a friend of someone in it, or a friend of one of their friends
              select from public.jam_members m
              where m.jam_id = j.id and m.left_at is null
                and (private.are_friends(m.user_id, p_user)
                     or exists (
                       select from public.friendships f
                       where f.status = 'accepted' and (f.user_lo = p_user or f.user_hi = p_user)
                         and private.are_friends(m.user_id,
                               case when f.user_lo = p_user then f.user_hi else f.user_lo end)))
            )
          )
        )
      )
  )
$$;

-- Invite one friend. Any active member can invite; only their own friends; the invited person
-- then sees the jam and gets a push. Inviting again does nothing.
create or replace function public.invite_person(p_jam uuid, p_user uuid, p_instrument_id smallint default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); j public.jams; ev bigint; who text; ins text;
begin
  j := private.lock_jam(p_jam);
  if j.status not in ('forming', 'on') then raise exception 'not_open'; end if;
  if not private.is_active_member(p_jam, me) then raise exception 'not_in_jam'; end if;
  if not private.are_friends(me, p_user) then raise exception 'friends_only'; end if;
  if private.blocked_between(p_user, j.starter_id) then raise exception 'not_found'; end if;
  if private.is_active_member(p_jam, p_user) then raise exception 'already_in'; end if;
  if exists (select from public.jam_members where jam_id = p_jam and user_id = p_user and left_how = 'removed') then
    raise exception 'not_found';
  end if;
  insert into public.jam_invites (jam_id, user_id, invited_by, instrument_id)
  values (p_jam, p_user, me, p_instrument_id)
  on conflict (jam_id, user_id) do nothing;
  if found then
    ev := private.log(p_jam, 'invited', me, p_user, jsonb_build_object('instrument_id', p_instrument_id));
    select coalesce(nullif(name, ''), 'someone') into who from public.profiles where id = me;
    select name into ins from public.instruments where id = p_instrument_id;
    perform private.notify(p_user, 'invited', p_jam, ev,
      who || ' invited you to ' || j.what || coalesce(' on ' || ins, ''));
  end if;
end $$;
revoke all on function public.invite_person(uuid, uuid, smallint) from public, anon;
grant execute on function public.invite_person(uuid, uuid, smallint) to authenticated;

-- 3. Where a jam shows before it has a place --------------------------------------------------

-- The neighborhood for a location, without saving anything. The app calls this the first time
-- someone makes a jam (after the phone asks for location) and passes the id to create_jam.
create or replace function public.area_near(p_lat double precision, p_lng double precision) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', a.id, 'name', a.name)
  from public.areas a where a.id = private.nearest_area(p_lat, p_lng)
$$;
revoke all on function public.area_near(double precision, double precision) from public, anon;
grant execute on function public.area_near(double precision, double precision) to authenticated;

drop function public.create_jam(text, timestamptz, smallint, text, timestamptz, jsonb, boolean, boolean, boolean);
create function public.create_jam(
  p_what text, p_starts_at timestamptz, p_instrument_id smallint default null,
  p_words text default null, p_ends_at timestamptz default null, p_needs jsonb default '[]'::jsonb,
  p_open_to_everyone boolean default false, p_invite_open boolean default true,
  p_switch boolean default false, p_area_id smallint default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  area smallint; jam uuid; other uuid; ends timestamptz;
begin
  select coalesce(p_area_id, area_id) into area from public.profiles where id = me and name <> '';
  if not found then raise exception 'finish_profile'; end if;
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
revoke all on function public.create_jam(text, timestamptz, smallint, text, timestamptz, jsonb, boolean, boolean, boolean, smallint) from public, anon;
grant execute on function public.create_jam(text, timestamptz, smallint, text, timestamptz, jsonb, boolean, boolean, boolean, smallint) to authenticated;

-- 6. "join from a link?" yes by default.
alter table public.jams alter column invite_open set default true;

-- 4. Starter and place host can both remove someone -------------------------------------------
-- Nobody removes the starter or the place host (the host takes the place back instead).
create or replace function public.remove_from_jam(p_jam uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); j public.jams; host uuid;
begin
  j := private.lock_jam(p_jam);
  host := private.jam_place_owner(p_jam);
  if me is distinct from j.starter_id and me is distinct from host then raise exception 'starter_or_host_only'; end if;
  if p_user = j.starter_id or p_user = me or p_user is not distinct from host then raise exception 'cannot_remove'; end if;
  perform private.leave(p_jam, p_user, 'removed');
end $$;

-- 5. Every push can be muted ----------------------------------------------------------------
create or replace function private.must_arrive(p_kind text) returns boolean
language sql immutable set search_path = '' as $$
  select false
$$;
