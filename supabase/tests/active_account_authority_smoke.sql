begin;

do $test$
declare
  owner_id uuid := gen_random_uuid();
  crew_user_id uuid := gen_random_uuid();
  replacement_user_id uuid := gen_random_uuid();
  active_rls_user_id uuid := gen_random_uuid();
  unconfirmed_user_id uuid := gen_random_uuid();
  deleted_user_id uuid := gen_random_uuid();
  owner_session_id uuid := gen_random_uuid();
  crew_session_id uuid := gen_random_uuid();
  replacement_session_id uuid := gen_random_uuid();
  active_rls_session_id uuid := gen_random_uuid();
  unconfirmed_session_id uuid := gen_random_uuid();
  deleted_session_id uuid := gen_random_uuid();
  yacht_id uuid := gen_random_uuid();
  owner_profile_id uuid := gen_random_uuid();
  crew_profile_id uuid := gen_random_uuid();
  unlinked_profile_id uuid := gen_random_uuid();
  active_rls_profile_id uuid := gen_random_uuid();
  unconfirmed_profile_id uuid := gen_random_uuid();
  deleted_profile_id uuid := gen_random_uuid();
  active_rls_object_id uuid := gen_random_uuid();
  unconfirmed_object_id uuid := gen_random_uuid();
  deleted_object_id uuid := gen_random_uuid();
  membership_id uuid := gen_random_uuid();
  reused_email text := 'authority-reuse-' || gen_random_uuid() || '@example.invalid';
  unlinked_email text := 'authority-unlinked-' || gen_random_uuid() || '@example.invalid';
  rejected boolean := false;
begin
  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values
    (
      owner_id, 'authenticated', 'authenticated',
      'authority-owner-' || owner_id || '@example.invalid', '', now(),
      '{}'::jsonb, '{}'::jsonb, now(), now()
    ),
    (
      crew_user_id, 'authenticated', 'authenticated', reused_email, '', now(),
      '{}'::jsonb, '{}'::jsonb, now(), now()
    ),
    (
      active_rls_user_id, 'authenticated', 'authenticated',
      'authority-active-' || active_rls_user_id || '@example.invalid', '', now(),
      '{}'::jsonb, '{}'::jsonb, now(), now()
    ),
    (
      unconfirmed_user_id, 'authenticated', 'authenticated',
      'authority-unconfirmed-' || unconfirmed_user_id || '@example.invalid', '', null,
      '{}'::jsonb, '{}'::jsonb, now(), now()
    ),
    (
      deleted_user_id, 'authenticated', 'authenticated',
      'authority-deleted-' || deleted_user_id || '@example.invalid', '', now(),
      '{}'::jsonb, '{}'::jsonb, now(), now()
    );

  update auth.users
  set deleted_at = statement_timestamp()
  where id = deleted_user_id;

  insert into auth.sessions (id, user_id, created_at, updated_at)
  values
    (owner_session_id, owner_id, now(), now()),
    (crew_session_id, crew_user_id, now(), now()),
    (active_rls_session_id, active_rls_user_id, now(), now()),
    (unconfirmed_session_id, unconfirmed_user_id, now(), now()),
    (deleted_session_id, deleted_user_id, now(), now());

  insert into public.marketplace_entitlements (
    user_id, account_role, entitlement_source, posting_status
  ) values
    (active_rls_user_id, 'crew', 'self_service', 'enabled'),
    (unconfirmed_user_id, 'crew', 'self_service', 'enabled'),
    (deleted_user_id, 'crew', 'self_service', 'enabled');

  insert into public.crew_profiles (
    id, user_id, full_name, email, status
  ) values
    (
      owner_profile_id, owner_id, 'Authority Owner',
      'authority-owner-' || owner_id || '@example.invalid', 'active'
    ),
    (
      crew_profile_id, crew_user_id, 'Authority Crew', reused_email, 'active'
    ),
    (
      unlinked_profile_id, null, 'Unlinked Legacy', unlinked_email, 'active'
    ),
    (
      active_rls_profile_id, active_rls_user_id, 'Active RLS Account',
      'authority-active-' || active_rls_user_id || '@example.invalid', 'active'
    ),
    (
      unconfirmed_profile_id, unconfirmed_user_id, 'Unconfirmed RLS Account',
      'authority-unconfirmed-' || unconfirmed_user_id || '@example.invalid', 'active'
    ),
    (
      deleted_profile_id, deleted_user_id, 'Deleted RLS Account',
      'authority-deleted-' || deleted_user_id || '@example.invalid', 'active'
    );

  insert into storage.objects (
    id,
    bucket_id,
    name,
    owner,
    owner_id,
    metadata
  ) values
    (
      active_rls_object_id,
      'crew-portfolio',
      active_rls_profile_id::text || '/authority-smoke.jpg',
      active_rls_user_id,
      active_rls_user_id::text,
      '{"mimetype":"image/jpeg","size":1}'::jsonb
    ),
    (
      unconfirmed_object_id,
      'crew-portfolio',
      unconfirmed_profile_id::text || '/authority-smoke.jpg',
      unconfirmed_user_id,
      unconfirmed_user_id::text,
      '{"mimetype":"image/jpeg","size":1}'::jsonb
    ),
    (
      deleted_object_id,
      'crew-portfolio',
      deleted_profile_id::text || '/authority-smoke.jpg',
      deleted_user_id,
      deleted_user_id::text,
      '{"mimetype":"image/jpeg","size":1}'::jsonb
    );

  insert into public.yachts (id, name, model, flag, owner_id)
  values (yacht_id, 'Authority Yacht', 'Test', 'Malta', owner_id);

  insert into public.yacht_crew_memberships (
    id, yacht_id, crew_profile_id, invited_email,
    position, department, status
  ) values (
    membership_id, yacht_id, crew_profile_id, reused_email,
    'Deckhand', 'Deck', 'active'
  );

  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', crew_user_id::text, true);
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', crew_user_id,
      'role', 'authenticated',
      'session_id', crew_session_id,
      'amr', jsonb_build_array(jsonb_build_object('method', 'password'))
    )::text,
    true
  );

  if not private.bluedeck_is_active_account()
    or not private.bluedeck_is_own_crew_profile(crew_profile_id)
    or not private.bluedeck_is_active_yacht_member(yacht_id)
    or not private.bluedeck_owns_crew_profile_storage_path(
      crew_profile_id::text || '/document.pdf'
    )
  then
    raise exception 'Active immutable account authority was not recognized.';
  end if;

  update auth.users
  set banned_until = statement_timestamp() + interval '1 day'
  where id = crew_user_id;

  if private.bluedeck_is_active_account()
    or private.bluedeck_is_own_crew_profile(crew_profile_id)
    or private.bluedeck_is_active_yacht_member(yacht_id)
    or exists (
      select 1
      from public.yacht_crew_memberships
      where id = membership_id
        and lower(btrim(coalesce(status, ''))) = 'active'
    )
  then
    raise exception 'Banned account retained direct yacht authority.';
  end if;

  update auth.users
  set banned_until = null
  where id = crew_user_id;

  if not private.bluedeck_is_active_account()
    or private.bluedeck_is_active_yacht_member(yacht_id)
  then
    raise exception 'Membership suspension was silently reversed after unban.';
  end if;

  update public.yacht_crew_memberships
  set status = 'active'
  where id = membership_id;

  delete from auth.users where id = crew_user_id;

  if exists (select 1 from auth.users where id = crew_user_id)
    or exists (
      select 1
      from public.yacht_crew_memberships
      where id = membership_id
        and lower(btrim(coalesce(status, ''))) = 'active'
    )
  then
    raise exception 'Account deletion retained an active yacht membership.';
  end if;

  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values (
    replacement_user_id, 'authenticated', 'authenticated', reused_email, '', now(),
    '{}'::jsonb, '{}'::jsonb, now(), now()
  );

  insert into auth.sessions (id, user_id, created_at, updated_at)
  values (replacement_session_id, replacement_user_id, now(), now());

  perform set_config('request.jwt.claim.sub', replacement_user_id::text, true);
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', replacement_user_id,
      'role', 'authenticated',
      'session_id', replacement_session_id,
      'amr', jsonb_build_array(jsonb_build_object('method', 'password'))
    )::text,
    true
  );

  if private.bluedeck_is_own_crew_profile(crew_profile_id)
    or private.bluedeck_is_active_yacht_member(yacht_id)
    or private.bluedeck_owns_crew_profile_storage_path(
      crew_profile_id::text || '/document.pdf'
    )
  then
    raise exception 'Replacement email account inherited immutable authority.';
  end if;

  rejected := false;
  begin
    update public.yacht_crew_memberships
    set status = 'active'
    where id = membership_id;
  exception
    when check_violation then rejected := true;
  end;
  if not rejected and exists (
    select 1
    from public.yacht_crew_memberships
    where id = membership_id
      and lower(btrim(coalesce(status, ''))) = 'active'
  ) then
    raise exception 'Deleted-account membership was reactivated.';
  end if;

  rejected := false;
  begin
    insert into public.yacht_crew_memberships (
      yacht_id, crew_profile_id, invited_email,
      position, department, status
    ) values (
      yacht_id, unlinked_profile_id, unlinked_email,
      'Deckhand', 'Deck', 'active'
    );
  exception
    when check_violation then rejected := true;
  end;
  if not rejected then
    raise exception 'A new active membership accepted an unlinked profile.';
  end if;

  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', owner_id,
      'role', 'authenticated',
      'session_id', owner_session_id,
      'amr', jsonb_build_array(jsonb_build_object('method', 'password'))
    )::text,
    true
  );
  if not private.bluedeck_is_yacht_owner(yacht_id) then
    raise exception 'Active yacht owner authority was not recognized.';
  end if;
  update auth.users
  set banned_until = statement_timestamp() + interval '1 day'
  where id = owner_id;
  if private.bluedeck_is_yacht_owner(yacht_id) then
    raise exception 'Banned yacht owner retained direct authority.';
  end if;

  if has_table_privilege(
    'authenticated',
    'private.membership_authority_quarantine',
    'SELECT'
  ) then
    raise exception 'Private membership quarantine audit is client-readable.';
  end if;

  if exists (
    select 1
    from storage.buckets
    where id = 'crew-portfolio'
      and public
  ) or exists (
    select 1
    from pg_catalog.pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'Public crew media read'
  ) then
    raise exception 'Legacy public crew portfolio access survived authority hardening.';
  end if;

  perform set_config(
    'authority.' || entry.name, entry.value::text, true
  )
  from (
    values
      ('active_user', active_rls_user_id),
      ('active_session', active_rls_session_id),
      ('active_file', active_rls_object_id),
      ('unconfirmed_user', unconfirmed_user_id),
      ('unconfirmed_session', unconfirmed_session_id),
      ('unconfirmed_file', unconfirmed_object_id),
      ('deleted_user', deleted_user_id),
      ('deleted_session', deleted_session_id),
      ('deleted_file', deleted_object_id)
  ) as entry (name, value);

  if exists (
    select 1
    from unnest(array[
      'private.bluedeck_is_active_account()',
      'private.bluedeck_has_live_authenticated_session()',
      'private.bluedeck_guard_active_membership_identity()',
      'private.bluedeck_suspend_memberships_on_account_loss()',
      'private.bluedeck_suspend_memberships_on_profile_identity_change()'
    ]) as helper (name)
    where has_function_privilege('anon', helper.name, 'EXECUTE')
      or has_function_privilege('authenticated', helper.name, 'EXECUTE')
  ) then
    raise exception 'Active-account helper or trigger function ACLs are unsafe.';
  end if;
end;
$test$;

-- Whether a browser that is signed in like this finds the own file.
create function pg_temp.finds_own_file(
  p_account text, p_signed_in_by text default 'password'
)
returns boolean
language plpgsql as $$
declare
  found_it boolean;
begin
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config(
    'request.jwt.claim.sub',
    current_setting('authority.' || p_account || '_user'),
    true
  );
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', current_setting('authority.' || p_account || '_user'),
      'role', 'authenticated',
      'session_id', current_setting('authority.' || p_account || '_session'),
      'amr', jsonb_build_array(jsonb_build_object('method', p_signed_in_by))
    )::text,
    true
  );
  perform set_config('role', 'authenticated', true);
  select exists (
    select 1
    from storage.objects
    where id = current_setting('authority.' || p_account || '_file')::uuid
  )
  into found_it;
  perform set_config('role', 'none', true);
  return found_it;
end;
$$;

do $test$
begin
  if not pg_temp.finds_own_file('active') then
    raise exception 'A confirmed account does not reach its own file.';
  end if;
  if pg_temp.finds_own_file('active', 'recovery') then
    raise exception 'Recovery-only JWT gained ordinary application authority.';
  end if;
  if pg_temp.finds_own_file('unconfirmed') then
    raise exception 'An unconfirmed account reaches files.';
  end if;
  if pg_temp.finds_own_file('deleted') then
    raise exception 'A deleted account reaches files.';
  end if;

  delete from auth.sessions
  where id = current_setting('authority.active_session')::uuid;
  if pg_temp.finds_own_file('active') then
    raise exception 'Revoked Auth session retained residual JWT authority.';
  end if;
end;
$test$;

rollback;
