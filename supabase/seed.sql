-- Made-up people, places and jams for the TEST project only. Never run this on the live project.
-- Every name, place and address is invented. Phone numbers are 555-01xx, which are reserved for
-- fiction. To sign in as one of them in the test app, add the number to Supabase's test phone
-- numbers (Authentication > Sign In / Providers > Phone) with a fixed code.
--
-- Built through the same functions the app uses, so it also exercises the rules.

do $$
declare
  maya uuid := '00000000-0000-4000-c000-000000000001';
  jo   uuid := '00000000-0000-4000-c000-000000000002';
  ana  uuid := '00000000-0000-4000-c000-000000000003';
  dev  uuid := '00000000-0000-4000-c000-000000000004';
  lee  uuid := '00000000-0000-4000-c000-000000000005';
  rio  uuid := '00000000-0000-4000-c000-000000000006';
  garage uuid; brick uuid; lawn uuid;
  j1 uuid; j2 uuid; j3 uuid;
  -- the next half hour, plus some hours
  base timestamptz := date_trunc('hour', now()) + interval '1 hour';
  inst constant text := 'select id from public.instruments where name = %L';
  piano smallint; drums smallint; ubass smallint; sax smallint; guitar smallint; synth smallint; bass smallint;
begin
  execute format(inst, 'piano') into piano;   execute format(inst, 'drums') into drums;
  execute format(inst, 'upright bass') into ubass; execute format(inst, 'saxophone') into sax;
  execute format(inst, 'guitar') into guitar; execute format(inst, 'synth') into synth;
  execute format(inst, 'bass') into bass;

  insert into auth.users (id, aud, role, phone, phone_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  select u.id, 'authenticated', 'authenticated', u.phone, now(),
         '{"provider":"phone","providers":["phone"]}', jsonb_build_object('name', u.name), now(), now()
  from (values
    (maya, '15550100001', 'Maya R.'), (jo, '15550100002', 'Jo'), (ana, '15550100003', 'Ana T.'),
    (dev, '15550100004', 'Dev P.'), (lee, '15550100005', 'Lee W.'), (rio, '15550100006', 'Rio Static')
  ) as u (id, phone, name);

  update public.profiles p set area_id = (select id from public.areas a where a.name = x.area), bio = x.bio
  from (values
    (maya, 'capitol hill', 'piano. standards in my living room, bring a tune.'),
    (jo,   'georgetown',   'drums. garage door open most weekends.'),
    (ana,  'ballard',      'upright bass, three years in.'),
    (dev,  'fremont',      'sax. i help run the brick room.'),
    (lee,  'wallingford',  'guitar, mostly here to listen.'),
    (rio,  'central district', 'synths, pedals, noise.')
  ) as x (id, area, bio) where p.id = x.id;

  insert into public.profile_instruments (user_id, instrument_id, is_main) values
    (maya, piano, true), (jo, drums, true), (ana, ubass, true), (ana, bass, false),
    (dev, sax, true), (lee, guitar, true), (rio, synth, true);
  update public.profile_private set birth_year = x.y
    from (values (maya, 1988), (jo, 1995), (ana, 2001), (dev, 1979), (lee, 2006), (rio, 1992)) as x (id, y)
    where user_id = x.id;

  -- Friends: maya-jo, maya-ana, jo-dev, ana-lee. rio has asked maya (not accepted yet).
  insert into public.friendships (user_lo, user_hi, requested_by, status, accepted_at)
  select least(a, b), greatest(a, b), a, 'accepted', now()
  from (values (maya, jo), (maya, ana), (jo, dev), (ana, lee)) as f (a, b);
  insert into public.friendships (user_lo, user_hi, requested_by) values (least(rio, maya), greatest(rio, maya), rio);

  -- Places (through the app's functions, as each owner) --------------------------------------
  perform set_config('request.jwt.claim.sub', jo::text, true);
  garage := public.save_my_place('home', 'jo''s garage', '300 example way s, seattle', 47.5482, -122.3207,
    6::smallint, 4::smallint, null, '{"shoes": "keep them on", "parking": "street, easy after 7", "gear": "drum kit, bass amp", "noise": "until 11"}');
  perform set_config('request.jwt.claim.sub', dev::text, true);
  brick := public.save_my_place('venue', 'the brick room', '200 sample st nw, seattle', 47.6687, -122.3847,
    14::smallint, 30::smallint, 45::smallint, '{"gear": "backline: drums, bass amp, keys", "age": "21+ at the bar"}');
  perform set_config('request.jwt.claim.sub', lee::text, true);
  lawn := public.add_public_spot('the big lawn', 'near the north lawn, seattle', 47.6456, -122.3344);

  -- 1. maya's jam: forming, needs bass and drums, ana is in, jo offered the garage.
  perform set_config('request.jwt.claim.sub', maya::text, true);
  j1 := public.create_jam('standards at maya''s?', base + interval '3 hours', piano,
    'real book, all levels. coffee on.', null,
    jsonb_build_array(jsonb_build_object('instrument_id', ubass, 'spots', 1), jsonb_build_object('instrument_id', drums, 'spots', 1)),
    false, true);
  perform set_config('request.jwt.claim.sub', ana::text, true);
  perform public.join_jam(j1, 'player', ubass);
  perform set_config('request.jwt.claim.sub', jo::text, true);
  perform public.offer_place(j1, garage, 'player', drums);

  -- 2. dev's jam at the brick room: on. lee is coming to listen.
  perform set_config('request.jwt.claim.sub', dev::text, true);
  j2 := public.create_jam('funk at the brick room', base + interval '1 hour', sax,
    'house trio first set, then the stage is yours.', base + interval '4 hours',
    jsonb_build_array(jsonb_build_object('instrument_id', guitar, 'spots', 2)), true, true);
  perform public.set_place(j2, brick);
  perform public.go_on(j2);
  perform set_config('request.jwt.claim.sub', lee::text, true);
  perform public.join_jam(j2, 'listener');

  -- 3. rio's jam: opened to everyone, in three days, no place yet.
  perform set_config('request.jwt.claim.sub', rio::text, true);
  j3 := public.create_jam('noise night', base + interval '3 days', synth, 'loud, weird, friendly.', null,
    '[]'::jsonb, true, false);

  perform set_config('request.jwt.claim.sub', '', true);
end $$;
