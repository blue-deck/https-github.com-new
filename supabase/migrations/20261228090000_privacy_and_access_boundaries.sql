-- Closes four gaps found before the mobile app work:
--   1. A Team/Couple invitation showed the invited person's full name and
--      position to the sender before that person had accepted.
--   2. Any account could add a yacht through the data API, although only
--      captain, owner and management accounts have a yacht workspace.
--   3. Four private tables relied on missing grants alone.
--   4. Every new version of the legal texts needed five functions rewritten.

begin;

-- 1. Team/Couple ------------------------------------------------------------

create or replace function public.bluedeck_team_couple_dashboard(p_actor_user_id uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  own_crew_id text;
  accepted_members jsonb;
  incoming_invitations jsonb;
  outgoing_invitations jsonb;
begin
  if not private.bluedeck_team_couple_account_ready(p_actor_user_id) then
    raise exception using
      errcode = '42501',
      message = 'Active Crew or Captain access is required.';
  end if;

  select pg_catalog.left(profile.public_crew_id, 64)
  into own_crew_id
  from public.crew_profiles as profile
  where profile.user_id = p_actor_user_id
    and profile.status = 'active'
  order by profile.created_at, profile.id
  limit 1;

  select coalesce(
    pg_catalog.jsonb_agg(
      person.payload
      order by lower(person.payload ->> 'fullName'), person.relationship_id
    ),
    '[]'::jsonb
  )
  into accepted_members
  from (
    select
      relationship.id as relationship_id,
      private.bluedeck_team_couple_person_payload(
        case
          when relationship.requester_user_id = p_actor_user_id
            then relationship.recipient_user_id
          else relationship.requester_user_id
        end,
        relationship.id,
        relationship.version,
        null
      ) as payload
    from public.crew_team_relationships as relationship
    where relationship.status = 'accepted'
      and p_actor_user_id in (
        relationship.requester_user_id,
        relationship.recipient_user_id
      )
  ) as person;

  select coalesce(
    pg_catalog.jsonb_agg(
      person.payload order by person.invited_at desc, person.relationship_id
    ),
    '[]'::jsonb
  )
  into incoming_invitations
  from (
    select
      relationship.id as relationship_id,
      relationship.created_at as invited_at,
      private.bluedeck_team_couple_person_payload(
        relationship.requester_user_id,
        relationship.id,
        relationship.version,
        relationship.created_at
      ) as payload
    from public.crew_team_relationships as relationship
    where relationship.recipient_user_id = p_actor_user_id
      and relationship.status = 'pending'
  ) as person;

  -- The sender typed a Crew ID and nothing else. Until the invited person
  -- accepts, that Crew ID is all the sender gets back.
  select coalesce(
    pg_catalog.jsonb_agg(
      person.payload || pg_catalog.jsonb_build_object(
        'fullName', 'Crew ID ' || (person.payload ->> 'publicCrewId'),
        'currentPosition', '',
        'accountRole', 'crew'
      )
      order by person.invited_at desc, person.relationship_id
    ),
    '[]'::jsonb
  )
  into outgoing_invitations
  from (
    select
      relationship.id as relationship_id,
      relationship.created_at as invited_at,
      private.bluedeck_team_couple_person_payload(
        relationship.recipient_user_id,
        relationship.id,
        relationship.version,
        relationship.created_at
      ) as payload
    from public.crew_team_relationships as relationship
    where relationship.requester_user_id = p_actor_user_id
      and relationship.status = 'pending'
  ) as person;

  return jsonb_build_object(
    'ownCrewId', coalesce(own_crew_id, ''),
    'members', accepted_members,
    'incomingInvites', incoming_invitations,
    'outgoingInvites', outgoing_invitations
  );
end;
$function$;

revoke all on function public.bluedeck_team_couple_dashboard(uuid)
  from public, anon, authenticated;
grant execute on function public.bluedeck_team_couple_dashboard(uuid)
  to service_role;

-- 2. Yachts -----------------------------------------------------------------

create function private.bluedeck_can_add_yacht()
 returns boolean
 language sql
 stable security definer
 set search_path to 'pg_catalog', 'public', 'private'
as $function$
  select
    private.bluedeck_is_active_account()
    and exists (
      select 1
      from public.marketplace_entitlements as entitlement
      where entitlement.user_id = auth.uid()
        and entitlement.account_role in ('captain', 'owner', 'management')
    );
$function$;

comment on function private.bluedeck_can_add_yacht() is
  'True for captain, owner and management accounts. Yachts added earlier stay with their owner whatever the account type is.';

revoke all on function private.bluedeck_can_add_yacht()
  from public, anon, authenticated, service_role;
grant execute on function private.bluedeck_can_add_yacht() to authenticated;

alter policy bluedeck_yachts_insert_owner on public.yachts
  with check (
    private.bluedeck_can_add_yacht()
    and owner_id = (select auth.uid())
  );

-- 3. Private tables ---------------------------------------------------------

alter table private.bluedeck_legal_acceptances enable row level security;
alter table private.crew_invitation_placeholders enable row level security;
alter table private.crew_invitation_targets enable row level security;
alter table private.membership_authority_quarantine enable row level security;

-- 4. Versions of the Privacy Policy and Terms of Use ------------------------

create table private.bluedeck_legal_versions (
  version text primary key,
  accepts_signups boolean not null default true,
  created_at timestamp with time zone not null default statement_timestamp(),
  constraint bluedeck_legal_versions_format_check
    check (version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
);

comment on table private.bluedeck_legal_versions is
  'Published versions of the Privacy Policy and Terms of Use. A new version is one new row, added before the site that shows it goes live.';

alter table private.bluedeck_legal_versions enable row level security;
revoke all on table private.bluedeck_legal_versions
  from public, anon, authenticated, service_role;

-- 2026-08-08 keeps working while the site with the new texts is going live.
insert into private.bluedeck_legal_versions (version, accepts_signups)
values
  ('2026-08-01', false),
  ('2026-08-08', true),
  ('2026-12-28', true);

alter table private.bluedeck_legal_acceptances
  drop constraint bluedeck_legal_acceptance_versions_check;
alter table private.bluedeck_legal_acceptances
  add constraint bluedeck_legal_acceptance_versions_check
    check (privacy_policy_version = terms_of_use_version);
alter table private.bluedeck_legal_acceptances
  add constraint bluedeck_legal_acceptances_version_fkey
    foreign key (privacy_policy_version)
    references private.bluedeck_legal_versions (version);
create index bluedeck_legal_acceptances_version_idx
  on private.bluedeck_legal_acceptances (privacy_policy_version);

create function private.bluedeck_signup_legal_version(p_acceptance jsonb)
 returns text
 language sql
 stable security definer
 set search_path to 'pg_catalog', 'private'
as $function$
  select published.version
  from private.bluedeck_legal_versions as published
  where jsonb_typeof(p_acceptance) = 'object'
    and p_acceptance -> 'accepted' = 'true'::jsonb
    and p_acceptance ->> 'privacyVersion' = published.version
    and p_acceptance ->> 'termsVersion' = published.version
    and published.accepts_signups;
$function$;

comment on function private.bluedeck_signup_legal_version(jsonb) is
  'The version a new account accepted, or null when it is missing, mixed or no longer offered.';

-- The sign-up check below runs as the Auth server's own role.
revoke all on function private.bluedeck_signup_legal_version(jsonb)
  from public, anon, authenticated, service_role;
grant usage on schema private to supabase_auth_admin;
grant execute on function private.bluedeck_signup_legal_version(jsonb)
  to supabase_auth_admin;

create or replace function private.bluedeck_validate_signup_legal_acceptance()
 returns trigger
 language plpgsql
 set search_path to 'pg_catalog'
as $function$
declare
  provider text := coalesce(new.raw_app_meta_data ->> 'provider', 'email');
begin
  if current_user = 'supabase_auth_admin'
    and provider = 'email'
    and private.bluedeck_signup_legal_version(
      coalesce(new.raw_user_meta_data, '{}'::jsonb) -> 'bluedeck_legal_acceptance'
    ) is null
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
 set search_path to 'pg_catalog', 'private'
as $function$
declare
  accepted_version text := private.bluedeck_signup_legal_version(
    coalesce(new.raw_user_meta_data, '{}'::jsonb) -> 'bluedeck_legal_acceptance'
  );
begin
  if accepted_version is not null then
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

-- Every stored acceptance now refers to a published version, so the three
-- functions below no longer list the versions themselves.
do $rewrite$
declare
  target regprocedure;
  definition text;
  version_list constant text :=
    'and acceptance.privacy_policy_version in (''2026-08-01'', ''2026-08-08'')';
begin
  foreach target in array array[
    'private.bluedeck_ensure_default_signup_account(uuid)'::regprocedure,
    'private.bluedeck_provision_default_email_signup()'::regprocedure,
    'public.bluedeck_recover_signup_account(uuid,uuid)'::regprocedure
  ]
  loop
    definition := pg_get_functiondef(target);
    if position(version_list in definition) = 0 then
      raise exception 'Unexpected definition of %', target;
    end if;
    execute replace(definition, version_list, '');
  end loop;
end;
$rewrite$;

commit;
