-- Fixes from Supabase's security advisor after the first load (2026-12-04).
-- 1. Pin the search path on private.must_arrive (already applied to the test project).
-- 2. pg_net was created in public; Supabase wants extensions in their own schema. Its functions
--    live in the net schema either way, so private.kick_send_push is unaffected.
alter function private.must_arrive(text) set search_path = '';

do $$
begin
  if exists (select from pg_extension e join pg_namespace n on n.oid = e.extnamespace
             where e.extname = 'pg_net' and n.nspname = 'public') then
    drop extension pg_net;
    create extension pg_net with schema extensions;
  end if;
end $$;
