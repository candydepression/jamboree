-- TEST PROJECT ONLY. Lets the test web build step in as one of the six made-up people from
-- seed.sql without a text code (texting isn't set up yet). Each gets a fake email
-- (<name>@test.currant.app, a domain we don't use) and the shared test-only password that the
-- deploy workflow also passes as EXPO_PUBLIC_TEST_PASSWORD. Safe to run again.
do $$
declare
  pw text := coalesce(nullif(current_setting('seed.test_password', true), ''), 'made-up-people-only-2026');
begin
  update auth.users u set
    instance_id = '00000000-0000-0000-0000-000000000000',
    email = x.email,
    encrypted_password = extensions.crypt(pw, extensions.gen_salt('bf')),
    email_confirmed_at = coalesce(u.email_confirmed_at, now()),
    confirmation_token = '', recovery_token = '', email_change = '', email_change_token_new = '',
    raw_app_meta_data = '{"provider":"phone","providers":["phone","email"]}'
  from (values
    ('00000000-0000-4000-c000-000000000001'::uuid, 'maya@test.currant.app'),
    ('00000000-0000-4000-c000-000000000002'::uuid, 'jo@test.currant.app'),
    ('00000000-0000-4000-c000-000000000003'::uuid, 'ana@test.currant.app'),
    ('00000000-0000-4000-c000-000000000004'::uuid, 'dev@test.currant.app'),
    ('00000000-0000-4000-c000-000000000005'::uuid, 'lee@test.currant.app'),
    ('00000000-0000-4000-c000-000000000006'::uuid, 'rio@test.currant.app')
  ) as x (id, email)
  where u.id = x.id;

  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  select gen_random_uuid(), u.id, u.id::text, 'email',
         jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), now(), now(), now()
  from auth.users u
  where u.email like '%@test.currant.app'
    and not exists (select from auth.identities i where i.user_id = u.id and i.provider = 'email');
end $$;
