-- currant: the clock (heads-up, fizzle, "still going?", wrapped), turning jam events into pushes,
-- the hand-off to the send-push function, and live updates.

-- Push text ---------------------------------------------------------------------------------

-- "7pm" / "7:30pm", Seattle time. Seattle is the only city in release 1.
create function private.hm(t timestamptz) returns text
language sql stable set search_path = '' as $$
  select to_char(t at time zone 'America/Los_Angeles',
                 case when extract(minute from t) = 0 then 'FMHH12am' else 'FMHH12:MIam' end)
$$;

-- Pushes people can't fully turn off, because "nobody shows up to a cancelled jam".
-- Set to off, they still arrive, quietly.
create function private.must_arrive(p_kind text) returns boolean
language sql immutable set search_path = '' as $$
  select p_kind in ('closed', 'place_pulled', 'fizzled', 'removed', 'edited', 'clash')
$$;

create function private.notify(p_user uuid, p_kind text, p_jam uuid, p_event bigint, p_body text)
returns void
language plpgsql security definer set search_path = '' as $$
declare mode public.push_mode;
begin
  if p_user is null then return; end if;
  select pp.mode into mode from public.push_prefs pp where pp.user_id = p_user and pp.kind = p_kind;
  mode := coalesce(mode, 'ping');
  if mode = 'off' and not private.must_arrive(p_kind) then return; end if;
  insert into public.push_outbox (user_id, kind, jam_id, event_id, body, quiet)
  values (p_user, p_kind, p_jam, p_event, p_body, mode <> 'ping');
end $$;

-- Everyone currently in the jam (players and listeners), minus one person.
create function private.everyone_in(p_jam uuid, p_except uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select user_id from public.jam_members
  where jam_id = p_jam and left_at is null and user_id is distinct from p_except
$$;

-- One jam event -> the right pushes, worded plainly, all lowercase except people's own words.
create function private.on_jam_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  j public.jams;
  who text; subj text; place text; host uuid; u uuid; body text;
  d jsonb := new.detail;
begin
  select * into j from public.jams where id = new.jam_id;
  select name into who from public.profiles where id = new.actor_id;
  select name into subj from public.profiles where id = new.subject_id;
  who := coalesce(nullif(who, ''), 'someone');
  place := coalesce(d ->> 'place', (select name from public.places where id = j.place_id));
  host := private.jam_place_owner(j.id);

  case new.kind
  when 'joined' then
    if d ->> 'role' = 'listener' then
      body := who || ' is coming to listen to ' || j.what;
      perform private.notify(j.starter_id, 'listener', j.id, new.id, body);
      if host is distinct from j.starter_id then perform private.notify(host, 'listener', j.id, new.id, body); end if;
    else
      perform private.notify(j.starter_id, 'joined', j.id, new.id,
        who || ' is down to play' || coalesce(' ' || (select name from public.instruments
          where id = (d ->> 'instrument_id')::smallint), '') || ' at ' || j.what);
    end if;
  when 'left' then
    if d ->> 'how' <> 'closed' then
      perform private.notify(j.starter_id, 'left', j.id, new.id, who || ' left ' || j.what);
    end if;
  when 'removed' then
    perform private.notify(new.subject_id, 'removed', j.id, new.id, 'you''re no longer in ' || j.what);
  when 'closed' then
    for u in select private.everyone_in(j.id, new.actor_id) loop
      perform private.notify(u, 'closed', j.id, new.id, j.what || ' is off. it was closed.');
    end loop;
  when 'edited' then
    body := case
      when d ? 'starts_at' then j.what || ': time moved ' || private.hm((d -> 'starts_at' ->> 0)::timestamptz)
                                || ' to ' || private.hm((d -> 'starts_at' ->> 1)::timestamptz)
      when d ? 'end_at' then j.what || ': now ends at ' || private.hm((d -> 'end_at' ->> 1)::timestamptz)
      when d ? 'what' then (d -> 'what' ->> 0) || ' is now called ' || j.what
      when d ? 'needs' then j.what || ': who''s needed changed'
      when d ? 'words' then j.what || ': the description changed'
    end;
    if body is not null then
      for u in select private.everyone_in(j.id, new.actor_id) loop
        perform private.notify(u, 'edited', j.id, new.id, body);
      end loop;
    end if;
  when 'clash' then
    perform private.notify(new.subject_id, 'clash', j.id, new.id,
      j.what || ' now overlaps ' || coalesce((select what from public.jams where id = (d ->> 'other_jam')::uuid), 'your other jam')
      || '. pick one.');
  when 'place_offered' then
    for u in select private.everyone_in(j.id, new.actor_id) loop
      perform private.notify(u, 'place_offered', j.id, new.id, who || ' offered ' || place || ' for ' || j.what);
    end loop;
  when 'offer_taken_back' then
    perform private.notify(j.starter_id, 'place_offered', j.id, new.id, who || ' took back ' || place);
  when 'offer_passed' then
    perform private.notify(new.subject_id, 'offer_passed', j.id, new.id,
      j.what || ' is going with another place. stay to play, come listen, or leave?');
  when 'place_set' then
    for u in select private.everyone_in(j.id, new.actor_id) loop
      perform private.notify(u, 'place_set', j.id, new.id,
        case when u = new.subject_id then 'your place was picked for ' || j.what
             else j.what || ' will be at ' || place || '. waiting on "we''re on".' end);
    end loop;
  when 'place_pulled' then
    for u in select private.everyone_in(j.id, new.actor_id) loop
      perform private.notify(u, 'place_pulled', j.id, new.id,
        'don''t go to ' || coalesce(place, 'the place') || '. the place was pulled. we''ll tell you if a new one is set.');
    end loop;
  when 'on' then
    for u in select private.everyone_in(j.id, new.actor_id) loop
      perform private.notify(u, 'on', j.id, new.id, j.what || ' is on. the address is unlocked.');
    end loop;
  when 'fizzle_heads_up' then
    perform private.notify(j.starter_id, 'fizzle_heads_up', j.id, new.id,
      j.what || ' fizzles at ' || private.hm(j.fizzles_at) || '. give it more time?');
  when 'fizzled' then
    for u in select private.everyone_in(j.id, null) loop
      perform private.notify(u, 'fizzled', j.id, new.id, j.what || ' didn''t come together this time.');
    end loop;
  when 'place_reminder' then
    perform private.notify(j.starter_id, 'place_reminder', j.id, new.id,
      place || ' is set for ' || j.what || '. tap "we''re on" when you''re ready.');
  when 'still_going_asked' then
    perform private.notify(j.starter_id, 'still_going_asked', j.id, new.id, 'still going? ' || j.what);
    if host is distinct from j.starter_id then
      perform private.notify(host, 'still_going_asked', j.id, new.id, 'still going? ' || j.what);
    end if;
  else
    null; -- created, more_time, still_going, wrapped: no push
  end case;
  return null;
end $$;
create trigger jam_events_push after insert on public.jam_events
  for each row execute function private.on_jam_event();

create function private.on_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare u uuid; who text; what text;
begin
  select name into who from public.profiles where id = new.sender_id;
  select j.what into what from public.jams j where j.id = new.jam_id;
  for u in select private.everyone_in(new.jam_id, new.sender_id) loop
    perform private.notify(u, 'chat', new.jam_id, null, coalesce(who, 'someone') || ' in ' || what || ': ' || left(new.body, 80));
  end loop;
  return null;
end $$;
create trigger messages_push after insert on public.messages
  for each row execute function private.on_message();

create function private.on_friendship() returns trigger
language plpgsql security definer set search_path = '' as $$
declare other uuid; who text;
begin
  if new.status = 'requested' then
    other := case when new.requested_by = new.user_lo then new.user_hi else new.user_lo end;
    select name into who from public.profiles where id = new.requested_by;
    perform private.notify(other, 'friend_request', null, null, coalesce(who, 'someone') || ' wants to be friends');
  elsif new.status = 'accepted' and (tg_op = 'INSERT' or old.status = 'requested') then
    other := case when new.requested_by = new.user_lo then new.user_hi else new.user_lo end;
    select name into who from public.profiles where id = other;
    perform private.notify(new.requested_by, 'friend_accepted', null, null, coalesce(who, 'someone') || ' is now your friend');
  end if;
  return null;
end $$;
create trigger friendships_push after insert or update on public.friendships
  for each row execute function private.on_friendship();

-- The clock ---------------------------------------------------------------------------------
-- Runs every minute. Each step only touches jams whose moment has come, and records an event.

create function private.tick() returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  -- About 15 minutes before a forming jam would fizzle: heads-up to the starter.
  for r in update public.jams set heads_up_sent_at = now()
           where status = 'forming' and heads_up_sent_at is null
             and now() >= fizzles_at - interval '15 minutes' and now() < fizzles_at
           returning id loop
    perform private.log(r.id, 'fizzle_heads_up', null);
  end loop;

  -- 1 hour before start, a place is set but nobody tapped "we're on": one reminder to the starter.
  -- Not if the place was set inside that last hour (they just picked it).
  for r in update public.jams set place_reminder_sent_at = now()
           where status = 'forming' and place_id is not null and place_reminder_sent_at is null
             and place_set_at <= starts_at - interval '1 hour'
             and now() >= starts_at - interval '1 hour' and now() < starts_at
           returning id loop
    perform private.log(r.id, 'place_reminder', null);
  end loop;

  -- Still forming 30 minutes after start (plus any "more time"): it fizzles. No blame.
  for r in update public.jams set status = 'fizzled', ended_at = now()
           where status = 'forming' and now() >= fizzles_at
           returning id loop
    update public.place_offers set status = 'passed', decided_at = now()
      where jam_id = r.id and status in ('offered', 'picked');
    perform private.log(r.id, 'fizzled', null);
  end loop;

  -- End time reached: ask the starter and place host "still going?".
  for r in update public.jams set still_going_asked_at = now()
           where status = 'on' and still_going_asked_at is null and now() >= end_at
           returning id loop
    perform private.log(r.id, 'still_going_asked', null);
  end loop;

  -- No answer 30 minutes later: it reads "wrapped" and leaves the map.
  for r in update public.jams set status = 'wrapped', ended_at = now()
           where status = 'on' and still_going_asked_at is not null
             and now() >= still_going_asked_at + interval '30 minutes'
           returning id loop
    perform private.log(r.id, 'wrapped', null);
  end loop;
end $$;

-- Once a day: chat goes about 24 hours after a jam ends, friend requests expire after 30 days,
-- delivered pushes are cleared after 14 days. Reports keep their own chat copy.
create function private.daily_cleanup() returns void
language sql security definer set search_path = '' as $$
  delete from public.messages m using public.jams j
    where j.id = m.jam_id and j.ended_at < now() - interval '24 hours';
  delete from public.friendships where status = 'requested' and created_at < now() - interval '30 days';
  delete from public.push_outbox where created_at < now() - interval '14 days';
$$;

-- Hand-off to the send-push function (service role only) ------------------------------------

-- Takes a batch of waiting pushes with the devices to send them to. A push stuck "sending" for
-- 2 minutes (the function crashed) is retried, up to 3 tries.
create function public.claim_pushes(p_limit int default 200)
returns table (id bigint, body text, quiet boolean, jam_id uuid, kind text, tokens text[])
language plpgsql security definer set search_path = '' as $$
begin
  update public.push_outbox o set status = 'no_device'
    where o.status = 'pending' and not exists (select from public.push_tokens t where t.user_id = o.user_id);
  update public.push_outbox o set status = 'failed', error = 'gave up after 3 tries'
    where o.status in ('pending', 'sending') and o.tries >= 3;
  return query
    with batch as (
      select o.id from public.push_outbox o
      where o.status = 'pending' or (o.status = 'sending' and o.sent_at < now() - interval '2 minutes')
      order by o.id limit p_limit for update skip locked
    ), claimed as (
      update public.push_outbox o set status = 'sending', tries = o.tries + 1, sent_at = now()
      from batch b where o.id = b.id
      returning o.id, o.body, o.quiet, o.jam_id, o.kind, o.user_id
    )
    select c.id, c.body, c.quiet, c.jam_id, c.kind, array_agg(t.token)
    from claimed c join public.push_tokens t on t.user_id = c.user_id
    group by c.id, c.body, c.quiet, c.jam_id, c.kind;
end $$;

-- Reports back: which pushes went, which failed, and device tokens Apple/Google say are gone.
create function public.finish_pushes(p_sent bigint[], p_failed bigint[], p_error text default null,
                                     p_dead_tokens text[] default '{}') returns void
language sql security definer set search_path = '' as $$
  update public.push_outbox set status = 'sent', sent_at = now() where id = any (p_sent);
  update public.push_outbox set status = 'pending', error = p_error where id = any (p_failed);
  delete from public.push_tokens where token = any (p_dead_tokens);
$$;

revoke execute on function public.claim_pushes(int), public.finish_pushes(bigint[], bigint[], text, text[])
  from public, anon, authenticated;
grant execute on function public.claim_pushes(int), public.finish_pushes(bigint[], bigint[], text, text[])
  to service_role;

-- Schedules (only where pg_cron / pg_net exist; the real project has them) ------------------

do $$
begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('currant-tick', '* * * * *', 'select private.tick()');
    perform cron.schedule('currant-daily-cleanup', '30 11 * * *', 'select private.daily_cleanup()'); -- 3:30am Seattle
  end if;
end $$;

-- Every 10 seconds, if any push is waiting, wake the send-push function. The project URL and a
-- key it accepts come from Vault secrets 'project_url' and 'send_push_key', added in the dashboard.
do $$
begin
  if exists (select from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
  end if;
end $$;

create function private.kick_send_push() returns void
language plpgsql security definer set search_path = '' as $$
declare url text; key text;
begin
  if not exists (select from public.push_outbox where status = 'pending') then return; end if;
  select decrypted_secret into url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into key from vault.decrypted_secrets where name = 'send_push_key';
  if url is null or key is null then return; end if;
  perform net.http_post(
    url := url || '/functions/v1/send-push',
    headers := jsonb_build_object('Authorization', 'Bearer ' || key, 'Content-Type', 'application/json'),
    body := '{}'::jsonb);
end $$;

do $$
begin
  if exists (select from pg_extension where extname = 'pg_cron')
     and exists (select from pg_extension where extname = 'pg_net') then
    perform cron.schedule('currant-send-push', '10 seconds', 'select private.kick_send_push()');
  end if;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.are_friends(uuid, uuid), private.blocked_between(uuid, uuid),
  private.is_active_member(uuid, uuid), private.jam_place_owner(uuid),
  private.can_see_jam(uuid, uuid), private.can_see_place(uuid, uuid) to authenticated;

-- Live updates: chat, lineup, offers and the jam itself stream to the app, still filtered by
-- the same who-sees-what rules.
alter publication supabase_realtime add table public.messages, public.jam_members, public.jams, public.place_offers;
