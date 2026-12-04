-- Retires the OneTwoThreeFour model (repeating events, RSVPs with approval, venue claims) to make
-- room for currant. Nothing is deleted: every old table moves, with its rows, into the
-- archive_jamboree schema, which the API does not expose. Drop that schema once it is no longer
-- wanted. instruments and genres stay in public; currant uses them.

-- Old timers.
do $$
begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobname) from cron.job
    where jobname in ('build-repeating-dates', 'send-reminders');
  end if;
end $$;

-- Old sign-up trigger (currant adds its own).
drop trigger if exists on_auth_user_created on auth.users;

-- Old live chat stream.
do $$
begin
  if exists (select from pg_publication_tables where pubname = 'supabase_realtime'
             and schemaname = 'public' and tablename = 'chat_messages') then
    alter publication supabase_realtime drop table public.chat_messages;
  end if;
end $$;

create schema archive_jamboree;
revoke all on schema archive_jamboree from public, anon, authenticated;

-- Old API functions and helpers go; the archived tables keep their data, not their behaviour.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and not exists (select from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('drop function %s cascade', f.sig);
  end loop;
end $$;
drop schema if exists private cascade;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles','profile_instruments','profile_genres','friendships','member_invites','venues',
    'venue_claims','jams','jam_locations','jam_sessions','jam_genres','jam_instruments_wanted',
    'rsvps','jam_invites','jam_invite_access','chat_messages','follows','notifications',
    'notification_prefs','push_subscriptions','reminder_log','blocks','reports','feedback'
  ] loop
    execute format('alter table public.%I set schema archive_jamboree', t);
  end loop;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'jam_visibility','jam_status','session_status','rsvp_status','rsvp_role','experience_level',
    'claim_status','report_target','report_status','feedback_status','push_kind'
  ] loop
    execute format('alter type public.%I set schema archive_jamboree', t);
  end loop;
end $$;

-- App text is lowercase; the shared lists follow.
update public.instruments set name = lower(name);
update public.genres set name = lower(name);
