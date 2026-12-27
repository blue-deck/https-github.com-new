-- Completes the yacht, crew, checklist and document workflows:
--   1. A yacht can invite crew as soon as it is added. An administrator can
--      still pause a captain; nobody waits for an approval any more.
--   2. Invitations can be cancelled, declined and sent again.
--   3. A captain can remove a crew member and a crew member can leave.
--   4. A yacht can be deleted with its files, without touching the profiles
--      or certificates of the people who worked on it.
--   5. Checklists are saved in one step, can get a new date, be sent back,
--      stop repeating and be deleted. A repeating checklist keeps repeating
--      after its first copy reaches the end of the storage period.
--   6. The IMO crew list of a yacht is saved.
--   7. A captain decides which yacht documents the crew can see.

begin;

-- The site keeps running: rather start again than hold up its members.
set local lock_timeout = '5s';

-- The Privacy Policy that describes these changes.
insert into private.bluedeck_legal_versions (version, accepts_signups)
values ('2026-12-29', true);

-- 1. Yachts open for invitations by themselves ------------------------------

alter table public.employer_access_events
  drop constraint employer_access_events_action_check,
  drop constraint employer_access_events_transition_check;

alter table public.employer_access_events
  add constraint employer_access_events_action_check check (
    action in (
      'requested', 'resubmitted', 'verified', 'rejected', 'suspended',
      'restored', 'opened'
    )
  ),
  add constraint employer_access_events_transition_check check (
    (
      action = 'opened'
      and (from_status is null or from_status = 'pending')
      and to_status = 'verified'
    )
    or (action = 'requested' and from_status is null and to_status = 'pending')
    or (
      action = 'resubmitted'
      and from_status = 'rejected'
      and to_status = 'pending'
    )
    or (
      action = 'verified'
      and from_status in ('pending', 'rejected')
      and to_status = 'verified'
    )
    or (
      action = 'rejected'
      and from_status = 'pending'
      and to_status = 'rejected'
    )
    or (
      action = 'suspended'
      and from_status = 'verified'
      and to_status = 'suspended'
    )
    or (
      action = 'restored'
      and from_status = 'suspended'
      and to_status = 'verified'
    )
  );

create or replace function public.prepare_employer_access_write()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public'
as $function$
declare
  write_time timestamptz := now();
begin
  new.request_note := coalesce(new.request_note, '');
  new.review_note := coalesce(new.review_note, '');

  if tg_op = 'INSERT' then
    if coalesce(new.status, '') not in ('pending', 'verified') then
      raise exception using
        errcode = '23514',
        message = 'New yacht access must start as pending or open.';
    end if;

    perform 1
    from public.yachts
    where id = new.yacht_id
      and owner_id = new.user_id
    for share;

    if not found then
      raise exception using
        errcode = '23514',
        message = 'Employer access requires a yacht owned by the applicant.';
    end if;

    new.can_post_jobs := (new.status = 'verified');
    new.review_note := '';
    new.reviewed_by := null;
    new.reviewed_at := case when new.status = 'verified' then write_time end;
    new.requested_at := coalesce(new.requested_at, write_time);
    new.created_at := coalesce(new.created_at, write_time);
    new.updated_at := greatest(coalesce(new.updated_at, write_time), write_time);
    return new;
  end if;

  if new.id is distinct from old.id
    or new.user_id is distinct from old.user_id
    or new.yacht_id is distinct from old.yacht_id
    or new.created_at is distinct from old.created_at
  then
    raise exception using
      errcode = '22023',
      message = 'Employer access identity fields cannot be changed.';
  end if;

  if new.status is distinct from old.status then
    -- A refused yacht can only be opened again by an administrator.
    if not (
      (old.status = 'pending' and new.status in ('verified', 'rejected'))
      or (old.status = 'verified' and new.status = 'suspended')
      or (old.status = 'rejected' and new.status = 'verified')
      or (old.status = 'suspended' and new.status = 'verified')
    ) then
      raise exception using
        errcode = '23514',
        message = format(
          'Employer access cannot move from %s to %s.',
          old.status,
          new.status
        );
    end if;

    if new.status = 'verified' then
      perform 1
      from public.yachts
      where id = new.yacht_id
        and owner_id = new.user_id
      for share;

      if not found then
        raise exception using
          errcode = '23514',
          message = 'Employer access requires a yacht owned by the applicant.';
      end if;
    end if;

    -- Only a waiting yacht opens without an administrator.
    if new.reviewed_by is null
      and not (old.status = 'pending' and new.status = 'verified')
    then
      raise exception using
        errcode = '23502',
        message = 'Employer access decisions require a reviewer.';
    end if;
    new.reviewed_at := write_time;
  else
    new.requested_at := old.requested_at;
  end if;

  new.can_post_jobs := (new.status = 'verified');
  new.created_at := old.created_at;
  new.updated_at := write_time;
  return new;
end;
$function$;

create or replace function public.log_employer_access_event()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public'
as $function$
declare
  event_action text;
  event_actor uuid;
  event_note text;
begin
  if tg_op = 'INSERT' then
    event_action := case
      when new.status = 'verified' then 'opened'
      else 'requested'
    end;
    event_actor := new.user_id;
    event_note := new.request_note;
  elsif old.status is not distinct from new.status then
    return new;
  elsif old.status = 'pending'
    and new.status = 'verified'
    and new.reviewed_by is null
  then
    event_action := 'opened';
    event_actor := new.user_id;
    event_note := new.request_note;
  else
    event_action := case
      when old.status = 'suspended' and new.status = 'verified'
        then 'restored'
      when new.status = 'verified'
        then 'verified'
      when new.status = 'rejected'
        then 'rejected'
      when new.status = 'suspended'
        then 'suspended'
    end;
    event_actor := new.reviewed_by;
    event_note := new.review_note;
  end if;

  insert into public.employer_access_events (
    access_id,
    actor_user_id,
    action,
    from_status,
    to_status,
    note,
    created_at
  )
  values (
    new.id,
    event_actor,
    event_action,
    case when tg_op = 'INSERT' then null else old.status end,
    new.status,
    event_note,
    new.updated_at
  );

  return new;
end;
$function$;

-- An administrator's pause counts for the captain, so for every yacht they have:
-- adding another one is no way around it.
create function private.bluedeck_is_captain_paused(p_user_id uuid)
 returns boolean
 language sql
 stable
 security definer
 set search_path to 'pg_catalog', 'public'
as $function$
  select exists (
    select 1
    from public.employer_access as access
    where access.user_id = p_user_id
      and access.status in ('suspended', 'rejected')
  );
$function$;

revoke all on function private.bluedeck_is_captain_paused(uuid)
  from public, anon, authenticated, service_role;

-- Opens a yacht of an eligible account, unless its captain is paused.
create function private.bluedeck_open_yacht_invitations(p_yacht_id uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'private'
as $function$
begin
  if exists (
    select 1
    from public.yachts as yacht
    where yacht.id = p_yacht_id
      and private.bluedeck_is_captain_paused(yacht.owner_id)
  ) then
    return;
  end if;

  insert into public.employer_access (user_id, yacht_id, requested_role, status)
  select yacht.owner_id, yacht.id, entitlement.account_role, 'verified'
  from public.yachts as yacht
  inner join public.marketplace_entitlements as entitlement
    on entitlement.user_id = yacht.owner_id
  where yacht.id = p_yacht_id
    and entitlement.account_role in ('captain', 'owner', 'management')
    and entitlement.posting_status = 'enabled'
  on conflict (user_id, yacht_id) do nothing;

  update public.employer_access as access
  set status = 'verified'
  from public.yachts as yacht
  inner join public.marketplace_entitlements as entitlement
    on entitlement.user_id = yacht.owner_id
  where yacht.id = p_yacht_id
    and access.yacht_id = yacht.id
    and access.user_id = yacht.owner_id
    and access.status = 'pending'
    and entitlement.account_role in ('captain', 'owner', 'management')
    and entitlement.posting_status = 'enabled';
end;
$function$;

revoke all on function private.bluedeck_open_yacht_invitations(uuid)
  from public, anon, authenticated, service_role;

select private.bluedeck_open_yacht_invitations(access.yacht_id)
from public.employer_access as access
where access.status = 'pending';

-- Administrators are named in the account data that members cannot change.
create function private.bluedeck_require_administrator(p_user_id uuid)
 returns void
 language plpgsql
 stable
 security definer
 set search_path to 'pg_catalog', 'public'
as $function$
begin
  if not exists (
    select 1
    from auth.users as account
    where account.id = p_user_id
      and account.raw_app_meta_data -> 'bluedeck_admin' = 'true'::jsonb
  ) then
    raise exception using
      errcode = '42501',
      message = 'Platform administrator access is required.';
  end if;
end;
$function$;

revoke all on function private.bluedeck_require_administrator(uuid)
  from public, anon, authenticated, service_role;

-- The yachts on BlueDeck for an administrator: paused ones first, then new ones.
create function public.bluedeck_list_yachts_for_admin(
  p_admin_user_id uuid,
  p_search text,
  p_limit integer
)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  pattern text := '%' || replace(replace(replace(
    btrim(coalesce(p_search, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  found_yachts jsonb;
begin
  perform private.bluedeck_require_administrator(p_admin_user_id);

  select coalesce(
    jsonb_agg(
      to_jsonb(entry)
      order by entry.paused desc, entry.created_at desc, entry.id
    ),
    '[]'::jsonb
  )
  into found_yachts
  from (
    select
      yacht.id,
      yacht.name,
      yacht.model,
      yacht.yacht_type,
      yacht.created_at,
      profile.full_name as captain_name,
      account.email as captain_email,
      (
        select count(*)
        from public.yacht_crew_memberships as membership
        where membership.yacht_id = yacht.id
          and membership.status = 'active'
      ) as crew_count,
      pause.id is not null as paused,
      pause.review_note as pause_reason,
      pause.reviewed_at as paused_at
    from public.yachts as yacht
    left join auth.users as account on account.id = yacht.owner_id
    left join public.profiles as profile on profile.id = yacht.owner_id
    left join lateral (
      select access.id, access.review_note, access.reviewed_at
      from public.employer_access as access
      where access.user_id = yacht.owner_id
        and access.status in ('suspended', 'rejected')
      order by access.reviewed_at desc nulls last, access.id
      limit 1
    ) as pause on true
    where yacht.name ilike pattern
      or yacht.model ilike pattern
      or profile.full_name ilike pattern
      or account.email ilike pattern
    order by paused desc, yacht.created_at desc, yacht.id
    limit least(greatest(coalesce(p_limit, 100), 1), 200)
  ) as entry;

  return found_yachts;
end;
$function$;

-- An administrator pauses the invitations of the captain of a yacht, or allows
-- them again.
create function public.bluedeck_set_yacht_suspension(
  p_admin_user_id uuid,
  p_yacht_id uuid,
  p_suspended boolean,
  p_note text
)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  captain_id uuid;
  reason text := left(btrim(coalesce(p_note, '')), 240);
begin
  perform private.bluedeck_require_administrator(p_admin_user_id);
  if p_suspended and reason = '' then
    return jsonb_build_object('ok', false, 'reason', 'note_required');
  end if;

  select yacht.owner_id
  into captain_id
  from public.yachts as yacht
  where yacht.id = p_yacht_id;
  if captain_id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  -- The pause is kept with a yacht, also when nobody was invited yet.
  if p_suspended then
    perform private.bluedeck_open_yacht_invitations(p_yacht_id);
  end if;
  update public.employer_access as access
  set status = case when p_suspended then 'suspended' else 'verified' end,
      reviewed_by = p_admin_user_id,
      review_note = reason
  from public.yachts as yacht
  where access.user_id = captain_id
    and yacht.id = access.yacht_id
    and yacht.owner_id = access.user_id
    and access.status = any(
      case
        when p_suspended then array['verified']
        else array['suspended', 'rejected']
      end
    );

  if p_suspended is distinct from private.bluedeck_is_captain_paused(captain_id)
  then
    return jsonb_build_object('ok', false, 'reason', 'not_changed');
  end if;
  return jsonb_build_object('ok', true);
end;
$function$;

revoke all on function
  public.bluedeck_list_yachts_for_admin(uuid, text, integer),
  public.bluedeck_set_yacht_suspension(uuid, uuid, boolean, text)
from public, anon, authenticated;
grant execute on function
  public.bluedeck_list_yachts_for_admin(uuid, text, integer),
  public.bluedeck_set_yacht_suspension(uuid, uuid, boolean, text)
to service_role;

-- 2. Invitations ------------------------------------------------------------

alter table public.crew_invitations
  drop constraint crew_invitations_status_check;

alter table public.crew_invitations
  add column declined_at timestamptz,
  add constraint crew_invitations_status_check check (
    status in ('pending', 'accepted', 'declined', 'revoked', 'expired')
  );

create or replace function public.prepare_crew_invitation_write()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public'
as $function$
declare
  current_owner_id uuid;
begin
  if tg_op = 'INSERT' then
    select yacht.owner_id
    into current_owner_id
    from public.yachts as yacht
    where yacht.id = new.yacht_id;

    if current_owner_id is null then
      raise exception using
        errcode = '23503',
        message = 'Invitation yacht owner could not be resolved.';
    end if;

    new.invited_by := coalesce(new.invited_by, current_owner_id);
    if new.invited_by <> current_owner_id then
      raise exception using
        errcode = '42501',
        message = 'Only the current yacht owner may issue an invitation.';
    end if;

    -- Never trust a caller-supplied owner: a signed-in caller may insert only
    -- for its own yacht. The server and migrations have no caller here.
    if auth.role() = 'authenticated'
      and auth.uid() is distinct from current_owner_id
    then
      raise exception using
        errcode = '42501',
        message = 'Only the authenticated yacht owner may issue an invitation.';
    end if;

    new.status := 'pending';
    new.created_at := coalesce(new.created_at, now());
    new.expires_at := coalesce(
      new.expires_at,
      new.created_at + interval '14 days'
    );
    new.accepted_at := null;
    new.declined_at := null;
    new.revoked_at := null;
    new.revoked_by := null;
    return new;
  end if;

  if new.id is distinct from old.id
    or new.yacht_id is distinct from old.yacht_id
    or new.invited_by is distinct from old.invited_by
    or new.token is distinct from old.token
    or new.created_at is distinct from old.created_at
    or new.expires_at is distinct from old.expires_at
  then
    raise exception using
      errcode = '22023',
      message = 'Invitation identity and lifetime fields cannot be changed.';
  end if;

  if new.status is distinct from old.status
    and not (
      old.status = 'pending'
      and new.status in ('accepted', 'declined', 'revoked', 'expired')
    )
  then
    raise exception using
      errcode = '23514',
      message = format(
        'Invitation cannot move from %s to %s.',
        old.status,
        new.status
      );
  end if;

  if new.status = 'revoked' and new.revoked_by is null then
    raise exception using
      errcode = '23502',
      message = 'Revoked invitations require an actor.';
  end if;

  -- Exactly one of these answers belongs to a finished invitation.
  new.accepted_at := case
    when new.status = 'accepted' then coalesce(new.accepted_at, now())
  end;
  new.declined_at := case
    when new.status = 'declined' then coalesce(new.declined_at, now())
  end;
  new.revoked_at := case
    when new.status = 'revoked' then coalesce(new.revoked_at, now())
  end;
  new.revoked_by := case when new.status = 'revoked' then new.revoked_by end;

  return new;
end;
$function$;

-- An invitation reserves a place on the crew list. This gives it back. The
-- place of somebody who worked on the yacht before stays as their history.
create function private.bluedeck_release_invited_membership(
  p_yacht_id uuid,
  p_crew_profile_id uuid
)
 returns void
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public'
as $function$
begin
  if exists (
    select 1
    from public.crew_invitations as invitation
    where invitation.yacht_id = p_yacht_id
      and invitation.crew_profile_id = p_crew_profile_id
      and invitation.status = 'pending'
      and invitation.expires_at > statement_timestamp()
  ) then
    return;
  end if;

  update public.yacht_crew_memberships as membership
  set status = 'inactive'
  where membership.yacht_id = p_yacht_id
    and membership.crew_profile_id = p_crew_profile_id
    and lower(btrim(coalesce(membership.status, ''))) in ('invited', 'pending')
    and membership.start_date is not null;

  delete from public.yacht_crew_memberships as membership
  where membership.yacht_id = p_yacht_id
    and membership.crew_profile_id = p_crew_profile_id
    and lower(btrim(coalesce(membership.status, ''))) in ('invited', 'pending')
    and membership.start_date is null;
end;
$function$;

-- The issuing workflow keeps its rules. The new front door opens the yacht
-- first and protects people who just said no from being asked again.
alter function public.bluedeck_issue_crew_invitation(
  uuid, uuid, text, text, text, text, text, text
) set schema private;
alter function private.bluedeck_issue_crew_invitation(
  uuid, uuid, text, text, text, text, text, text
) rename to bluedeck_issue_crew_invitation_core;

create function public.bluedeck_issue_crew_invitation(
  p_actor_user_id uuid,
  p_yacht_id uuid,
  p_crew_id text,
  p_invited_email text,
  p_position text,
  p_department text,
  p_token text,
  p_invite_link text
)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  invited_crew_id text := upper(btrim(coalesce(p_crew_id, '')));
  invited_email_address text := lower(btrim(coalesce(p_invited_email, '')));
  invited_account_id uuid;
  earlier_stand_ins uuid[];
  issued jsonb;
begin
  if exists (
    select 1
    from public.yachts as yacht
    where yacht.id = p_yacht_id
      and yacht.owner_id = p_actor_user_id
  ) then
    if private.bluedeck_is_captain_paused(p_actor_user_id) then
      raise exception using
        errcode = '42501',
        message = 'Inviting crew is paused for this account.';
    end if;

    perform private.bluedeck_open_yacht_invitations(p_yacht_id);

    if invited_crew_id <> '' then
      select profile.user_id
      into invited_account_id
      from public.crew_profiles as profile
      where upper(btrim(profile.public_crew_id)) = invited_crew_id
        and profile.user_id is not null
      limit 1;
    else
      select account.id
      into invited_account_id
      from auth.users as account
      where lower(btrim(account.email)) = invited_email_address
        and account.deleted_at is null
      limit 1;
    end if;

    -- The same person counts, whether by Crew ID or by e-mail address.
    if exists (
      select 1
      from public.crew_invitations as invitation
      left join public.crew_profiles as profile
        on profile.id = invitation.crew_profile_id
      left join private.crew_invitation_targets as recipient
        on recipient.invitation_id = invitation.id
      where invitation.yacht_id = p_yacht_id
        and invitation.status = 'declined'
        and invitation.declined_at > statement_timestamp() - interval '7 days'
        and (
          (
            invited_crew_id <> ''
            and upper(btrim(coalesce(
              profile.public_crew_id,
              invitation.public_crew_id,
              ''
            ))) = invited_crew_id
          )
          or (
            invited_email_address <> ''
            and lower(btrim(coalesce(invitation.invited_email, ''))) =
              invited_email_address
          )
          or recipient.target_user_id = invited_account_id
          or profile.user_id = invited_account_id
        )
    ) then
      raise exception using
        errcode = 'BD001',
        message = 'This person declined an invitation to this yacht within the last 7 days.';
    end if;
  end if;

  if invited_crew_id = '' then
    select array_agg(placeholder.crew_profile_id)
    into earlier_stand_ins
    from private.crew_invitation_placeholders as placeholder
    where placeholder.yacht_id = p_yacht_id
      and placeholder.normalized_email = invited_email_address;
  end if;

  issued := private.bluedeck_issue_crew_invitation_core(
    p_actor_user_id,
    p_yacht_id,
    p_crew_id,
    p_invited_email,
    p_position,
    p_department,
    p_token,
    p_invite_link
  );

  -- Every invitation to an address without an account gets its own stand-in
  -- profile. The one of the earlier invitation has no use any more.
  delete from public.crew_profiles as profile
  where profile.id = any(coalesce(earlier_stand_ins, array[]::uuid[]))
    and profile.user_id is null
    and not exists (
      select 1
      from public.crew_invitations as invitation
      where invitation.crew_profile_id = profile.id
        and invitation.status = 'pending'
    )
    and not exists (
      select 1
      from public.yacht_crew_memberships as membership
      where membership.crew_profile_id = profile.id
        and lower(btrim(coalesce(membership.status, ''))) = 'active'
    );

  return issued;
end;
$function$;

create function public.bluedeck_cancel_crew_invitation(
  p_actor_user_id uuid,
  p_invitation_id uuid
)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  target record;
begin
  select
    invitation.id,
    invitation.yacht_id,
    invitation.crew_profile_id,
    invitation.status
  into target
  from public.crew_invitations as invitation
  inner join public.yachts as yacht
    on yacht.id = invitation.yacht_id
   and yacht.owner_id = p_actor_user_id
  where invitation.id = p_invitation_id
  for update of invitation;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if target.status <> 'pending' then
    return jsonb_build_object('ok', false, 'reason', 'not_pending');
  end if;

  update public.crew_invitations
  set status = 'revoked',
      revoked_by = p_actor_user_id
  where id = target.id;

  perform private.bluedeck_release_invited_membership(
    target.yacht_id,
    target.crew_profile_id
  );

  return jsonb_build_object('ok', true);
end;
$function$;

create function public.bluedeck_renew_crew_invitation(
  p_actor_user_id uuid,
  p_invitation_id uuid,
  p_token text,
  p_invite_link text
)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  target record;
  issued jsonb;
begin
  select
    invitation.id,
    invitation.yacht_id,
    invitation.identity_mode,
    invitation.invited_email,
    coalesce(profile.public_crew_id, invitation.public_crew_id) as crew_id,
    invitation.position,
    invitation.department,
    invitation.status
  into target
  from public.crew_invitations as invitation
  inner join public.yachts as yacht
    on yacht.id = invitation.yacht_id
   and yacht.owner_id = p_actor_user_id
  left join public.crew_profiles as profile
    on profile.id = invitation.crew_profile_id
  where invitation.id = p_invitation_id
  for update of invitation;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if target.status not in ('pending', 'expired', 'declined') then
    return jsonb_build_object('ok', false, 'reason', 'not_renewable');
  end if;

  if target.status = 'pending' then
    update public.crew_invitations
    set status = 'revoked',
        revoked_by = p_actor_user_id
    where id = target.id;
  end if;

  issued := public.bluedeck_issue_crew_invitation(
    p_actor_user_id,
    target.yacht_id,
    case when target.identity_mode = 'crew_id' then target.crew_id else '' end,
    case when target.identity_mode = 'email' then target.invited_email else '' end,
    target.position,
    target.department,
    p_token,
    p_invite_link
  );

  return issued || jsonb_build_object('ok', true);
end;
$function$;

create function public.bluedeck_decline_crew_invitation(
  p_token text,
  p_user_id uuid
)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  account_email text;
  target record;
begin
  select lower(btrim(account.email))
  into account_email
  from auth.users as account
  where account.id = p_user_id
    and account.email_confirmed_at is not null
    and account.deleted_at is null
    and (
      account.banned_until is null
      or account.banned_until <= statement_timestamp()
    );

  if account_email is null then
    return jsonb_build_object('ok', false, 'reason', 'verified_email_required');
  end if;

  select
    invitation.id,
    invitation.yacht_id,
    invitation.crew_profile_id,
    invitation.identity_mode,
    invitation.invited_email,
    invitation.status,
    recipient.target_user_id,
    profile.user_id as profile_user_id
  into target
  from public.crew_invitations as invitation
  left join private.crew_invitation_targets as recipient
    on recipient.invitation_id = invitation.id
  left join public.crew_profiles as profile
    on profile.id = invitation.crew_profile_id
  where invitation.token = btrim(coalesce(p_token, ''))
  for update of invitation;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  -- The same person may answer as in the acceptance workflow.
  if (
      target.target_user_id is not null
      and target.target_user_id <> p_user_id
    )
    or (
      target.identity_mode = 'crew_id'
      and target.profile_user_id is distinct from p_user_id
    )
    or (
      target.identity_mode = 'email'
      and lower(btrim(coalesce(target.invited_email, ''))) <> account_email
    )
  then
    return jsonb_build_object('ok', false, 'reason', 'forbidden');
  end if;

  if target.status = 'declined' then
    return jsonb_build_object('ok', true, 'already_declined', true);
  end if;
  if target.status <> 'pending' then
    return jsonb_build_object('ok', false, 'reason', target.status);
  end if;

  insert into private.crew_invitation_targets (invitation_id, target_user_id)
  values (target.id, p_user_id)
  on conflict (invitation_id) do nothing;

  update public.crew_invitations
  set status = 'declined'
  where id = target.id;

  perform private.bluedeck_release_invited_membership(
    target.yacht_id,
    target.crew_profile_id
  );

  return jsonb_build_object('ok', true, 'already_declined', false);
end;
$function$;

-- Everything waiting for one person, with the names of the yacht and of the
-- captain: whoever is invited must know whom they are answering.
create function public.bluedeck_list_crew_invitations(p_user_id uuid)
 returns table (
   token text,
   yacht_name text,
   captain_name text,
   "position" text,
   department text,
   created_at timestamp with time zone,
   expires_at timestamp with time zone
 )
 language sql
 stable
 security definer
 set search_path to 'pg_catalog', 'public', 'private'
as $function$
  select
    invitation.token,
    btrim(coalesce(yacht.name, '')),
    btrim(coalesce(captain.full_name, '')),
    btrim(coalesce(invitation.position, '')),
    btrim(coalesce(invitation.department, '')),
    invitation.created_at,
    invitation.expires_at
  from auth.users as account
  inner join public.crew_invitations as invitation
    on invitation.status = 'pending'
   and invitation.expires_at > statement_timestamp()
  inner join public.yachts as yacht
    on yacht.id = invitation.yacht_id
  left join public.profiles as captain
    on captain.id = yacht.owner_id
  left join public.crew_profiles as profile
    on profile.id = invitation.crew_profile_id
  left join private.crew_invitation_targets as recipient
    on recipient.invitation_id = invitation.id
  where account.id = p_user_id
    and account.email_confirmed_at is not null
    and account.deleted_at is null
    and coalesce(recipient.target_user_id, p_user_id) = p_user_id
    and (
      (
        invitation.identity_mode = 'crew_id'
        and profile.user_id = p_user_id
      )
      or (
        invitation.identity_mode = 'email'
        and lower(btrim(invitation.invited_email)) =
          lower(btrim(account.email))
      )
    )
  order by invitation.created_at desc;
$function$;

revoke all on function
  private.bluedeck_release_invited_membership(uuid, uuid),
  private.bluedeck_issue_crew_invitation_core(
    uuid, uuid, text, text, text, text, text, text
  )
from public, anon, authenticated, service_role;

revoke all on function
  public.bluedeck_issue_crew_invitation(
    uuid, uuid, text, text, text, text, text, text
  ),
  public.bluedeck_cancel_crew_invitation(uuid, uuid),
  public.bluedeck_renew_crew_invitation(uuid, uuid, text, text),
  public.bluedeck_decline_crew_invitation(text, uuid),
  public.bluedeck_list_crew_invitations(uuid)
from public, anon, authenticated;

grant execute on function
  public.bluedeck_issue_crew_invitation(
    uuid, uuid, text, text, text, text, text, text
  ),
  public.bluedeck_cancel_crew_invitation(uuid, uuid),
  public.bluedeck_renew_crew_invitation(uuid, uuid, text, text),
  public.bluedeck_decline_crew_invitation(text, uuid),
  public.bluedeck_list_crew_invitations(uuid)
to service_role;

-- 3. Leaving a yacht --------------------------------------------------------

-- The dates of a stay follow the membership itself, whoever ends it.
create function private.bluedeck_set_membership_dates()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'pg_catalog'
as $function$
declare
  is_active boolean := lower(btrim(coalesce(new.status, ''))) = 'active';
  was_active boolean := false;
begin
  if tg_op = 'UPDATE' then
    was_active := lower(btrim(coalesce(old.status, ''))) = 'active';
  end if;

  if is_active and not was_active then
    new.start_date := case
      when tg_op = 'INSERT' then coalesce(new.start_date, current_date)
      else current_date
    end;
    new.end_date := null;
  elsif was_active and not is_active then
    new.end_date := current_date;
  end if;

  -- Somebody who was on board before keeps the record of that stay until they
  -- accept: only then the position of the new invitation counts.
  if tg_op = 'UPDATE' and not is_active and old.start_date is not null then
    new.position := old.position;
    new.department := old.department;
  end if;
  return new;
end;
$function$;

revoke all on function private.bluedeck_set_membership_dates()
  from public, anon, authenticated, service_role;

update public.yacht_crew_memberships
set start_date = created_at::date
where lower(btrim(coalesce(status, ''))) not in ('invited', 'pending')
  and start_date is null
  and created_at is not null;

create trigger yacht_membership_10_dates
before insert or update of status on public.yacht_crew_memberships
for each row execute function private.bluedeck_set_membership_dates();

-- 4. The saved IMO crew list ------------------------------------------------

-- One list per yacht. It holds passport details, so only the server reads it,
-- after it has checked that the caller is the registered captain.
create table public.yacht_imo_crew_lists (
  yacht_id uuid primary key
    references public.yachts (id) on delete cascade,
  draft jsonb not null,
  revision integer not null default 1,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default statement_timestamp(),
  constraint yacht_imo_crew_lists_revision_check check (revision >= 1),
  constraint yacht_imo_crew_lists_draft_check check (
    jsonb_typeof(draft) = 'object'
    and jsonb_typeof(draft -> 'crew') = 'array'
    and jsonb_array_length(draft -> 'crew') <= 200
    and octet_length(draft::text) <= 1048576
  )
);

alter table public.yacht_imo_crew_lists enable row level security;
revoke all on table public.yacht_imo_crew_lists
  from public, anon, authenticated, service_role;

-- The rows of a list that may be kept. A row that was copied from the crew has
-- the id 'crew-<profile id>' and goes when that person has left the yacht; what
-- the captain typed in stays.
create function private.bluedeck_imo_rows_on_board(p_yacht_id uuid, p_rows jsonb)
 returns jsonb
 language sql
 stable
 security definer
 set search_path to 'pg_catalog', 'public'
as $function$
  select coalesce(
    jsonb_agg(member.value order by member.ordinality),
    '[]'::jsonb
  )
  from jsonb_array_elements(p_rows)
    with ordinality as member(value, ordinality)
  where coalesce(member.value ->> 'id', '') !~
      '^crew-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    or exists (
      select 1
      from public.yacht_crew_memberships as membership
      where membership.yacht_id = p_yacht_id
        and 'crew-' || membership.crew_profile_id::text = member.value ->> 'id'
        and lower(btrim(coalesce(membership.status, ''))) = 'active'
    );
$function$;

-- Whoever leaves takes their passport details along, however the stay ends.
create function private.bluedeck_forget_former_crew()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'private'
as $function$
begin
  if lower(btrim(coalesce(old.status, ''))) = 'active' then
    update public.yacht_imo_crew_lists as list
    set draft = jsonb_set(
          list.draft,
          '{crew}',
          private.bluedeck_imo_rows_on_board(list.yacht_id, list.draft -> 'crew')
        ),
        revision = list.revision + 1,
        updated_at = statement_timestamp()
    where list.yacht_id = old.yacht_id
      and list.draft -> 'crew' <>
        private.bluedeck_imo_rows_on_board(list.yacht_id, list.draft -> 'crew');
  end if;
  return null;
end;
$function$;

revoke all on function
  private.bluedeck_imo_rows_on_board(uuid, jsonb),
  private.bluedeck_forget_former_crew()
from public, anon, authenticated, service_role;

create trigger yacht_membership_20_forget_former_crew
after update of status or delete on public.yacht_crew_memberships
for each row execute function private.bluedeck_forget_former_crew();

create function public.bluedeck_read_imo_crew_list(
  p_actor_user_id uuid,
  p_yacht_id uuid
)
 returns jsonb
 language sql
 stable
 security definer
 set search_path to 'pg_catalog', 'public'
as $function$
  select jsonb_build_object(
    'draft', list.draft,
    'revision', list.revision,
    'updated_at', list.updated_at
  )
  from public.yacht_imo_crew_lists as list
  inner join public.yachts as yacht
    on yacht.id = list.yacht_id
   and yacht.owner_id = p_actor_user_id
  where list.yacht_id = p_yacht_id;
$function$;

create function public.bluedeck_save_imo_crew_list(
  p_actor_user_id uuid,
  p_yacht_id uuid,
  p_draft jsonb,
  p_expected_revision integer
)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  saved public.yacht_imo_crew_lists%rowtype;
  kept jsonb;
begin
  perform 1
  from public.yachts as yacht
  where yacht.id = p_yacht_id
    and yacht.owner_id = p_actor_user_id
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select list.*
  into saved
  from public.yacht_imo_crew_lists as list
  where list.yacht_id = p_yacht_id
  for update;

  kept := jsonb_set(
    p_draft,
    '{crew}',
    private.bluedeck_imo_rows_on_board(p_yacht_id, p_draft -> 'crew')
  );

  -- Two open windows must not silently undo each other. A list that is saved
  -- already was sent again because its answer never arrived.
  if coalesce(saved.revision, 0) <> coalesce(p_expected_revision, 0) then
    if saved.draft = kept then
      return jsonb_build_object(
        'ok', true,
        'revision', saved.revision,
        'updated_at', saved.updated_at
      );
    end if;
    return jsonb_build_object(
      'ok', false,
      'reason', 'changed',
      'revision', coalesce(saved.revision, 0)
    );
  end if;

  insert into public.yacht_imo_crew_lists as list (
    yacht_id, draft, revision, updated_by, updated_at
  )
  values (
    p_yacht_id, kept, 1, p_actor_user_id, statement_timestamp()
  )
  on conflict (yacht_id) do update
  set draft = excluded.draft,
      revision = list.revision + 1,
      updated_by = excluded.updated_by,
      updated_at = excluded.updated_at
  returning * into saved;

  return jsonb_build_object(
    'ok', true,
    'revision', saved.revision,
    'updated_at', saved.updated_at
  );
end;
$function$;

create function public.bluedeck_end_yacht_membership(
  p_actor_user_id uuid,
  p_membership_id uuid
)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  target record;
  open_checklists integer;
begin
  -- The hourly job that repeats checklists takes the same lock first.
  perform pg_advisory_xact_lock(
    hashtextextended('bluedeck:recurring-checklists', 0)
  );

  select
    membership.id,
    membership.yacht_id,
    membership.crew_profile_id,
    membership.status,
    yacht.owner_id,
    profile.user_id as member_user_id
  into target
  from public.yacht_crew_memberships as membership
  inner join public.yachts as yacht
    on yacht.id = membership.yacht_id
  inner join public.crew_profiles as profile
    on profile.id = membership.crew_profile_id
  where membership.id = p_membership_id
  for update of membership;

  if not found
    or p_actor_user_id is null
    or (
      target.owner_id is distinct from p_actor_user_id
      and target.member_user_id is distinct from p_actor_user_id
    )
  then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if lower(btrim(coalesce(target.status, ''))) <> 'active' then
    return jsonb_build_object('ok', false, 'reason', 'not_active');
  end if;

  update public.yacht_crew_memberships
  set status = 'inactive'
  where id = target.id;

  update public.yacht_checklists
  set recurrence_enabled = false
  where yacht_id = target.yacht_id
    and assigned_to = target.crew_profile_id
    and recurrence_enabled is true;

  select count(*)::integer
  into open_checklists
  from public.yacht_checklists as checklist
  where checklist.yacht_id = target.yacht_id
    and checklist.assigned_to = target.crew_profile_id
    and lower(btrim(coalesce(checklist.status, ''))) = 'open';

  return jsonb_build_object(
    'ok', true,
    'left_by_member', target.member_user_id is not distinct from p_actor_user_id,
    'open_checklists', open_checklists
  );
end;
$function$;

-- 5. Deleting a yacht -------------------------------------------------------

-- These links were set to delete the profile and the certificates of a crew
-- member together with the yacht. They belong to the person, not to the yacht.
alter table public.crew_profiles
  drop constraint crew_profiles_yacht_id_fkey,
  add constraint crew_profiles_yacht_id_fkey
    foreign key (yacht_id) references public.yachts (id) on delete set null;
alter table public.crew_documents
  drop constraint crew_documents_yacht_id_fkey,
  add constraint crew_documents_yacht_id_fkey
    foreign key (yacht_id) references public.yachts (id) on delete set null;

alter table private.bluedeck_storage_deletion_queue
  drop constraint bluedeck_storage_deletion_queue_bucket_check,
  drop constraint bluedeck_storage_deletion_queue_reason_check;
alter table private.bluedeck_storage_deletion_queue
  add constraint bluedeck_storage_deletion_queue_bucket_check check (
    bucket_id in (
      'crew-documents', 'crew-portfolio', 'documents', 'task-photos',
      'yacht-documents', 'yacht-photos'
    )
  ),
  add constraint bluedeck_storage_deletion_queue_reason_check check (
    reason in (
      'canonical_path_repair', 'checklist_retention', 'legacy_task_orphan',
      'checklist_deleted', 'document_deleted', 'yacht_deleted',
      'account_deleted'
    )
  );

-- Deleting a row through the data API would leave its files behind.
drop policy bluedeck_yachts_delete_owner on public.yachts;
revoke delete on table public.yachts from authenticated;

create function public.bluedeck_delete_yacht(
  p_actor_user_id uuid,
  p_yacht_id uuid,
  p_confirmation text
)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'private', 'storage'
as $function$
declare
  target record;
  queued_files integer;
begin
  perform pg_advisory_xact_lock(
    hashtextextended('bluedeck:recurring-checklists', 0)
  );

  select yacht.id, yacht.name, yacht.owner_id
  into target
  from public.yachts as yacht
  where yacht.id = p_yacht_id
    and yacht.owner_id = p_actor_user_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if btrim(coalesce(p_confirmation, '')) <> btrim(coalesce(target.name, ''))
    and lower(btrim(coalesce(p_confirmation, ''))) <>
      lower(btrim(coalesce(target.name, '')))
  then
    return jsonb_build_object('ok', false, 'reason', 'name_mismatch');
  end if;
  -- Nothing disappears while an administrator is looking at an account.
  if private.bluedeck_is_captain_paused(target.owner_id) then
    return jsonb_build_object('ok', false, 'reason', 'paused');
  end if;

  insert into private.bluedeck_storage_deletion_queue (
    storage_object_id, bucket_id, object_name, reason, source_id
  )
  select object.id, object.bucket_id, object.name, 'yacht_deleted', target.id
  from storage.objects as object
  where (
      (
        object.bucket_id in ('documents', 'task-photos', 'yacht-documents')
        and object.name like target.id::text || '/%'
      )
      or (
        object.bucket_id = 'yacht-photos'
        and object.name like
          target.owner_id::text || '/' || target.id::text || '/%'
      )
    )
    and char_length(object.name) <= 1024
    and position('..' in object.name) = 0
    and object.name ~ '^[A-Za-z0-9][A-Za-z0-9._/-]*$'
  on conflict (storage_object_id) do nothing;
  get diagnostics queued_files = row_count;

  -- Keep the used task identifiers while their yacht is still visible, as the
  -- retention job does.
  insert into private.bluedeck_checklist_item_tombstones (
    item_id, yacht_id, deleted_by, source
  )
  select item.id, target.id, null, 'item-delete'
  from public.yacht_checklist_items as item
  inner join public.yacht_checklists as checklist
    on checklist.id = item.checklist_id
  where checklist.yacht_id = target.id
  on conflict (item_id) do nothing;

  delete from public.crew_profiles as profile
  using private.crew_invitation_placeholders as placeholder
  where placeholder.yacht_id = target.id
    and profile.id = placeholder.crew_profile_id
    and profile.user_id is null;

  delete from public.yachts where id = target.id;

  return jsonb_build_object('ok', true, 'files', queued_files);
end;
$function$;

revoke all on function
  public.bluedeck_read_imo_crew_list(uuid, uuid),
  public.bluedeck_save_imo_crew_list(uuid, uuid, jsonb, integer),
  public.bluedeck_end_yacht_membership(uuid, uuid),
  public.bluedeck_delete_yacht(uuid, uuid, text)
from public, anon, authenticated;

grant execute on function
  public.bluedeck_read_imo_crew_list(uuid, uuid),
  public.bluedeck_save_imo_crew_list(uuid, uuid, jsonb, integer),
  public.bluedeck_end_yacht_membership(uuid, uuid),
  public.bluedeck_delete_yacht(uuid, uuid, text)
to service_role;

-- 6. Checklists -------------------------------------------------------------

-- Only the captain hands out work. The crew complete what they were given;
-- until now they could also add checklists and tasks through the data API.
alter policy bluedeck_checklists_insert_authorized
on public.yacht_checklists
with check (
  lower(btrim(coalesce(status, ''))) = 'open'
  and completed_at is null
  and private.bluedeck_is_yacht_manager(yacht_id)
);

create or replace function private.bluedeck_can_insert_checklist_item(
  p_checklist_id uuid
)
 returns boolean
 language sql
 stable
 security definer
 set search_path to 'pg_catalog', 'public', 'private'
as $function$
  select
    auth.uid() is not null
    and p_checklist_id is not null
    and exists (
      select 1
      from public.yacht_checklists as checklist
      where checklist.id = p_checklist_id
        and lower(btrim(coalesce(checklist.status, ''))) = 'open'
        and checklist.completed_at is null
        and private.bluedeck_is_yacht_manager(checklist.yacht_id)
    );
$function$;

-- Saves the checklist and its tasks together. It runs with the permissions of
-- the captain, so every existing rule and guard still applies.
create function public.bluedeck_create_checklist(
  p_checklist jsonb,
  p_tasks jsonb
)
 returns uuid
 language plpgsql
 security invoker
 set search_path to 'pg_catalog', 'public'
as $function$
declare
  new_checklist_id uuid := gen_random_uuid();
begin
  if jsonb_typeof(p_checklist) is distinct from 'object'
    or jsonb_typeof(p_tasks) is distinct from 'array'
    or jsonb_array_length(p_tasks) not between 1 and 200
  then
    raise exception using
      errcode = '22023',
      message = 'A checklist needs between 1 and 200 tasks.';
  end if;

  insert into public.yacht_checklists (
    id,
    yacht_id,
    title,
    department,
    checklist_type,
    assigned_to,
    due_date,
    status,
    recurrence_enabled,
    recurrence_time_zone,
    items
  )
  values (
    new_checklist_id,
    (p_checklist ->> 'yacht_id')::uuid,
    btrim(p_checklist ->> 'title'),
    btrim(p_checklist ->> 'department'),
    btrim(p_checklist ->> 'checklist_type'),
    (p_checklist ->> 'assigned_to')::uuid,
    (p_checklist ->> 'due_date')::date,
    'open',
    coalesce((p_checklist ->> 'recurrence_enabled')::boolean, false),
    p_checklist ->> 'recurrence_time_zone',
    p_checklist -> 'items'
  );

  -- Tasks keep the order in which the captain wrote them.
  insert into public.yacht_checklist_items (
    id,
    checklist_id,
    task_text,
    completed,
    note,
    created_at
  )
  select
    coalesce((task.value ->> 'id')::uuid, gen_random_uuid()),
    new_checklist_id,
    btrim(task.value ->> 'text'),
    false,
    case
      when nullif(btrim(coalesce(task.value ->> 'before_photo', '')), '')
        is not null
      then jsonb_build_object(
        'before_photo_url',
        task.value ->> 'before_photo'
      )::text
    end,
    statement_timestamp()
      + interval '1 microsecond' * (task.ordinality - 1)::double precision
  from jsonb_array_elements(p_tasks) with ordinality as task(value, ordinality)
  order by task.ordinality;

  return new_checklist_id;
end;
$function$;

revoke all on function public.bluedeck_create_checklist(jsonb, jsonb)
  from public, anon;
grant execute on function public.bluedeck_create_checklist(jsonb, jsonb)
  to authenticated, service_role;

-- The newest copy of every checklist that keeps repeating on a yacht. The
-- caller has checked that the captain is asking.
create function public.bluedeck_newest_repeating_checklists(p_yacht_id uuid)
 returns uuid[]
 language sql
 stable
 security invoker
 set search_path to 'pg_catalog', 'public'
as $function$
  select coalesce(array_agg(newest.id), array[]::uuid[])
  from public.yacht_checklists as pattern
  cross join lateral (
    select copy.id
    from public.yacht_checklists as copy
    where copy.yacht_id = pattern.yacht_id
      and (copy.id = pattern.id or copy.recurring_from = pattern.id)
    order by copy.created_at desc, copy.id
    limit 1
  ) as newest
  where pattern.yacht_id = p_yacht_id
    and pattern.recurrence_enabled is true;
$function$;

revoke all on function public.bluedeck_newest_repeating_checklists(uuid)
  from public, anon, authenticated;
grant execute on function public.bluedeck_newest_repeating_checklists(uuid)
  to service_role;

-- The stored photos of a checklist: the crew's proof lies in the folder of its
-- task, and a reference photo is tied to every task that shows it.
create function private.bluedeck_checklist_photos(p_checklist_id uuid)
 returns table (object_id uuid, object_name text)
 language sql
 stable
 security definer
 set search_path to 'pg_catalog', 'public', 'private', 'storage'
as $function$
  select object.id, object.name
  from (
    select stored.id, stored.name
    from public.yacht_checklists as checklist
    inner join public.yacht_checklist_items as item
      on item.checklist_id = checklist.id
    inner join storage.objects as stored
      on stored.bucket_id = 'task-photos'
     and stored.name >= checklist.yacht_id::text || '/' || item.id::text || '/'
     and stored.name < checklist.yacht_id::text || '/' || item.id::text || '0'
    where checklist.id = p_checklist_id
    union
    select stored.id, stored.name
    from public.yacht_checklist_items as item
    inner join private.bluedeck_task_photo_bindings as binding
      on binding.item_id = item.id
    inner join storage.objects as stored
      on stored.bucket_id = 'task-photos'
     and stored.name = binding.object_name
    where item.checklist_id = p_checklist_id
  ) as object
  where char_length(object.name) <= 1024
    and position('..' in object.name) = 0
    and object.name ~ '^[A-Za-z0-9][A-Za-z0-9._/-]*$'
    -- Copies of a checklist share its reference photos.
    and not exists (
      select 1
      from private.bluedeck_task_photo_bindings as binding
      inner join public.yacht_checklist_items as item
        on item.id = binding.item_id
      where binding.object_name = object.name
        and item.checklist_id <> p_checklist_id
    );
$function$;

revoke all on function private.bluedeck_checklist_photos(uuid)
  from public, anon, authenticated, service_role;

create function public.bluedeck_change_checklist(
  p_actor_user_id uuid,
  p_checklist_id uuid,
  p_action text,
  p_due_date date default null,
  p_task_ids uuid[] default null,
  p_note text default null
)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'private', 'storage'
as $function$
declare
  target public.yacht_checklists%rowtype;
  series_id uuid;
  task_ids uuid[] := array(
    select distinct task_id
    from unnest(coalesce(p_task_ids, array[]::uuid[])) as chosen(task_id)
    where task_id is not null
  );
  return_note text := nullif(btrim(coalesce(p_note, '')), '');
  current_status text;
  affected integer;
begin
  if p_action is null
    or p_action not in ('set_due_date', 'stop_repeating', 'send_back', 'delete')
    or char_length(coalesce(return_note, '')) > 500
  then
    raise exception using
      errcode = '22023',
      message = 'Invalid checklist change.';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('bluedeck:recurring-checklists', 0)
  );

  select checklist.*
  into target
  from public.yacht_checklists as checklist
  inner join public.yachts as yacht
    on yacht.id = checklist.yacht_id
   and yacht.owner_id = p_actor_user_id
  where checklist.id = p_checklist_id
  for update of checklist;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  current_status := lower(btrim(coalesce(target.status, '')));
  series_id := coalesce(
    private.bluedeck_recurring_parent(target.recurring_from, target.items),
    target.id
  );

  if p_action = 'stop_repeating' then
    update public.yacht_checklists
    set recurrence_enabled = false
    where id = series_id
      and yacht_id = target.yacht_id
      and recurrence_enabled is true;
    get diagnostics affected = row_count;
    return jsonb_build_object('ok', true, 'changed', affected > 0);
  end if;

  if p_action = 'set_due_date' then
    if current_status <> 'open' then
      return jsonb_build_object('ok', false, 'reason', 'not_open');
    end if;
    -- Every copy of a repeating checklist has the date of its own period.
    if target.recurrence_enabled or target.recurrence_period is not null then
      return jsonb_build_object('ok', false, 'reason', 'repeating');
    end if;
    update public.yacht_checklists
    set due_date = p_due_date
    where id = target.id;
    return jsonb_build_object('ok', true);
  end if;

  if p_action = 'send_back' then
    if current_status <> 'completed' then
      return jsonb_build_object('ok', false, 'reason', 'not_completed');
    end if;
    if target.completed_at is null
      or target.completed_at < statement_timestamp() - interval '30 days'
    then
      return jsonb_build_object('ok', false, 'reason', 'too_old');
    end if;
    if not private.bluedeck_lock_active_checklist_assignee(
      target.yacht_id,
      target.assigned_to
    ) then
      return jsonb_build_object('ok', false, 'reason', 'assignee_left');
    end if;
    if cardinality(task_ids) = 0
      or cardinality(task_ids) <> (
        select count(*)
        from public.yacht_checklist_items as item
        where item.checklist_id = target.id
          and item.id = any(task_ids)
      )
    then
      return jsonb_build_object('ok', false, 'reason', 'invalid_tasks');
    end if;
    if (
      select count(*)
      from public.yacht_checklists as checklist
      where checklist.yacht_id = target.yacht_id
        and lower(btrim(coalesce(checklist.status, ''))) = 'open'
    ) >= 250 then
      return jsonb_build_object('ok', false, 'reason', 'open_limit');
    end if;

    update public.yacht_checklist_items
    set completed = false,
        completed_at = null,
        completed_by = null
    where checklist_id = target.id
      and id = any(task_ids);

    update public.yacht_checklists
    set status = 'open',
        completed_at = null,
        items = (
          case
            when jsonb_typeof(target.items) = 'object' then target.items
            else '{}'::jsonb
          end - 'returned_note'
        ) || jsonb_strip_nulls(jsonb_build_object(
          'returned_at', statement_timestamp(),
          'returned_note', return_note
        ))
    where id = target.id;
    return jsonb_build_object('ok', true, 'tasks', cardinality(task_ids));
  end if;

  -- Completed work is a record for both sides and stays until its storage
  -- period ends.
  if current_status <> 'open' then
    return jsonb_build_object('ok', false, 'reason', 'not_open');
  end if;

  -- The hourly job must not hand out the same day, week or month again.
  if target.recurrence_period is not null then
    update public.yacht_checklists as root
    set items = root.items || jsonb_build_object(
      'skipped_period',
      greatest(
        coalesce(root.items ->> 'skipped_period', ''),
        target.recurrence_period
      )
    )
    where root.id = series_id
      and root.yacht_id = target.yacht_id
      and root.recurrence_enabled is true
      and jsonb_typeof(root.items) = 'object';
  end if;

  insert into private.bluedeck_storage_deletion_queue (
    storage_object_id, bucket_id, object_name, reason, source_id
  )
  select
    photo.object_id, 'task-photos', photo.object_name, 'checklist_deleted',
    target.id
  from private.bluedeck_checklist_photos(target.id) as photo
  on conflict (storage_object_id) do nothing;

  insert into private.bluedeck_checklist_item_tombstones (
    item_id, yacht_id, deleted_by, source
  )
  select item.id, target.yacht_id, null, 'item-delete'
  from public.yacht_checklist_items as item
  where item.checklist_id = target.id
  on conflict (item_id) do nothing;

  delete from public.yacht_checklists where id = target.id;
  return jsonb_build_object('ok', true);
end;
$function$;

revoke all on function public.bluedeck_change_checklist(
  uuid, uuid, text, date, uuid[], text
) from public, anon, authenticated;
grant execute on function public.bluedeck_change_checklist(
  uuid, uuid, text, date, uuid[], text
) to service_role;

-- Crew members open their own checklists, across every yacht.
create index yacht_checklists_assigned_to_idx
  on public.yacht_checklists (assigned_to, created_at desc)
  where assigned_to is not null;

-- A weekly or monthly checklist is due at the end of its week or month, not
-- on the day it was handed out.
create function private.bluedeck_recurrence_period_end(
  p_frequency text,
  p_day date
)
 returns date
 language sql
 immutable
 set search_path to 'pg_catalog'
as $function$
  select case p_frequency
    when 'weekly' then p_day + (7 - extract(isodow from p_day)::integer)
    when 'monthly' then
      (date_trunc('month', p_day::timestamp) + interval '1 month - 1 day')::date
    else p_day
  end;
$function$;

revoke all on function private.bluedeck_recurrence_period_end(text, date)
  from public, anon, authenticated, service_role;

-- The guards of this table let the server change a date, but not whichever
-- role happens to run this file.
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
update public.yacht_checklists as checklist
set due_date = private.bluedeck_recurrence_period_end(
  private.bluedeck_recurring_frequency(checklist.items),
  checklist.due_date
)
where checklist.status = 'open'
  and checklist.recurrence_period is not null
  and checklist.due_date is not null
  and private.bluedeck_recurring_frequency(checklist.items)
    in ('weekly', 'monthly');
select set_config('request.jwt.claims', '', true);

create or replace function private.bluedeck_renew_recurring_checklists(p_now timestamp with time zone DEFAULT statement_timestamp())
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
 SET "TimeZone" TO 'UTC'
AS $function$
declare
  -- A crew that is away does not collect an endless pile of missed lists.
  maximum_open_per_series constant integer := 31;
  source_record record;
  renewal_result jsonb;
  source_zone text;
  source_day date;
  current_day date;
  period_key text;
  open_in_series integer;
  created_count integer := 0;
  skipped_count integer := 0;
  disabled_count integer := 0;
begin
  perform pg_advisory_xact_lock(
    hashtextextended('bluedeck:recurring-checklists', 0)
  );

  if exists (
    select 1
    from public.yacht_checklists as checklist
    where checklist.recurrence_enabled is true
      and (
        private.bluedeck_recurring_parent(
          checklist.recurring_from,
          checklist.items
        ) is not null
        or checklist.recurrence_period is not null
        or private.bluedeck_recurring_frequency(checklist.items) is null
        or not private.bluedeck_valid_recurrence_template_for_yacht(
          checklist.recurrence_template,
          checklist.yacht_id
        )
        or checklist.recurrence_key is distinct from
          private.bluedeck_recurring_key(checklist.id)
      )
  ) then
    raise exception using
      errcode = 'P0001',
      message = 'Invalid enabled recurring checklist source metadata.';
  end if;

  update public.yacht_checklists as checklist
  set recurrence_enabled = false
  where checklist.recurrence_enabled is true
    and not private.bluedeck_has_active_checklist_assignee(
      checklist.yacht_id,
      checklist.assigned_to
    );
  get diagnostics disabled_count = row_count;

  for source_record in
    select
      checklist.id,
      checklist.created_at,
      checklist.due_date,
      checklist.recurrence_time_zone,
      checklist.items ->> 'skipped_period' as skipped_period,
      private.bluedeck_recurring_frequency(checklist.items) as frequency
    from public.yacht_checklists as checklist
    where checklist.recurrence_enabled is true
      and private.bluedeck_recurring_parent(
        checklist.recurring_from,
        checklist.items
      ) is null
      and private.bluedeck_recurring_frequency(checklist.items) is not null
      and private.bluedeck_valid_recurrence_template_for_yacht(
        checklist.recurrence_template,
        checklist.yacht_id
      )
      and private.bluedeck_has_active_checklist_assignee(
        checklist.yacht_id,
        checklist.assigned_to
      )
    order by checklist.id
  loop
    source_zone := coalesce(source_record.recurrence_time_zone, 'UTC');
    current_day := (p_now at time zone source_zone)::date;
    source_day := (source_record.created_at at time zone source_zone)::date;
    period_key := private.bluedeck_recurrence_period_key(
      source_record.frequency,
      current_day
    );

    -- The first checklist of a series is itself the one for its own period,
    -- and the captain may have deleted the one for this period.
    if period_key = source_record.skipped_period
      or period_key = private.bluedeck_recurrence_period_key(
        source_record.frequency,
        source_day
      )
      or period_key = private.bluedeck_recurrence_period_key(
        source_record.frequency,
        source_record.due_date
      )
    then
      skipped_count := skipped_count + 1;
      continue;
    end if;

    select count(*)::integer
    into open_in_series
    from public.yacht_checklists as checklist
    where checklist.recurring_from = source_record.id
      and lower(btrim(coalesce(checklist.status, ''))) = 'open';

    if open_in_series >= maximum_open_per_series then
      skipped_count := skipped_count + 1;
      continue;
    end if;

    begin
      renewal_result := public.bluedeck_create_recurring_checklist(
        source_record.id,
        period_key,
        private.bluedeck_recurrence_period_end(
          source_record.frequency,
          current_day
        )
      );
    exception
      when program_limit_exceeded then
        -- This yacht holds as many checklists as BlueDeck keeps. The other
        -- yachts still receive theirs.
        skipped_count := skipped_count + 1;
        continue;
    end;

    if coalesce((renewal_result ->> 'ok')::boolean, false)
      is distinct from true
    then
      raise exception using
        errcode = 'P0001',
        message = format(
          'Recurring checklist %s failed: %s',
          source_record.id,
          coalesce(renewal_result ->> 'reason', 'unknown_error')
        );
    end if;

    if coalesce((renewal_result ->> 'created')::boolean, false) then
      created_count := created_count + 1;
    else
      skipped_count := skipped_count + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'ok', true,
    'created', created_count,
    'skipped', skipped_count,
    'disabled', disabled_count,
    'renewed_at', p_now
  );
end;
$function$
;

-- 7. Storage periods --------------------------------------------------------

create or replace function private.bluedeck_run_retention_database_phase(p_checklist_limit integer DEFAULT 200, p_orphan_limit integer DEFAULT 500, p_invitation_limit integer DEFAULT 500)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private', 'storage'
AS $function$
declare
  checklist_limit integer := least(greatest(coalesce(p_checklist_limit, 200), 1), 500);
  orphan_limit integer := least(greatest(coalesce(p_orphan_limit, 500), 1), 1000);
  invitation_limit integer := least(greatest(coalesce(p_invitation_limit, 500), 1), 1000);
  target record;
  purged_checklists integer := 0;
  queued_objects integer := 0;
  purged_invitations integer := 0;
  affected integer;
begin
  for target in
    select checklist.id
    from public.yacht_checklists as checklist
    where lower(btrim(coalesce(checklist.status, ''))) = 'completed'
      and checklist.completed_at is not null
      and checklist.completed_at < statement_timestamp() - interval '6 months'
      -- The first checklist of a series is the pattern for the next ones.
      and checklist.recurrence_enabled is not true
    order by checklist.completed_at, checklist.id
    for update skip locked
    limit checklist_limit
  loop
    insert into private.bluedeck_storage_deletion_queue (
      storage_object_id,
      bucket_id,
      object_name,
      reason,
      source_id
    )
    select
      photo.object_id,
      'task-photos',
      photo.object_name,
      'checklist_retention',
      target.id
    from private.bluedeck_checklist_photos(target.id) as photo
    on conflict (storage_object_id) do nothing;

    get diagnostics affected = row_count;
    queued_objects := queued_objects + affected;

    -- Preserve the immutable task identifier and its yacht while the parent is
    -- still visible. A cascade delete may otherwise make the child trigger's
    -- parent lookup return NULL.
    insert into private.bluedeck_checklist_item_tombstones (
      item_id,
      yacht_id,
      deleted_by,
      source
    )
    select
      item.id,
      checklist.yacht_id,
      null,
      'item-delete'
    from public.yacht_checklist_items as item
    inner join public.yacht_checklists as checklist
      on checklist.id = item.checklist_id
    where checklist.id = target.id
    on conflict (item_id) do nothing;

    delete from public.yacht_checklists as checklist
    where checklist.id = target.id;

    get diagnostics affected = row_count;
    purged_checklists := purged_checklists + affected;
  end loop;

  -- A running series keeps its first checklist, but not what the crew added
  -- to it: names and proof photos go after the same six months.
  for target in
    select checklist.id, checklist.recurrence_template
    from public.yacht_checklists as checklist
    where lower(btrim(coalesce(checklist.status, ''))) = 'completed'
      and checklist.completed_at < statement_timestamp() - interval '6 months'
      and checklist.recurrence_enabled is true
      and exists (
        select 1
        from public.yacht_checklist_items as item
        where item.checklist_id = checklist.id
          and (
            item.completed_by is not null
            or position('after' in coalesce(item.note, '')) > 0
          )
      )
    order by checklist.completed_at, checklist.id
    for update skip locked
    limit checklist_limit
  loop
    insert into private.bluedeck_storage_deletion_queue (
      storage_object_id,
      bucket_id,
      object_name,
      reason,
      source_id
    )
    select
      photo.object_id,
      'task-photos',
      photo.object_name,
      'checklist_retention',
      target.id
    from private.bluedeck_checklist_photos(target.id) as photo
    where not exists (
      select 1
      from jsonb_array_elements(target.recurrence_template) as pattern(value)
      where private.bluedeck_task_photo_reference_path(
        pattern.value ->> 'before_photo_url'
      ) = photo.object_name
    )
    on conflict (storage_object_id) do nothing;

    get diagnostics affected = row_count;
    queued_objects := queued_objects + affected;

    update public.yacht_checklist_items as item
    set completed_by = null,
        note = (
          select jsonb_build_object(
            'before_photo_url',
            pattern.value ->> 'before_photo_url'
          )::text
          from jsonb_array_elements(target.recurrence_template)
            as pattern(value)
          where pattern.value ->> 'source_item_id' = item.id::text
            and pattern.value ? 'before_photo_url'
          limit 1
        )
    where item.checklist_id = target.id;
  end loop;

  insert into private.bluedeck_storage_deletion_queue (
    storage_object_id,
    bucket_id,
    object_name,
    reason,
    source_id
  )
  select
    object.id,
    object.bucket_id,
    object.name,
    'legacy_task_orphan',
    tombstone.item_id
  from storage.objects as object
  inner join private.bluedeck_checklist_item_tombstones as tombstone
    on tombstone.item_id = private.bluedeck_storage_path_task_id(object.name)
  where object.bucket_id = 'task-photos'
    and object.created_at < statement_timestamp() - interval '30 days'
    and not exists (
      select 1
      from private.bluedeck_storage_deletion_queue as queued
      where queued.storage_object_id = object.id
    )
    and not exists (
      select 1
      from private.bluedeck_task_photo_bindings as binding
      where binding.object_name = object.name
    )
  order by object.created_at, object.id
  limit orphan_limit
  on conflict (storage_object_id) do nothing;

  get diagnostics affected = row_count;
  queued_objects := queued_objects + affected;

  with expired as (
    select invitation.id
    from public.crew_invitations as invitation
    where (
      lower(btrim(invitation.status)) = 'pending'
      and invitation.expires_at
        < statement_timestamp() - interval '30 days'
    ) or (
      lower(btrim(invitation.status)) <> 'pending'
      and greatest(
        invitation.created_at,
        invitation.expires_at,
        coalesce(invitation.accepted_at, '-infinity'::timestamptz),
        coalesce(invitation.revoked_at, '-infinity'::timestamptz),
        coalesce(invitation.declined_at, '-infinity'::timestamptz)
      )
        < statement_timestamp() - interval '1 year'
    )
    order by invitation.created_at, invitation.id
    for update skip locked
    limit invitation_limit
  )
  delete from public.crew_invitations as invitation
  using expired
  where invitation.id = expired.id;

  get diagnostics purged_invitations = row_count;

  -- Places that were reserved for people who never answered.
  perform private.bluedeck_release_invited_membership(
    membership.yacht_id,
    membership.crew_profile_id
  )
  from public.yacht_crew_memberships as membership
  where lower(btrim(coalesce(membership.status, ''))) in ('invited', 'pending')
    and membership.created_at < statement_timestamp() - interval '30 days'
    and not exists (
      select 1
      from public.crew_invitations as invitation
      where invitation.yacht_id = membership.yacht_id
        and invitation.crew_profile_id = membership.crew_profile_id
        and invitation.status in ('pending', 'expired')
    );

  -- Profiles that stood in for an invited person without an account.
  delete from public.crew_profiles as profile
  using private.crew_invitation_placeholders as placeholder
  where profile.id = placeholder.crew_profile_id
    and profile.user_id is null
    and not exists (
      select 1
      from public.crew_invitations as invitation
      where invitation.crew_profile_id = profile.id
        and invitation.status in ('pending', 'expired')
    )
    and not exists (
      select 1
      from public.yacht_crew_memberships as membership
      where membership.crew_profile_id = profile.id
        and lower(btrim(coalesce(membership.status, ''))) = 'active'
    );

  delete from private.bluedeck_checklist_item_tombstones as tombstone
  where tombstone.deleted_at < statement_timestamp() - interval '2 years'
    and not exists (
      select 1
      from storage.objects as object
      where object.bucket_id = 'task-photos'
        and private.bluedeck_storage_path_task_id(object.name) = tombstone.item_id
    );

  return jsonb_build_object(
    'purgedChecklists', purged_checklists,
    'queuedObjects', queued_objects,
    'purgedInvitations', purged_invitations
  );
end;
$function$
;

-- Daily checklists with photos fill 500 places in a few months, long before
-- the storage period ends. The limit of 1 GB for each yacht stays as it is.
do $change$
declare
  definition text := pg_get_functiondef(
    'private.bluedeck_guard_storage_resource_quota()'::regprocedure
  );
  changed text := replace(
    definition,
    E'quota_scope := \'task-photos\';\n      maximum_objects := 500;',
    E'quota_scope := \'task-photos\';\n      maximum_objects := 2500;'
  );
begin
  if changed = definition then
    raise exception 'The limit for task photos was not found.';
  end if;
  execute changed;
end;
$change$;

-- 8. Documents the crew can see ---------------------------------------------

update public.yacht_documents
set visibility = 'captain'
where visibility is distinct from 'captain';

alter table public.yacht_documents
  alter column visibility set default 'captain',
  alter column visibility set not null,
  add constraint yacht_documents_visibility_check
    check (visibility in ('captain', 'crew'));

-- The file goes together with its record, whoever deletes or replaces it. The
-- argument names the column whose value every stored path starts with.
create function private.bluedeck_queue_document_file()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'private', 'storage'
as $function$
declare
  path_owner text := to_jsonb(old) ->> tg_argv[0];
  stored_name text;
begin
  if tg_op = 'UPDATE' and new.file_url is not distinct from old.file_url then
    return null;
  end if;

  -- Early records hold the full address of the file, later ones its path.
  stored_name := regexp_replace(
    split_part(split_part(coalesce(old.file_url, ''), '?', 1), '#', 1),
    '^(https?://[^/]+/storage/v1/object/(public|sign|authenticated)/)?/?((crew-documents|documents|yacht-documents)/)?',
    ''
  );
  if path_owner is null or stored_name = '' then
    return null;
  end if;

  insert into private.bluedeck_storage_deletion_queue (
    storage_object_id, bucket_id, object_name, reason, source_id
  )
  select object.id, object.bucket_id, object.name, 'document_deleted', old.id
  from storage.objects as object
  where object.bucket_id in ('crew-documents', 'documents', 'yacht-documents')
    and object.name = stored_name
    and object.name like path_owner || '/%'
    and char_length(object.name) <= 1024
    and position('..' in object.name) = 0
    and object.name ~ '^[A-Za-z0-9][A-Za-z0-9._/-]*$'
    and not exists (
      select 1
      from public.yacht_documents as document
      where position(object.name in document.file_url) > 0
    )
    and not exists (
      select 1
      from public.crew_documents as document
      where position(object.name in document.file_url) > 0
    )
  on conflict (storage_object_id) do nothing;
  return null;
end;
$function$;

revoke all on function private.bluedeck_queue_document_file()
  from public, anon, authenticated;

create trigger bluedeck_queue_document_file
after delete or update of file_url on public.yacht_documents
for each row execute function private.bluedeck_queue_document_file('yacht_id');

create trigger bluedeck_queue_document_file
after delete or update of file_url on public.crew_documents
for each row
execute function private.bluedeck_queue_document_file('crew_profile_id');

commit;
