-- Home's status line is people-first ("Jo and Ana are up for playing tonight"), so the map also
-- returns the first names of your friends who are in each jam. Same rows and rules as before.
drop function public.map_jams(int);
create function public.map_jams(p_days int default 7)
returns table (
  jam_id uuid, what text, status public.jam_status, starts_at timestamptz, end_at timestamptz,
  fizzles_at timestamptz, lat double precision, lng double precision, area text,
  players int, listeners int, needs jsonb, friend_in_it boolean, you_are_in boolean, has_place boolean,
  friends text[]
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
               order by m.joined_at)
  from public.jams j
  join public.areas a on a.id = j.area_id
  left join public.places p on p.id = j.place_id
  where j.status in ('forming', 'on')
    and j.end_at > now()
    and j.starts_at < now() + make_interval(days => greatest(1, least(p_days, 14)))
    and private.can_see_jam(j.id, auth.uid())
  order by j.starts_at
$$;
revoke all on function public.map_jams(int) from public, anon;
grant execute on function public.map_jams(int) to authenticated;
