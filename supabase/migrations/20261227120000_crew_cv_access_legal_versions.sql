-- Record the Privacy Policy and Terms of Use update for gated Crew Portal / CV
-- access (version 2026-12-27). The full CV is no longer public: only the crew
-- member, platform administrators and employers with a non-withdrawn
-- application on their own job post can open it.
--
-- Deployment order safety: during the switch the signup trigger accepts both
-- the previous (2026-08-08) and the new (2026-12-27) version, so this migration and
-- the application release can go live in either order. A later migration can
-- drop 2026-08-08 from the accepted signup versions once the release is live.
-- Historical acceptance evidence remains immutable and valid.

begin;

alter table private.bluedeck_legal_acceptances
  drop constraint if exists bluedeck_legal_acceptance_versions_check;

alter table private.bluedeck_legal_acceptances
  add constraint bluedeck_legal_acceptance_versions_check check (
    privacy_policy_version = terms_of_use_version
    and privacy_policy_version in ('2026-08-01', '2026-08-08', '2026-12-27')
  );

create or replace function private.bluedeck_validate_signup_legal_acceptance()
returns trigger
language plpgsql
set search_path = pg_catalog
as $function$
declare
  acceptance jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb)
    -> 'bluedeck_legal_acceptance';
  provider text := coalesce(new.raw_app_meta_data ->> 'provider', 'email');
begin
  if current_user = 'supabase_auth_admin'
    and provider = 'email'
    and (
      jsonb_typeof(acceptance) is distinct from 'object'
      or acceptance -> 'accepted' is distinct from 'true'::jsonb
      or acceptance ->> 'privacyVersion' is distinct from acceptance ->> 'termsVersion'
      or coalesce(acceptance ->> 'privacyVersion', '') not in ('2026-08-08', '2026-12-27')
    )
  then
    raise exception using
      errcode = '23514',
      message = 'Current BlueDeck legal acceptance is required.';
  end if;
  return new;
end;
$function$;

create or replace function private.bluedeck_capture_signup_legal_acceptance()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, private
as $function$
declare
  acceptance jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb)
    -> 'bluedeck_legal_acceptance';
  accepted_version text := acceptance ->> 'privacyVersion';
begin
  if jsonb_typeof(acceptance) = 'object'
    and acceptance -> 'accepted' = 'true'::jsonb
    and accepted_version in ('2026-08-08', '2026-12-27')
    and acceptance ->> 'termsVersion' = accepted_version
  then
    insert into private.bluedeck_legal_acceptances (
      user_id,
      privacy_policy_version,
      terms_of_use_version,
      accepted_at,
      source
    )
    values (
      new.id,
      accepted_version,
      accepted_version,
      statement_timestamp(),
      'account_signup'
    )
    on conflict (
      user_id,
      privacy_policy_version,
      terms_of_use_version
    ) do nothing;
  end if;
  return new;
end;
$function$;

-- Unchanged from 20260808124327 except for the accepted version list.
create or replace function private.bluedeck_ensure_default_signup_account(
  p_user_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  account_email text;
  account_name text;
begin
  if p_user_id is null then
    return false;
  end if;

  select
    lower(btrim(coalesce(account.email, ''))),
    left(btrim(coalesce(account.raw_user_meta_data ->> 'full_name', '')), 120)
  into account_email, account_name
  from auth.users as account
  where account.id = p_user_id
    and account.deleted_at is null
  for update;

  if not found
    or account_email = ''
    or octet_length(account_email) > 320
    or not exists (
      select 1
      from private.bluedeck_legal_acceptances as acceptance
      where acceptance.user_id = p_user_id
        and acceptance.privacy_policy_version = acceptance.terms_of_use_version
        and acceptance.privacy_policy_version in ('2026-08-01', '2026-08-08', '2026-12-27')
    )
  then
    return false;
  end if;

  insert into private.bluedeck_account_provisioning (
    user_id,
    state,
    failure_code
  ) values (
    p_user_id,
    'pending',
    ''
  )
  on conflict (user_id) do nothing;

  insert into public.profiles (id, email, full_name, role)
  values (
    p_user_id,
    account_email,
    nullif(account_name, ''),
    'crew'
  )
  on conflict (id) do nothing;

  if not exists (
    select 1
    from public.profiles as profile
    where profile.id = p_user_id
      and lower(btrim(coalesce(profile.role, 'crew'))) in (
        'crew',
        'captain',
        'owner',
        'management'
      )
  ) then
    raise exception using
      errcode = '23514',
      message = 'The signup base profile has an invalid account role.';
  end if;

  insert into public.crew_profiles (
    user_id,
    email,
    full_name,
    current_positions
  )
  values (
    p_user_id,
    account_email,
    nullif(account_name, ''),
    '{}'::text[]
  )
  on conflict (user_id) where user_id is not null do nothing;

  if not exists (
    select 1
    from public.crew_profiles as profile
    where profile.user_id = p_user_id
  ) then
    raise exception using
      errcode = '23514',
      message = 'The signup crew profile could not be provisioned.';
  end if;

  insert into public.marketplace_entitlements (
    user_id,
    account_role,
    plan_code,
    entitlement_source,
    posting_status
  )
  values (
    p_user_id,
    'crew',
    'free',
    'self_service',
    'enabled'
  )
  on conflict (user_id) do nothing;

  if not exists (
    select 1
    from public.marketplace_entitlements as entitlement
    where entitlement.user_id = p_user_id
      and entitlement.account_role in (
        'crew',
        'captain',
        'owner',
        'management'
      )
  ) then
    raise exception using
      errcode = '23514',
      message = 'The signup marketplace entitlement could not be provisioned.';
  end if;

  return true;
end;
$function$;

-- Unchanged from 20260808124327 except for the accepted version list.
create or replace function private.bluedeck_provision_default_email_signup()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, private
as $function$
declare
  provider text := lower(
    btrim(coalesce(new.raw_app_meta_data ->> 'provider', 'email'))
  );
begin
  if provider = 'email'
    and exists (
      select 1
      from private.bluedeck_legal_acceptances as acceptance
      where acceptance.user_id = new.id
        and acceptance.privacy_policy_version = acceptance.terms_of_use_version
        and acceptance.privacy_policy_version in ('2026-08-01', '2026-08-08', '2026-12-27')
    )
    and not private.bluedeck_ensure_default_signup_account(new.id)
  then
    raise exception using
      errcode = '23514',
      message = 'BlueDeck signup provisioning failed closed.';
  end if;

  return new;
end;
$function$;

-- Unchanged from 20261102091104 except for the accepted version list.
create or replace function public.bluedeck_recover_signup_account(
  p_user_id uuid,
  p_session_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  account_metadata jsonb;
  provisioning_state text;
  profile_role text;
  entitlement_role text;
  metadata_role text;
  metadata_account_role text;
begin
  if p_user_id is null or p_session_id is null then
    return false;
  end if;

  -- Match the parent-to-child lock order used by signup provisioning.
  select coalesce(account.raw_app_meta_data, '{}'::jsonb)
  into account_metadata
  from auth.users as account
  where account.id = p_user_id
    and account.email_confirmed_at is not null
    and account.deleted_at is null
    and (account.banned_until is null or account.banned_until <= statement_timestamp())
  for update;
  if not found then
    return false;
  end if;

  -- The API verifies the JWT first. Bind its subject/session again here, and
  -- reject signup, invitation, recovery and other proof-only Auth sessions.
  perform 1
  from auth.sessions as account_session
  where account_session.id = p_session_id
    and account_session.user_id = p_user_id
    and (account_session.not_after is null or account_session.not_after > statement_timestamp())
    and exists (
      select 1 from auth.mfa_amr_claims as amr
      where amr.session_id = account_session.id
        and amr.authentication_method = 'password'
    )
    and not exists (
      select 1 from auth.mfa_amr_claims as amr
      where amr.session_id = account_session.id
        and amr.authentication_method not in (
          'password', 'totp', 'mfa/phone', 'mfa/webauthn', 'token_refresh'
        )
    )
  for share;
  if not found then
    return false;
  end if;

  select provisioning.state into provisioning_state
  from private.bluedeck_account_provisioning as provisioning
  where provisioning.user_id = p_user_id
  for update;
  if not found or provisioning_state = 'failed' then
    return false;
  end if;
  if provisioning_state = 'ready' then
    return true;
  end if;

  if not exists (
    select 1 from private.bluedeck_legal_acceptances as acceptance
    where acceptance.user_id = p_user_id
      and acceptance.privacy_policy_version = acceptance.terms_of_use_version
      and acceptance.privacy_policy_version in ('2026-08-01', '2026-08-08', '2026-12-27')
      and acceptance.source = 'account_signup'
  ) then
    return false;
  end if;

  select lower(btrim(profile.role)) into profile_role
  from public.profiles as profile where profile.id = p_user_id
  for share;
  select entitlement.account_role into entitlement_role
  from public.marketplace_entitlements as entitlement
  where entitlement.user_id = p_user_id
  for share;
  metadata_account_role := nullif(lower(btrim(account_metadata ->> 'bluedeck_account_role')), '');
  metadata_role := nullif(lower(btrim(account_metadata ->> 'role')), '');

  -- Default signup rows are Crew. A different role can only be preserved if
  -- the protected profile and service-managed entitlement already agree.
  if profile_role is null
    or profile_role not in ('crew', 'captain', 'owner', 'management')
    or entitlement_role is distinct from profile_role
    or (metadata_account_role is not null and metadata_account_role <> profile_role)
    or (metadata_role is not null and metadata_role <> profile_role)
    or not exists (select 1 from public.crew_profiles where user_id = p_user_id)
  then
    return false;
  end if;

  update private.bluedeck_account_provisioning
  set state = 'ready', failure_code = '', updated_at = statement_timestamp()
  where user_id = p_user_id and state = 'pending';
  return found;
end;
$function$;

revoke all on function private.bluedeck_validate_signup_legal_acceptance()
  from public, anon, authenticated, service_role;
revoke all on function private.bluedeck_capture_signup_legal_acceptance()
  from public, anon, authenticated, service_role;
revoke all on function private.bluedeck_ensure_default_signup_account(uuid)
  from public, anon, authenticated, service_role;
revoke all on function private.bluedeck_provision_default_email_signup()
  from public, anon, authenticated, service_role;
revoke all on function public.bluedeck_recover_signup_account(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.bluedeck_recover_signup_account(uuid, uuid)
  to service_role;

commit;
