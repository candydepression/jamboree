-- TEST PROJECT ONLY. Puts a fresh week of made-up jams on the map, made through the app's own
-- functions as the six made-up people from seed.sql. Jams fizzle and wrap on the real clock, so
-- run this again whenever the test map looks empty.
do $$
declare
  maya uuid := '00000000-0000-4000-c000-000000000001';
  jo   uuid := '00000000-0000-4000-c000-000000000002';
  ana  uuid := '00000000-0000-4000-c000-000000000003';
  dev  uuid := '00000000-0000-4000-c000-000000000004';
  lee  uuid := '00000000-0000-4000-c000-000000000005';
  rio  uuid := '00000000-0000-4000-c000-000000000006';
  -- midnight today in Seattle, so "+ 1 day 19 hours" is tomorrow at 7 pm there
  today timestamptz := date_trunc('day', now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles';
  soon timestamptz := date_trunc('hour', now()) + interval '2 hours';
  inst constant text := 'select id from public.instruments where name = %L';
  piano smallint; drums smallint; ubass smallint; sax smallint; guitar smallint; synth smallint; bass smallint; keys smallint;
  garage uuid; brick uuid; lawn uuid; j uuid;
begin
  execute format(inst, 'piano') into piano;   execute format(inst, 'drums') into drums;
  execute format(inst, 'upright bass') into ubass; execute format(inst, 'saxophone') into sax;
  execute format(inst, 'guitar') into guitar; execute format(inst, 'synth') into synth;
  execute format(inst, 'bass') into bass;     execute format(inst, 'keys') into keys;
  select id into garage from public.places where name = 'jo''s garage';
  select id into brick from public.places where name = 'the brick room';
  select id into lawn from public.places where name = 'the big lawn';

  -- tonight: maya's forming jam. ana is in on bass, it still needs drums.
  perform set_config('request.jwt.claim.sub', maya::text, true);
  j := public.create_jam('late standards', soon, piano, 'real book, all levels. coffee on.', null,
    jsonb_build_array(jsonb_build_object('instrument_id', ubass, 'spots', 1), jsonb_build_object('instrument_id', drums, 'spots', 1)),
    false, true, true);
  perform set_config('request.jwt.claim.sub', ana::text, true);
  perform public.join_jam(j, 'player', ubass, null, true);

  -- tonight: dev's jam at the brick room is on. lee is coming to listen.
  perform set_config('request.jwt.claim.sub', dev::text, true);
  j := public.create_jam('funk at the brick room', soon - interval '1 hour', sax,
    'house trio first set, then the stage is yours.', soon + interval '2 hours',
    jsonb_build_array(jsonb_build_object('instrument_id', guitar, 'spots', 2)), true, true, true);
  perform public.set_place(j, brick);
  perform public.go_on(j);
  perform set_config('request.jwt.claim.sub', lee::text, true);
  perform public.join_jam(j, 'listener', null, null, true);

  -- tomorrow: rio's noise night, open to everyone, no place yet.
  perform set_config('request.jwt.claim.sub', rio::text, true);
  perform public.create_jam('noise night', today + interval '1 day 21 hours', synth, 'loud, weird, friendly.', null,
    '[]'::jsonb, true, false, true);

  -- in two days: jo's sunday groove in the garage, needs bass and keys.
  perform set_config('request.jwt.claim.sub', jo::text, true);
  j := public.create_jam('sunday groove', today + interval '2 days 16 hours', drums, 'loose grooves, bring anything with a beat.', null,
    jsonb_build_array(jsonb_build_object('instrument_id', bass, 'spots', 1), jsonb_build_object('instrument_id', keys, 'spots', 1)),
    false, true, true);
  perform public.set_place(j, garage);

  -- in four days: lee's porch folk at the big lawn.
  perform set_config('request.jwt.claim.sub', lee::text, true);
  perform public.create_jam('folk on the lawn', today + interval '4 days 18 hours', guitar, 'acoustic only, sing-alongs welcome.', null,
    jsonb_build_array(jsonb_build_object('instrument_id', guitar, 'spots', 2)), false, true, true);

  perform set_config('request.jwt.claim.sub', '', true);
end $$;
