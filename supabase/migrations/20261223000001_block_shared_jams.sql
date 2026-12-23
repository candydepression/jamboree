-- A block hides every jam either person is in (Sido, 2026-12-22, decision card).
-- Before: a block only counted against the jam's starter and its place owner, so if maya blocked
-- dev and maya was just playing in jo's jam, dev could still see it, join it and get the address.
-- Now:
--   * you can't see, join or be invited to a jam where someone you blocked (or who blocked you)
--     is an active member
--   * if you were both already in, you both stay, but neither sees the other in the lineup or
--     the chat, and chat pushes from them don't reach you

-- Is someone active in this jam blocked with p_user (either way)?
create function private.blocked_in_jam(p_jam uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.jam_members m
    where m.jam_id = p_jam and m.left_at is null and m.user_id <> p_user
      and private.blocked_between(m.user_id, p_user))
$$;

-- Seeing a jam from outside: same rules as before, plus no block with anyone active in it.
-- People already in it keep seeing it (they stay, see above).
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

-- Joining by any path (join, invite link, offering a place, a series date) and being invited:
-- refused when someone active in the jam is blocked with you. Same answer as a jam you can't see.
create function private.refuse_blocked_in_jam() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.blocked_in_jam(new.jam_id, new.user_id) then raise exception 'not_found'; end if;
  return new;
end $$;

create trigger jam_members_no_block before insert on public.jam_members
  for each row execute function private.refuse_blocked_in_jam();
create trigger jam_invites_no_block before insert on public.jam_invites
  for each row execute function private.refuse_blocked_in_jam();

-- Already both in: the lineup and the chat leave the other person out.
drop policy "lineups on jams you can see" on public.jam_members;
create policy "lineups on jams you can see" on public.jam_members
  for select to authenticated using (
    private.can_see_jam(jam_id, (select auth.uid()))
    and not private.blocked_between(user_id, (select auth.uid())));

drop policy "people in the jam read the chat" on public.messages;
create policy "people in the jam read the chat" on public.messages
  for select to authenticated using (
    private.is_active_member(jam_id, (select auth.uid()))
    and not private.blocked_between(sender_id, (select auth.uid())));

-- Chat pushes skip anyone blocked with the sender.
create or replace function private.on_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare u uuid; who text; what text;
begin
  select name into who from public.profiles where id = new.sender_id;
  select j.what into what from public.jams j where j.id = new.jam_id;
  for u in select private.everyone_in(new.jam_id, new.sender_id) loop
    if not private.blocked_between(u, new.sender_id) then
      perform private.notify(u, 'chat', new.jam_id, null, coalesce(who, 'someone') || ' in ' || what || ': ' || left(new.body, 80));
    end if;
  end loop;
  return null;
end $$;

revoke all on function private.blocked_in_jam(uuid, uuid) from public;
grant execute on function private.blocked_in_jam(uuid, uuid) to authenticated;

-- The jam page the app uses builds its lineup inside a security-definer function, so the
-- table policy above doesn't reach it: leave blocked people out of 'lineup' here too.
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
  return out || jsonb_build_object('series', case when s.id is null then null else jsonb_build_object(
    'id', s.id, 'repeats', private.series_label(s), 'ended', s.ended_at is not null,
    'you_manage', private.can_manage_series(s.id, private.me())) end);
end $$;
