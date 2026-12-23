-- currant rule tests, run against the seeded TEST database (supabase/seed.sql).
-- Acts as each made-up person in turn (the same role and sign-in claim the API sets), then raises
-- an error carrying the results, so every change it made is rolled back.
-- Expect: "CURRANT TESTS: N passed, 0 failed".

do $$
declare
  maya uuid := '00000000-0000-4000-c000-000000000001';
  jo   uuid := '00000000-0000-4000-c000-000000000002';
  ana  uuid := '00000000-0000-4000-c000-000000000003';
  dev  uuid := '00000000-0000-4000-c000-000000000004';
  lee  uuid := '00000000-0000-4000-c000-000000000005';
  rio  uuid := '00000000-0000-4000-c000-000000000006';
  j1 uuid; j2 uuid; j3 uuid; garage uuid; brick uuid; tok text;
  guitar smallint; synth smallint;
  passed int := 0; failed text[] := '{}';
  n int; msg text; ok boolean; j jsonb; j4 uuid; j5 uuid; wall smallint;
begin
  select id into j1 from public.jams where what = 'standards at maya''s?';
  select id into j2 from public.jams where what = 'funk at the brick room';
  select id into j3 from public.jams where what = 'noise night';
  select id into garage from public.places where name = 'jo''s garage';
  select id into brick from public.places where name = 'the brick room';
  select invite_token into tok from public.jams where id = j1;
  select id into guitar from public.instruments where name = 'guitar';
  select id into synth from public.instruments where name = 'synth';
  if j1 is null or j2 is null or j3 is null then raise exception 'seed missing: run supabase/seed.sql first'; end if;

  -- Who sees what ---------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', lee::text, true); execute 'set local role authenticated';
  select count(*) into n from public.jams where id = j1;
  execute 'reset role';
  if n = 1 then passed := passed + 1; else failed := array_append(failed, 'friend of a player sees the jam'); end if;

  perform set_config('request.jwt.claim.sub', rio::text, true); execute 'set local role authenticated';
  select count(*) into n from public.jams where id = j1;
  execute 'reset role';
  if n = 0 then passed := passed + 1; else failed := array_append(failed, 'stranger does not see a friends-only jam'); end if;

  perform set_config('request.jwt.claim.sub', dev::text, true); execute 'set local role authenticated';
  select count(*) into n from public.jams where id = j1;
  execute 'reset role';
  if n = 1 then passed := passed + 1; else failed := array_append(failed, 'friend of the place offerer sees the jam'); end if;

  perform set_config('request.jwt.claim.sub', rio::text, true); execute 'set local role authenticated';
  select count(*) into n from public.map_jams() where jam_id = j2;
  execute 'reset role';
  if n = 1 then passed := passed + 1; else failed := array_append(failed, 'jam opened to everyone is on the map for strangers'); end if;

  perform set_config('request.jwt.claim.sub', rio::text, true); execute 'set local role authenticated';
  select public.hidden_jam_count() into n;
  execute 'reset role';
  if n = 1 then passed := passed + 1; else failed := array_append(failed, 'hidden jam count for the empty map ('||n||')'); end if;

  -- Dec 11 decisions -------------------------------------------------------------------------
  select id into wall from public.areas where name = 'wallingford';
  perform set_config('request.jwt.claim.sub', lee::text, true); execute 'set local role authenticated';
  j4 := public.create_jam('lee''s porch thing', now() + interval '20 days', guitar, null, null,
          '[]'::jsonb, false, true, false, wall);
  execute 'reset role';
  if (select invite_open from public.jams where id = j4) then passed := passed + 1;
  else failed := array_append(failed, '"join from a link" is yes by default'); end if;

  perform set_config('request.jwt.claim.sub', maya::text, true); execute 'set local role authenticated';
  select count(*) into n from public.jams where id = j4;
  execute 'reset role';
  if n = 1 then passed := passed + 1; else failed := array_append(failed, 'friend of a friend sees the jam'); end if;

  perform set_config('request.jwt.claim.sub', dev::text, true); execute 'set local role authenticated';
  select count(*) into n from public.jams where id = j4;
  execute 'reset role';
  if n = 0 then passed := passed + 1; else failed := array_append(failed, 'three steps away does not see the jam'); end if;

  perform set_config('request.jwt.claim.sub', lee::text, true); execute 'set local role authenticated';
  perform public.invite_person(j4, ana, guitar);
  begin perform public.invite_person(j4, rio); msg := 'no error'; exception when others then msg := sqlerrm; end;
  execute 'reset role';
  select count(*) into n from public.push_outbox where user_id = ana and kind = 'invited' and body = 'Lee W. invited you to lee''s porch thing on guitar';
  if n = 1 and msg = 'friends_only' then passed := passed + 1;
  else failed := array_append(failed, 'invite a friend: push sent, strangers can''t be invited ('||msg||')'); end if;

  perform set_config('request.jwt.claim.sub', maya::text, true); execute 'set local role authenticated';
  perform public.join_jam(j4, 'player', synth);
  insert into public.push_prefs (user_id, kind, mode) values (maya, 'removed', 'off');
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', lee::text, true); execute 'set local role authenticated';
  perform public.remove_from_jam(j4, maya);
  execute 'reset role';
  select count(*) into n from public.push_outbox where user_id = maya and kind = 'removed';
  if (select left_how from public.jam_members where jam_id = j4 and user_id = maya) = 'removed' and n = 0 then
    passed := passed + 1;
  else failed := array_append(failed, 'starter removes someone; a muted push stays muted'); end if;

  perform set_config('request.jwt.claim.sub', ana::text, true); execute 'set local role authenticated';
  begin perform public.remove_from_jam(j4, lee); msg := 'no error'; exception when others then msg := sqlerrm; end;
  execute 'reset role';
  if msg = 'starter_or_host_only' then passed := passed + 1;
  else failed := array_append(failed, 'only the starter or host can remove ('||msg||')'); end if;

  -- Addresses -------------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', lee::text, true); execute 'set local role authenticated';
  select count(*) into n from public.get_address(j2);
  execute 'reset role';
  if n = 1 then passed := passed + 1; else failed := array_append(failed, 'listener in an on jam gets the address'); end if;

  perform set_config('request.jwt.claim.sub', maya::text, true); execute 'set local role authenticated';
  select count(*) into n from public.get_address(j2);
  execute 'reset role';
  if n = 0 then passed := passed + 1; else failed := array_append(failed, 'someone not in the jam gets no address'); end if;

  perform set_config('request.jwt.claim.sub', jo::text, true); execute 'set local role authenticated';
  select count(*) into n from public.place_addresses;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', lee::text, true); execute 'set local role authenticated';
  select n * 10 + count(*) into n from public.place_addresses;  -- lee added a public spot but owns no place
  execute 'reset role';
  if n = 10 then passed := passed + 1; else failed := array_append(failed, 'address table shows only your own places ('||n||')'); end if;

  perform set_config('request.jwt.claim.sub', lee::text, true); execute 'set local role authenticated';
  select count(*) into n from public.places where id = garage;
  execute 'reset role';
  if n = 1 then passed := passed + 1; else failed := array_append(failed, 'a home offered to a jam you can see is visible (name, rough area)'); end if;

  perform set_config('request.jwt.claim.sub', rio::text, true); execute 'set local role authenticated';
  select count(*) into n from public.places where id = garage;
  execute 'reset role';
  if n = 0 then passed := passed + 1; else failed := array_append(failed, 'a home is hidden from strangers'); end if;

  select public.invite_preview(tok) into j;
  if j ? 'what' and not (j::text ~* 'address|example way') then passed := passed + 1;
  else failed := array_append(failed, 'invite preview never shows the address'); end if;

  -- The app can't write jams directly -------------------------------------------------------
  perform set_config('request.jwt.claim.sub', maya::text, true); execute 'set local role authenticated';
  begin
    update public.jams set status = 'on' where id = j1; msg := 'no error';
  exception when others then msg := sqlerrm; end;
  execute 'reset role';
  if msg like '%permission denied%' then passed := passed + 1; else failed := array_append(failed, 'direct jam writes are refused ('||msg||')'); end if;

  -- Joining ---------------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', lee::text, true); execute 'set local role authenticated';
  begin perform public.join_jam(j1, 'listener'); msg := 'no error'; exception when others then msg := sqlerrm; end;
  execute 'reset role';
  if msg = 'not_on_yet' then passed := passed + 1; else failed := array_append(failed, 'listeners can''t join a forming jam ('||msg||')'); end if;

  perform set_config('request.jwt.claim.sub', lee::text, true); execute 'set local role authenticated';
  begin perform public.join_jam(j1, 'player', guitar); msg := 'no error'; exception when others then msg := sqlerrm; end;
  execute 'reset role';
  if msg = 'busy:' || j2 then passed := passed + 1; else failed := array_append(failed, 'one jam at a time: overlapping join asks to switch ('||msg||')'); end if;

  perform set_config('request.jwt.claim.sub', lee::text, true); execute 'set local role authenticated';
  perform public.join_jam(j1, 'player', guitar, null, true);
  execute 'reset role';
  select count(*) into n from public.jam_members where user_id = lee and left_at is null and jam_id <> j4;
  if n = 1 and private.is_active_member(j1, lee) then passed := passed + 1;
  else failed := array_append(failed, 'switching leaves the other jam'); end if;

  perform set_config('request.jwt.claim.sub', rio::text, true); execute 'set local role authenticated';
  begin perform public.join_jam(j1, 'player', synth); msg := 'no error'; exception when others then msg := sqlerrm; end;
  execute 'reset role';
  if msg = 'not_found' then passed := passed + 1; else failed := array_append(failed, 'stranger without the link can''t join ('||msg||')'); end if;

  perform set_config('request.jwt.claim.sub', rio::text, true); execute 'set local role authenticated';
  begin perform public.join_jam(j1, 'player', synth, tok, true); msg := 'ok'; exception when others then msg := sqlerrm; end;
  execute 'reset role';
  if msg = 'ok' then passed := passed + 1; else failed := array_append(failed, 'invite link lets a stranger join ('||msg||')'); end if;

  -- Place and "we're on" --------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', maya::text, true); execute 'set local role authenticated';
  begin perform public.go_on(j1); msg := 'no error'; exception when others then msg := sqlerrm; end;
  execute 'reset role';
  if msg = 'no_place' then passed := passed + 1; else failed := array_append(failed, 'no place, no "on" ('||msg||')'); end if;

  perform set_config('request.jwt.claim.sub', ana::text, true); execute 'set local role authenticated';
  begin perform public.set_place(j1, garage); msg := 'no error'; exception when others then msg := sqlerrm; end;
  execute 'reset role';
  if msg = 'starter_only' then passed := passed + 1; else failed := array_append(failed, 'only the starter sets the place ('||msg||')'); end if;

  perform set_config('request.jwt.claim.sub', maya::text, true); execute 'set local role authenticated';
  perform public.set_place(j1, garage);
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', ana::text, true); execute 'set local role authenticated';
  select count(*) into n from public.get_address(j1);
  execute 'reset role';
  if n = 0 then passed := passed + 1; else failed := array_append(failed, 'address stays locked until "we''re on"'); end if;

  perform set_config('request.jwt.claim.sub', maya::text, true); execute 'set local role authenticated';
  perform public.go_on(j1);
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', ana::text, true); execute 'set local role authenticated';
  select count(*) into n from public.get_address(j1);
  execute 'reset role';
  if n = 1 then passed := passed + 1; else failed := array_append(failed, 'address unlocks once on'); end if;

  select count(*) into n from public.push_outbox where user_id = ana and kind = 'on';
  if n = 1 then passed := passed + 1; else failed := array_append(failed, 'everyone in gets the "we''re on" push'); end if;

  perform set_config('request.jwt.claim.sub', jo::text, true); execute 'set local role authenticated';
  perform public.take_back_place(j1, garage);
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', ana::text, true); execute 'set local role authenticated';
  select count(*) into n from public.get_address(j1);
  execute 'reset role';
  if n = 0 and (select status from public.jams where id = j1) = 'forming' then passed := passed + 1;
  else failed := array_append(failed, 'pulled place: back to forming, address locked again'); end if;

  select count(*) into n from public.push_outbox where user_id = ana and kind = 'place_pulled' and body like 'don''t go to jo''s garage%';
  if n = 1 then passed := passed + 1; else failed := array_append(failed, 'pulled place push says "don''t go" plainly'); end if;

  -- Removing --------------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', maya::text, true); execute 'set local role authenticated';
  perform public.remove_from_jam(j1, rio);
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', rio::text, true); execute 'set local role authenticated';
  begin perform public.join_jam(j1, 'player', synth, tok); msg := 'no error'; exception when others then msg := sqlerrm; end;
  j := public.jam_page(j1);
  execute 'reset role';
  if msg = 'not_found' and (j ->> 'removed')::boolean then passed := passed + 1;
  else failed := array_append(failed, 'removed person is out for good and only sees "no longer in" ('||msg||')'); end if;

  perform set_config('request.jwt.claim.sub', rio::text, true); execute 'set local role authenticated';
  begin insert into public.messages (jam_id, sender_id, body) values (j1, rio, 'hi'); msg := 'no error';
  exception when others then msg := sqlerrm; end;
  execute 'reset role';
  if msg like '%row-level security%' then passed := passed + 1; else failed := array_append(failed, 'only people in the jam can chat ('||msg||')'); end if;

  -- Chat and push settings ------------------------------------------------------------------
  insert into public.push_prefs (user_id, kind, mode) values (ana, 'chat', 'off'), (ana, 'closed', 'off');
  perform set_config('request.jwt.claim.sub', lee::text, true); execute 'set local role authenticated';
  insert into public.messages (jam_id, sender_id, body) values (j1, lee, 'bringing my acoustic');
  execute 'reset role';
  select count(*) into n from public.push_outbox where kind = 'chat' and jam_id = j1;
  if n = 2 and not exists (select from public.push_outbox where kind = 'chat' and user_id = ana) then passed := passed + 1;
  else failed := array_append(failed, 'chat pushes respect "off" ('||n||')'); end if;

  -- Editing ---------------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', maya::text, true); execute 'set local role authenticated';
  perform public.edit_jam(j1, jsonb_build_object('starts_at', (select starts_at + interval '1 hour' from public.jams where id = j1)));
  execute 'reset role';
  select count(*) into n from public.push_outbox where kind = 'edited' and user_id = lee and body like '%time moved%';
  if n = 1 then passed := passed + 1; else failed := array_append(failed, 'edit push names the change'); end if;

  -- The clock -------------------------------------------------------------------------------
  update public.jams set starts_at = now() - interval '20 minutes' where id = j1;
  perform private.tick();
  select count(*) into n from public.push_outbox where kind = 'fizzle_heads_up' and user_id = maya;
  if n = 1 then passed := passed + 1; else failed := array_append(failed, 'heads-up 15 min before fizzling'); end if;

  perform set_config('request.jwt.claim.sub', maya::text, true); execute 'set local role authenticated';
  perform public.give_more_time(j1);
  execute 'reset role';
  perform private.tick();
  if (select status from public.jams where id = j1) = 'forming' then passed := passed + 1;
  else failed := array_append(failed, '"give it more time" holds off the fizzle'); end if;

  update public.jams set starts_at = now() - interval '61 minutes' where id = j1;
  perform private.tick();
  if (select status from public.jams where id = j1) = 'fizzled'
     and exists (select from public.push_outbox where kind = 'fizzled' and user_id = lee) then passed := passed + 1;
  else failed := array_append(failed, 'fizzles 30 min after start (+ more time) and tells everyone'); end if;

  update public.jams set starts_at = now() - interval '3 hours', ends_at = now() - interval '1 minute' where id = j2;
  perform private.tick();
  if (select still_going_asked_at from public.jams where id = j2) is not null
     and exists (select from public.push_outbox where kind = 'still_going_asked' and user_id = dev) then passed := passed + 1;
  else failed := array_append(failed, '"still going?" at end time'); end if;

  update public.jams set still_going_asked_at = now() - interval '31 minutes' where id = j2;
  perform private.tick();
  if (select status from public.jams where id = j2) = 'wrapped' then passed := passed + 1;
  else failed := array_append(failed, 'wraps 30 min after "still going?" with no answer'); end if;

  -- Blocks, friends, privacy ----------------------------------------------------------------
  insert into public.blocks (blocker_id, blocked_id) values (rio, dev);
  perform set_config('request.jwt.claim.sub', dev::text, true); execute 'set local role authenticated';
  select count(*) into n from public.jams where id = j3;
  execute 'reset role';
  if n = 0 then passed := passed + 1; else failed := array_append(failed, 'a block hides even an open jam'); end if;

  -- A block counts against anyone active in the jam, not only its starter (Sido, 2026-12-22).
  begin
    perform set_config('request.jwt.claim.sub', ana::text, true); execute 'set local role authenticated';
    msg := 'ana makes the jam';
    j5 := public.create_jam('shared block test', now() + interval '10 days', guitar, null, null, '[]'::jsonb, true, true, false, wall);
    perform set_config('request.jwt.claim.sub', jo::text, true);
    msg := 'jo joins';
    perform public.join_jam(j5, 'player', synth);
    perform set_config('request.jwt.claim.sub', lee::text, true);
    msg := 'lee joins';
    perform public.join_jam(j5, 'player', guitar);
    execute 'reset role';
    msg := 'blocks';
    insert into public.blocks (blocker_id, blocked_id) values (jo, maya), (lee, jo);
  exception when others then
    execute 'reset role';
    failed := array_append(failed, 'shared block setup, ' || msg || ': ' || sqlerrm);
  end;

  perform set_config('request.jwt.claim.sub', maya::text, true); execute 'set local role authenticated';
  select count(*) into n from public.jams where id = j5;
  begin perform public.join_jam(j5, 'player', guitar); msg := 'no error'; exception when others then msg := sqlerrm; end;
  execute 'reset role';
  if n = 0 and msg = 'not_found' then passed := passed + 1;
  else failed := array_append(failed, 'a block with a player hides the jam and stops joining (' || n || ', ' || msg || ')'); end if;

  perform set_config('request.jwt.claim.sub', lee::text, true); execute 'set local role authenticated';
  select count(*) into n from public.jam_members where jam_id = j5 and user_id = jo;
  j := public.jam_page(j5) -> 'lineup';
  execute 'reset role';
  if n = 0 and j @> jsonb_build_array(jsonb_build_object('user_id', ana))
     and not j @> jsonb_build_array(jsonb_build_object('user_id', jo)) then passed := passed + 1;
  else failed := array_append(failed, 'both already in: the lineup leaves out the blocked person'); end if;
  delete from public.blocks where (blocker_id = jo and blocked_id = maya) or (blocker_id = lee and blocked_id = jo);

  perform set_config('request.jwt.claim.sub', lee::text, true); execute 'set local role authenticated';
  select count(*) into n from public.profile_private where user_id = maya;
  execute 'reset role';
  if n = 0 and public.is_21_plus(maya) and not public.is_21_plus(lee) then passed := passed + 1;
  else failed := array_append(failed, 'birth year is private, only 21+ is shared'); end if;

  perform set_config('request.jwt.claim.sub', jo::text, true); execute 'set local role authenticated';
  perform public.request_friend(lee);
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', lee::text, true); execute 'set local role authenticated';
  perform public.accept_friend(jo);
  execute 'reset role';
  if private.are_friends(jo, lee) then passed := passed + 1; else failed := array_append(failed, 'friend request then accept'); end if;

  -- Closing ---------------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', rio::text, true); execute 'set local role authenticated';
  perform public.close_jam(j3);
  execute 'reset role';
  if (select status from public.jams where id = j3) = 'closed' then passed := passed + 1;
  else failed := array_append(failed, 'starter closes the jam for everyone'); end if;

  raise exception 'CURRANT TESTS: % passed, % failed%', passed, coalesce(array_length(failed, 1), 0),
    case when array_length(failed, 1) > 0 then ': ' || array_to_string(failed, '; ') else '' end;
end $$;
