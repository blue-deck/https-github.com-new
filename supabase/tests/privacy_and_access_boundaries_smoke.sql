-- Run only against a disposable database: every change is rolled back.
begin;

select set_config('bluedeck.test_crew', gen_random_uuid()::text, true);
select set_config('bluedeck.test_captain', gen_random_uuid()::text, true);

-- New accounts accept the current version of the legal texts.
set local role supabase_auth_admin;
insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
select
  current_setting('bluedeck.test_' || account.kind)::uuid,
  'authenticated',
  'authenticated',
  account.kind || '-' || current_setting('bluedeck.test_' || account.kind)
    || '@example.invalid',
  '',
  null,
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object(
    'full_name', account.full_name,
    'bluedeck_legal_acceptance', jsonb_build_object(
      'accepted', true,
      'privacyVersion', account.version,
      'termsVersion', account.version
    )
  ),
  now(),
  now()
from (
  values
    ('crew', 'Private Crew Name', '2026-12-28'),
    ('captain', 'Private Captain Name', '2026-08-08')
) as account(kind, full_name, version);

do $test$
declare
  refused boolean := false;
begin
  begin
    insert into auth.users (
      id, aud, role, email, encrypted_password,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    ) values (
      gen_random_uuid(), 'authenticated', 'authenticated',
      'mixed-' || gen_random_uuid() || '@example.invalid', '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('bluedeck_legal_acceptance', jsonb_build_object(
        'accepted', true,
        'privacyVersion', '2026-12-28',
        'termsVersion', '2026-08-08'
      )),
      now(), now()
    );
  exception when check_violation then
    refused := true;
  end;
  if not refused then
    raise exception 'A mixed pair of legal versions was accepted.';
  end if;
end;
$test$;
reset role;

do $test$
declare
  crew uuid := current_setting('bluedeck.test_crew')::uuid;
  captain uuid := current_setting('bluedeck.test_captain')::uuid;
  unprotected text;
begin
  if (
    select string_agg(privacy_policy_version, ',' order by privacy_policy_version)
    from private.bluedeck_legal_acceptances
    where user_id in (crew, captain)
  ) is distinct from '2026-08-08,2026-12-28' then
    raise exception 'The accepted legal version was not recorded as accepted.';
  end if;

  select string_agg(relation.oid::regclass::text, ', ')
  into unprotected
  from pg_class as relation
  where relation.relnamespace = 'private'::regnamespace
    and relation.relkind in ('r', 'p')
    and not relation.relrowsecurity;
  if unprotected is not null then
    raise exception 'Private tables without row level security: %', unprotected;
  end if;

  if has_table_privilege('service_role', 'private.bluedeck_legal_versions', 'INSERT')
    or has_table_privilege('authenticated', 'private.bluedeck_legal_versions', 'SELECT')
    or has_function_privilege('anon', 'private.bluedeck_can_add_yacht()', 'EXECUTE')
    or has_function_privilege('authenticated', 'private.bluedeck_signup_legal_version(jsonb)', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.bluedeck_team_couple_dashboard(uuid)', 'EXECUTE')
  then
    raise exception 'A private object is open to the wrong role.';
  end if;
end;
$test$;

-- A crew account cannot add a yacht, not even past the website.
do $test$
declare
  crew uuid := current_setting('bluedeck.test_crew')::uuid;
  captain uuid := current_setting('bluedeck.test_captain')::uuid;
begin
  if not public.bluedeck_provision_signup_account(
      crew, 'crew-' || crew || '@example.invalid',
      'Private Crew Name', 'crew', 'Deckhand'
    )
    or not public.bluedeck_provision_signup_account(
      captain, 'captain-' || captain || '@example.invalid',
      'Private Captain Name', 'captain', 'Captain'
    )
  then
    raise exception 'The test accounts could not be prepared.';
  end if;
  update auth.users set email_confirmed_at = now() where id in (crew, captain);
  insert into auth.sessions (id, user_id, created_at, updated_at)
  values (crew, crew, now(), now()), (captain, captain, now(), now());
end;
$test$;

set local role authenticated;
do $test$
declare
  account text;
  account_id uuid;
  refused boolean;
begin
  foreach account in array array['crew', 'captain'] loop
    account_id := current_setting('bluedeck.test_' || account)::uuid;
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object(
        'sub', account_id,
        'role', 'authenticated',
        'session_id', account_id,
        'amr', jsonb_build_array(jsonb_build_object('method', 'password'))
      )::text,
      true
    );
    refused := false;
    begin
      insert into public.yachts (name, owner_id)
      values ('Boundary test yacht', account_id);
    exception when insufficient_privilege then
      refused := true;
    end;
    if refused is distinct from (account = 'crew') then
      raise exception 'Adding a yacht as % ended the wrong way.', account;
    end if;
  end loop;
end;
$test$;
reset role;

-- A Team/Couple invitation shows the sender a Crew ID, not a person.
do $test$
declare
  crew uuid := current_setting('bluedeck.test_crew')::uuid;
  captain uuid := current_setting('bluedeck.test_captain')::uuid;
  crew_id text;
  relationship uuid;
  dashboard jsonb;
begin
  select public_crew_id into crew_id
  from public.crew_profiles where user_id = crew;
  relationship := public.bluedeck_invite_team_couple(captain, crew_id);

  dashboard := public.bluedeck_team_couple_dashboard(captain);
  if dashboard::text like '%Private Crew Name%'
    or dashboard::text like '%Deckhand%'
    or dashboard #>> '{outgoingInvites,0,publicCrewId}' <> crew_id
  then
    raise exception 'A sent invitation reveals the invited person.';
  end if;

  dashboard := public.bluedeck_team_couple_dashboard(crew);
  if dashboard #>> '{incomingInvites,0,fullName}' <> 'Private Captain Name' then
    raise exception 'The invited person cannot see who is inviting.';
  end if;

  perform public.bluedeck_respond_team_couple(crew, relationship, 1);
  dashboard := public.bluedeck_team_couple_dashboard(captain);
  if dashboard #>> '{members,0,fullName}' <> 'Private Crew Name' then
    raise exception 'An accepted member stayed anonymous.';
  end if;
end;
$test$;

rollback;
