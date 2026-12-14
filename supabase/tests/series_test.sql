-- currant series tests (Dec 14 decisions), run against the seeded TEST database after
-- currant_test.sql. Same pattern: act as each made-up person, then raise an error carrying the
-- results, so every change is rolled back.
-- Expect: "SERIES TESTS: N passed, 0 failed".

do $$
declare
  maya uuid := '00000000-0000-4000-c000-000000000001';
  jo   uuid := '00000000-0000-4000-c000-000000000002';
  dev  uuid := '00000000-0000-4000-c000-000000000004';
  lee  uuid := '00000000-0000-4000-c000-000000000005';
  rio  uuid := '00000000-0000-4000-c000-000000000006';
  j1 uuid; j2 uuid; garage uuid; brick uuid; hall uuid; guitar smallint;
  s uuid; s2 uuid; d1 uuid; d2 uuid; d3 uuid; jx uuid; first_date date; st timestamptz;
  ser public.series; mark bigint; tok text; pv jsonb; pg jsonb;
  passed int := 0; failed text[] := '{}';
  n int; msg text; ds date[];
begin
  select id into j1 from public.jams where what = 'standards at maya''s?';
  select id into j2 from public.jams where what = 'funk at the brick room';
  select id into garage from public.places where name = 'jo''s garage';
  select id into brick from public.places where name = 'the brick room';
  select id into guitar from public.instruments where name = 'guitar';
  if j1 is null or j2 is null then raise exception 'seed missing: run supabase/seed.sql first'; end if;

  -- Dates of a rule (pure date maths) ---------------------------------------------------------
  ser := row(null, null, 'weekly', 2, 2, null, date '2027-01-05', 'America/Los_Angeles', time '19:00', null,
             'x', null, 1, null, false, true, null, null, 'tok', null, now(), now())::public.series;
  ds := array(select private.series_dates(ser, date '2027-01-01', date '2027-02-10'));
  if ds = array[date '2027-01-05', date '2027-01-19', date '2027-02-02'] then passed := passed + 1;
  else failed := array_append(failed, 'every other tuesday: ' || ds::text); end if;

  ser.freq := 'monthly'; ser.every := 1; ser.weekday := 5; ser.nth := 1; ser.anchor_on := date '2027-01-01';
  ds := array(select private.series_dates(ser, date '2027-01-01', date '2027-03-31'));
  if ds = array[date '2027-01-01', date '2027-02-05', date '2027-03-05'] then passed := passed + 1;
  else failed := array_append(failed, 'first friday of the month: ' || ds::text); end if;

  ser.nth := -1;
  ds := array(select private.series_dates(ser, date '2027-01-01', date '2027-03-31'));
  if ds = array[date '2027-01-29', date '2027-02-26', date '2027-03-26'] then passed := passed + 1;
  else failed := array_append(failed, 'last friday of the month: ' || ds::text); end if;

  if private.series_label(ser) = 'last friday of the month' then passed := passed + 1;
  else failed := array_append(failed, 'label: ' || private.series_label(ser)); end if;

  -- 7pm stays 7pm across the March clock change.
  if ((date '2027-03-09' + time '19:00') at time zone 'America/Los_Angeles' at time zone 'America/Los_Angeles')::time = '19:00'
     and ((date '2027-03-16' + time '19:00') at time zone 'America/Los_Angeles')
       - ((date '2027-03-09' + time '19:00') at time zone 'America/Los_Angeles') = interval '6 days 23 hours' then
    passed := passed + 1;
  else failed := array_append(failed, 'same wall-clock time across daylight saving'); end if;

  -- Make a series: a venue night ---------------------------------------------------------------
  update public.app_settings set value = '15' where key = 'series_lookahead_days';  -- two dates, for the tests

  perform set_config('request.jwt.claim.sub', lee::text, true); execute 'set local role authenticated';
  begin perform public.make_series(j2, 'weekly'); msg := 'no error'; exception when others then msg := sqlerrm; end;
  execute 'reset role';
  if msg = 'starter_only' then passed := passed + 1; else failed := array_append(failed, 'only the starter makes it repeat ('||msg||')'); end if;

  perform set_config('request.jwt.claim.sub', dev::text, true); execute 'set local role authenticated';
  s := public.make_series(j2, 'weekly');
  execute 'reset role';
  select occurs_on into first_date from public.jams where id = j2;
  select count(*) into n from public.jams where series_id = s;
  if n = 3 and first_date is not null then passed := passed + 1;
  else failed := array_append(failed, 'the jam is the first date and the next two appear ('||n||')'); end if;

  select id into d1 from public.jams where series_id = s and occurs_on = first_date + 7;
  select id into d2 from public.jams where series_id = s and occurs_on = first_date + 14;
  if (select status from public.jams where id = d1) = 'on' and (select place_id from public.jams where id = d1) = brick
     and (select starter_id from public.jams where id = d1) = dev
     and (select count(*) from public.jam_needs where jam_id = d1) = 1 then passed := passed + 1;
  else failed := array_append(failed, 'a venue date is on as soon as it appears, with the place and needs'); end if;

  if (select series_overrides from public.jams where id = d1) = '{}' then passed := passed + 1;
  else failed := array_append(failed, 'a new date has no per-date changes'); end if;

  if (select (starts_at at time zone 'America/Los_Angeles')::time from public.jams where id = d1)
     = (select (starts_at at time zone 'America/Los_Angeles')::time from public.jams where id = j2) then passed := passed + 1;
  else failed := array_append(failed, 'every date starts at the same local time'); end if;

  if private.fill_series(s) = 0 then passed := passed + 1;
  else failed := array_append(failed, 'filling again makes nothing new'); end if;

  update public.app_settings set value = '7' where key = 'series_lookahead_days';
  update public.jams set status = 'closed' where id = d2;  -- pretend it doesn't exist yet
  delete from public.jams where id = d2;
  perform private.fill_series(s);
  select count(*) into n from public.jams where series_id = s and occurs_on > first_date + 8;
  if n = 0 then passed := passed + 1; else failed := array_append(failed, 'dates appear only 7 days ahead'); end if;
  update public.app_settings set value = '15' where key = 'series_lookahead_days';
  perform private.fill_series(s);
  select id into d2 from public.jams where series_id = s and occurs_on = first_date + 14;

  perform set_config('request.jwt.claim.sub', dev::text, true); execute 'set local role authenticated';
  begin perform public.make_series(j2, 'weekly'); msg := 'no error'; exception when others then msg := sqlerrm; end;
  execute 'reset role';
  if msg = 'already_repeats' then passed := passed + 1; else failed := array_append(failed, 'a jam repeats only once ('||msg||')'); end if;

  -- What people see ---------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', rio::text, true); execute 'set local role authenticated';
  select count(*) into n from public.map_jams(14) where jam_id = d1 and repeats like 'every %day';
  pg := public.jam_page(d1);
  execute 'reset role';
  if n = 1 and pg -> 'series' ->> 'repeats' like 'every %day' and not (pg -> 'series' ->> 'you_manage')::boolean then
    passed := passed + 1;
  else failed := array_append(failed, 'map and jam page say "every <day>" to a stranger of a public series'); end if;

  perform set_config('request.jwt.claim.sub', rio::text, true); execute 'set local role authenticated';
  pg := public.series_page(s);
  execute 'reset role';
  if jsonb_array_length(pg -> 'dates') = 3 and pg ->> 'invite_token' is null and (pg ->> 'on_automatically')::boolean then
    passed := passed + 1;
  else failed := array_append(failed, 'series page shows the dates, not the organizer''s link'); end if;

  -- One link for the whole series opens the next date.
  select invite_token into tok from public.series where id = s;
  execute 'set local role anon';
  pv := public.invite_preview(tok);
  execute 'reset role';
  if (pv ->> 'jam_id')::uuid = j2 and pv ->> 'repeats' like 'every %day'
     and pv ->> 'token' = (select invite_token from public.jams where id = j2) then passed := passed + 1;
  else failed := array_append(failed, 'the series link opens the next date: ' || coalesce(pv::text, 'nothing')); end if;

  -- Edits -------------------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', lee::text, true); execute 'set local role authenticated';
  perform public.join_jam(d1, 'listener');
  perform public.join_jam(d2, 'listener');
  execute 'reset role';

  perform set_config('request.jwt.claim.sub', dev::text, true); execute 'set local role authenticated';
  perform public.edit_jam(d1, '{"what": "funk night: holiday edition"}');
  execute 'reset role';
  if (select series_overrides from public.jams where id = d1) = '{what}' then passed := passed + 1;
  else failed := array_append(failed, '"just this date" remembers what it changed'); end if;

  select max(id) into mark from public.push_outbox;
  perform set_config('request.jwt.claim.sub', dev::text, true); execute 'set local role authenticated';
  perform public.edit_series(s, first_date + 1, '{"what": "funk at the brick room, weekly", "local_time": "20:30"}');
  execute 'reset role';
  if (select what from public.jams where id = d1) = 'funk night: holiday edition'
     and (select what from public.jams where id = d2) = 'funk at the brick room, weekly'
     and (select (starts_at at time zone 'America/Los_Angeles')::time from public.jams where id = d1) = '20:30'
     and (select (starts_at at time zone 'America/Los_Angeles')::time from public.jams where id = d2) = '20:30'
     and (select what from public.jams where id = j2) = 'funk at the brick room' then passed := passed + 1;
  else failed := array_append(failed, '"this and every date after" keeps per-date changes and leaves earlier dates'); end if;

  select count(*) into n from public.push_outbox where id > mark and user_id = lee and kind = 'edited';
  if n = 1 then passed := passed + 1; else failed := array_append(failed, 'one push per person for a series-wide edit ('||n||')'); end if;

  perform set_config('request.jwt.claim.sub', lee::text, true); execute 'set local role authenticated';
  begin perform public.edit_series(s, first_date, '{"what": "mine now"}'); msg := 'no error'; exception when others then msg := sqlerrm; end;
  execute 'reset role';
  if msg = 'organizer_only' then passed := passed + 1; else failed := array_append(failed, 'only the organizer edits the series ('||msg||')'); end if;

  -- Listener cap per date.
  update public.jams set max_listeners = 1 where id = d2;
  perform set_config('request.jwt.claim.sub', rio::text, true); execute 'set local role authenticated';
  begin perform public.join_jam(d2, 'listener'); msg := 'no error'; exception when others then msg := sqlerrm; end;
  execute 'reset role';
  if msg = 'full' then passed := passed + 1; else failed := array_append(failed, 'a date''s own listener cap ('||msg||')'); end if;

  -- Skip and stop -----------------------------------------------------------------------------
  select max(id) into mark from public.push_outbox;
  perform set_config('request.jwt.claim.sub', dev::text, true); execute 'set local role authenticated';
  perform public.skip_date(s, first_date + 14);
  execute 'reset role';
  if (select status from public.jams where id = d2) = 'closed' and (select skipped from public.jams where id = d2)
     and exists (select from public.push_outbox where id > mark and user_id = lee and kind = 'closed' and body like 'no %. the next one is still on.')
     and private.fill_series(s) = 0 then passed := passed + 1;
  else failed := array_append(failed, 'skip a date: it closes, people in it hear, it never comes back'); end if;

  perform set_config('request.jwt.claim.sub', dev::text, true); execute 'set local role authenticated';
  perform public.skip_date(s, first_date + 28);
  begin perform public.skip_date(s, first_date + 3); msg := 'no error'; exception when others then msg := sqlerrm; end;
  execute 'reset role';
  update public.app_settings set value = '30' where key = 'series_lookahead_days';
  perform private.fill_series(s);
  if (select status from public.jams where series_id = s and occurs_on = first_date + 28) = 'closed'
     and (select status from public.jams where series_id = s and occurs_on = first_date + 21) = 'on'
     and msg = 'not_a_date' then passed := passed + 1;
  else failed := array_append(failed, 'skip a date that isn''t posted yet; only real dates ('||msg||')'); end if;

  select max(id) into mark from public.push_outbox;
  perform set_config('request.jwt.claim.sub', dev::text, true); execute 'set local role authenticated';
  perform public.end_series(s);
  execute 'reset role';
  if (select count(*) from public.jams where series_id = s and status in ('forming', 'on') and starts_at > now()) = 0
     and (select status from public.jams where id = j2) = 'closed'   -- not started yet, so it closes too
     and (select ended_at from public.series where id = s) is not null
     and private.fill_series(s) = 0
     and (select count(*) from public.push_outbox where id > mark and user_id = lee and kind = 'closed') = 1 then
    passed := passed + 1;
  else failed := array_append(failed, 'stop repeating: every date not started closes, one push per person'); end if;

  -- Someone else's place is not carried; homes are never public --------------------------------
  perform set_config('request.jwt.claim.sub', maya::text, true); execute 'set local role authenticated';
  perform public.set_place(j1, garage);
  s2 := public.make_series(j1, 'weekly', 2::smallint);
  execute 'reset role';
  if (select place_id from public.series where id = s2) is null
     and (select every from public.series where id = s2) = 2 then passed := passed + 1;
  else failed := array_append(failed, 'jo''s garage was offered for one date; the series doesn''t carry it'); end if;

  perform set_config('request.jwt.claim.sub', maya::text, true); execute 'set local role authenticated';
  begin perform public.edit_jam(j1, '{"open_to_everyone": true}'); msg := 'no error'; exception when others then msg := sqlerrm; end;
  execute 'reset role';
  if msg = 'home_not_public' then passed := passed + 1; else failed := array_append(failed, 'a jam at a home can''t be made public ('||msg||')'); end if;

  perform set_config('request.jwt.claim.sub', jo::text, true); execute 'set local role authenticated';
  jx := public.create_jam('garage open house', now() + interval '2 days', guitar, null, null, '[]'::jsonb, true, true);
  perform public.set_place(jx, garage);
  execute 'reset role';
  if not (select open_to_everyone from public.jams where id = jx) then passed := passed + 1;
  else failed := array_append(failed, 'a public jam moved to a home becomes friends-only'); end if;

  -- Places and accounts going away -------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', dev::text, true); execute 'set local role authenticated';
  hall := public.save_my_place('venue', 'test hall', '1 test st, seattle', 47.61, -122.33, null, null, null, '{}');
  jx := public.create_jam('hall night', now() + interval '3 days', guitar, null, null, '[]'::jsonb, true, true);
  perform public.set_place(jx, hall);
  perform public.go_on(jx);
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', lee::text, true); execute 'set local role authenticated';
  perform public.join_jam(jx, 'listener');
  execute 'reset role';
  select max(id) into mark from public.push_outbox;
  delete from public.places where id = hall;
  if (select status from public.jams where id = jx) = 'forming' and (select place_id from public.jams where id = jx) is null
     and exists (select from public.push_outbox where id > mark and user_id = lee and kind = 'place_pulled') then
    passed := passed + 1;
  else failed := array_append(failed, 'deleting a place in use pulls it properly, with a push'); end if;

  delete from public.profiles where id = maya;
  if (select ended_at from public.series where id = s2) is not null
     and (select count(*) from public.jams where series_id = s2 and status in ('forming', 'on')) = 0 then
    passed := passed + 1;
  else failed := array_append(failed, 'an organizer who deletes their account ends their series'); end if;

  raise exception 'SERIES TESTS: % passed, % failed%', passed, coalesce(array_length(failed, 1), 0),
    case when array_length(failed, 1) > 0 then ': ' || array_to_string(failed, '; ') else '' end;
end $$;
