-- currant: who can see and change what (row level security), plus the small helpers the rules use.
-- Rule of thumb: people read through these rules; they change jams only through the functions in
-- 20261204000004, which check the rules of the game (one jam at a time, no place no "on", ...).

-- Helpers ------------------------------------------------------------------------------------

create function private.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.friendships f
    where f.status = 'accepted' and f.user_lo = least(a, b) and f.user_hi = greatest(a, b)
  )
$$;

create function private.blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.blocks k
    where (k.blocker_id = a and k.blocked_id = b) or (k.blocker_id = b and k.blocked_id = a)
  )
$$;

create function private.is_active_member(p_jam uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.jam_members m
    where m.jam_id = p_jam and m.user_id = p_user and m.left_at is null
  )
$$;

-- Who owns the place set for this jam (null for a public spot or no place).
create function private.jam_place_owner(p_jam uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select p.owner_id from public.jams j join public.places p on p.id = j.place_id where j.id = p_jam
$$;

-- Can this person see this jam?
--   * anyone who is or was in it (unless they were removed)
--   * while it's forming or on: everyone if it's opened, friends of anyone in it (players and
--     listeners), and owners of places offered to it
--   * never across a block with the starter or the place owner, never after being removed
create function private.can_see_jam(p_jam uuid, p_user uuid) returns boolean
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
            or exists (
              select from public.jam_members m
              where m.jam_id = j.id and m.left_at is null and private.are_friends(m.user_id, p_user))
            or exists (
              select from public.place_offers o join public.places p on p.id = o.place_id
              where o.jam_id = j.id and o.status in ('offered', 'picked') and p.owner_id = p_user)
          )
        )
      )
  )
$$;

-- Can this person see this place's name, kind, rough area and house rules?
create function private.can_see_place(p_place uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.places p
    where p.id = p_place and (
      p.owner_id = p_user
      or (p.kind <> 'home' and not coalesce(private.blocked_between(p_user, p.owner_id), false))
      or exists (
        select from public.place_offers o
        where o.place_id = p.id and o.status in ('offered', 'picked')
          and private.can_see_jam(o.jam_id, p_user))
      or exists (select from public.jams j where j.place_id = p.id and private.can_see_jam(j.id, p_user))
    )
  )
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.are_friends(uuid, uuid), private.blocked_between(uuid, uuid),
  private.is_active_member(uuid, uuid), private.jam_place_owner(uuid),
  private.can_see_jam(uuid, uuid), private.can_see_place(uuid, uuid) to authenticated;

-- Turn the rules on everywhere -----------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array[
    'areas','profiles','profile_private','profile_instruments','profile_genres','friendships','blocks',
    'places','place_addresses','jams','jam_needs','jam_members','place_offers','jam_events','messages',
    'push_tokens','push_prefs','push_outbox','reports','feedback'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
-- instruments and genres already have RLS on, readable by everyone.

-- Tables only the database itself writes: no direct writes from the app at all.
revoke insert, update, delete on public.areas, public.friendships, public.jams, public.jam_needs,
  public.jam_members, public.place_offers, public.jam_events, public.push_outbox, public.reports
  from anon, authenticated;
revoke all on public.push_outbox from anon, authenticated;

-- People ------------------------------------------------------------------------------------

create policy "everyone reads neighborhoods" on public.areas for select to anon, authenticated using (true);

create policy "signed-in people see profiles, except across a block" on public.profiles
  for select to authenticated
  using (not private.blocked_between(id, (select auth.uid())));
create policy "you edit your own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "only you see your private details" on public.profile_private
  for select to authenticated using (user_id = (select auth.uid()));
create policy "only you change your private details" on public.profile_private
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "signed-in people see what people play" on public.profile_instruments
  for select to authenticated using (true);
create policy "you add what you play" on public.profile_instruments
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "you change what you play" on public.profile_instruments
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "you remove what you play" on public.profile_instruments
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "signed-in people see genres people play" on public.profile_genres
  for select to authenticated using (true);
create policy "you add your genres" on public.profile_genres
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "you remove your genres" on public.profile_genres
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "you see your own friendships and requests" on public.friendships
  for select to authenticated
  using ((select auth.uid()) in (user_lo, user_hi));

create policy "you see who you blocked" on public.blocks
  for select to authenticated using (blocker_id = (select auth.uid()));
create policy "you block someone" on public.blocks
  for insert to authenticated with check (blocker_id = (select auth.uid()));
create policy "you unblock someone" on public.blocks
  for delete to authenticated using (blocker_id = (select auth.uid()));

-- Places ------------------------------------------------------------------------------------

create policy "places you're allowed to see" on public.places
  for select to authenticated using (private.can_see_place(id, (select auth.uid())));
create policy "you add your own place" on public.places
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and kind <> 'public_spot');
create policy "you change your own place" on public.places
  for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and kind <> 'public_spot');
create policy "you remove your own place" on public.places
  for delete to authenticated using (owner_id = (select auth.uid()));

-- The address table: owner only. Everyone else uses public.get_address().
create policy "only the owner reads the address" on public.place_addresses
  for select to authenticated
  using (exists (select from public.places p where p.id = place_id and p.owner_id = (select auth.uid())));
create policy "only the owner sets the address" on public.place_addresses
  for insert to authenticated
  with check (exists (select from public.places p where p.id = place_id and p.owner_id = (select auth.uid())));
create policy "only the owner changes the address" on public.place_addresses
  for update to authenticated
  using (exists (select from public.places p where p.id = place_id and p.owner_id = (select auth.uid())));

-- Jams --------------------------------------------------------------------------------------

create policy "jams you're allowed to see" on public.jams
  for select to authenticated using (private.can_see_jam(id, (select auth.uid())));
create policy "needs on jams you can see" on public.jam_needs
  for select to authenticated using (private.can_see_jam(jam_id, (select auth.uid())));
create policy "lineups on jams you can see" on public.jam_members
  for select to authenticated using (private.can_see_jam(jam_id, (select auth.uid())));
create policy "offers on jams you can see" on public.place_offers
  for select to authenticated using (private.can_see_jam(jam_id, (select auth.uid())));
create policy "history for people who are in it" on public.jam_events
  for select to authenticated
  using (private.is_active_member(jam_id, (select auth.uid())) or subject_id = (select auth.uid()));

-- Chat: people in the jam, while it's forming or on, and for about a day after it ends.
create policy "people in the jam read the chat" on public.messages
  for select to authenticated using (private.is_active_member(jam_id, (select auth.uid())));
create policy "people in the jam post in the chat" on public.messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and private.is_active_member(jam_id, (select auth.uid()))
    and exists (select from public.jams j where j.id = jam_id
                and (j.ended_at is null or j.ended_at > now() - interval '24 hours'))
  );

-- Pushes ------------------------------------------------------------------------------------

create policy "your devices" on public.push_tokens
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "your push settings" on public.push_prefs
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Safety and feedback: write-only for people; Sido reads them in the dashboard.

create policy "you see reports you sent" on public.reports
  for select to authenticated using (reporter_id = (select auth.uid()));
create policy "you see feedback you sent" on public.feedback
  for select to authenticated using (user_id = (select auth.uid()));
create policy "you send feedback" on public.feedback
  for insert to authenticated with check (user_id = (select auth.uid()));
revoke update, delete on public.feedback from anon, authenticated;
