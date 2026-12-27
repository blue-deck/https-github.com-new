-- A member can leave BlueDeck and take their data along.
--
-- 1. Deleting an account removes everything that belongs to it in one step,
--    or nothing at all. What other people keep no longer names the member.
-- 2. The current password is checked here, with a limit that holds on every
--    server.
-- 3. A copy of one's own data comes from one consistent moment.
-- 4. Files that nothing shows any more, such as a replaced profile photo or
--    an upload that was never saved, are removed after two days.
-- 5. Early checklist tasks named the person who finished them by e-mail
--    address. They now hold the account, as all later ones do.
-- 6. Contact messages and old technical records get an end date.

begin;

-- Rather fail and try again than make members wait behind this migration.
set local lock_timeout = '5s';

insert into private.bluedeck_legal_versions (version, accepts_signups)
values ('2026-12-30', true);

-- 1. Deleting an account ----------------------------------------------------

alter table private.bluedeck_storage_deletion_queue
  drop constraint bluedeck_storage_deletion_queue_reason_check,
  add constraint bluedeck_storage_deletion_queue_reason_check check (
    reason in (
      'canonical_path_repair',
      'checklist_retention',
      'legacy_task_orphan',
      'checklist_deleted',
      'document_deleted',
      'yacht_deleted',
      'account_deleted',
      'unused_file'
    )
  );

-- Only the number of the account and the day. After a backup has been
-- restored, these accounts have to be deleted once more.
create table private.bluedeck_deleted_accounts (
  user_id uuid primary key,
  deleted_at timestamptz not null default statement_timestamp()
);
alter table private.bluedeck_deleted_accounts enable row level security;
revoke all on table private.bluedeck_deleted_accounts
  from public, anon, authenticated, service_role;

-- Until now a profile with a gallery photo could not be deleted at all: the
-- photo looked for the profile whose deletion had just taken it along.
create or replace function private.bluedeck_lock_crew_portfolio_media_parent()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  target_profile_id uuid;
begin
  for target_profile_id in
    select distinct requested_profile.profile_id
    from pg_catalog.unnest(array[
      case when tg_op <> 'INSERT' then old.crew_profile_id else null end,
      case when tg_op <> 'DELETE' then new.crew_profile_id else null end
    ]::uuid[]) as requested_profile(profile_id)
    where requested_profile.profile_id is not null
    order by requested_profile.profile_id
  loop
    perform profile.id
    from public.crew_profiles as profile
    where profile.id = target_profile_id
    for update;

    if not found and tg_op <> 'DELETE' then
      raise exception using
        errcode = '23503',
        message = 'Crew profile does not exist.';
    end if;
  end loop;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$function$;

-- What has to happen before the row of a yacht may go. Deleting one yacht and
-- deleting a whole account share it.
create function private.bluedeck_remove_yacht(p_yacht_id uuid)
returns integer
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private', 'storage'
as $function$
declare
  target record;
  queued_files integer;
begin
  select yacht.id, yacht.owner_id
  into target
  from public.yachts as yacht
  where yacht.id = p_yacht_id;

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
  delete from private.bluedeck_resource_quota_locks
  where resource_key = target.id::text;
  return queued_files;
end;
$function$;

revoke all on function private.bluedeck_remove_yacht(uuid)
  from public, anon, authenticated, service_role;

create or replace function public.bluedeck_delete_yacht(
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

  return jsonb_build_object(
    'ok', true,
    'files', private.bluedeck_remove_yacht(target.id)
  );
end;
$function$;

create function public.bluedeck_delete_account(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
set statement_timeout to '55s'
as $function$
declare
  account record;
  own_profile_id uuid;
  owned_yacht_id uuid;
  queued_files integer;
  affected integer;
begin
  -- The same lock as the job that renews checklists, taken before any row.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('bluedeck:recurring-checklists', 0)
  );

  select
    member.id,
    lower(btrim(coalesce(member.email, ''))) as email,
    coalesce(
      member.raw_app_meta_data -> 'bluedeck_admin' = 'true'::jsonb,
      false
    ) as is_administrator
  into account
  from auth.users as member
  where member.id = p_user_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  -- Without an administrator nobody could look after BlueDeck.
  if account.is_administrator then
    return jsonb_build_object('ok', false, 'reason', 'administrator');
  end if;

  select profile.id
  into own_profile_id
  from public.crew_profiles as profile
  where profile.user_id = account.id
  for update;

  -- The files go right after this step, once no record points at them.
  insert into private.bluedeck_storage_deletion_queue (
    storage_object_id, bucket_id, object_name, reason, source_id
  )
  select object.id, object.bucket_id, object.name, 'account_deleted', account.id
  from storage.objects as object
  where object.bucket_id in ('crew-portfolio', 'crew-documents', 'yacht-photos')
    and (
      object.name like account.id::text || '/%'
      or object.name like own_profile_id::text || '/%'
    )
    and char_length(object.name) <= 1024
    and position('..' in object.name) = 0
    and object.name ~ '^[A-Za-z0-9][A-Za-z0-9._/-]*$'
  on conflict (storage_object_id) do nothing;
  get diagnostics queued_files = row_count;

  -- The yachts of this account, with everything that was kept for them.
  for owned_yacht_id in
    select yacht.id
    from public.yachts as yacht
    where yacht.owner_id = account.id
    order by yacht.id
    for update
  loop
    affected := private.bluedeck_remove_yacht(owned_yacht_id);
    queued_files := queued_files + affected;
  end loop;

  -- Own job posts with the applications they received, and own applications.
  -- The lock keeps new applications out until the posts are gone.
  perform 1
  from public.job_posts as post
  where post.created_by = account.id
  order by post.id
  for update;

  delete from public.job_application_events as event
  using public.job_applications as application
  inner join public.job_posts as post
    on post.id = application.job_post_id
  where event.application_id = application.id
    and account.id in (application.applicant_user_id, post.created_by);
  delete from public.job_applications as application
  using public.job_posts as post
  where post.id = application.job_post_id
    and account.id in (application.applicant_user_id, post.created_by);
  delete from public.job_post_events as event
  using public.job_posts as post
  where post.id = event.job_post_id
    and post.created_by = account.id;
  delete from private.bluedeck_resource_quota_locks as quota
  using public.job_posts as post
  where post.created_by = account.id
    and quota.resource_key = post.id::text;
  delete from public.job_posts as post
  where post.created_by = account.id;

  -- Somebody who applied together with this member keeps the application.
  update public.job_application_team_members as member
  set member_name_snapshot = 'Deleted account',
      member_public_crew_id_snapshot = '',
      candidate_snapshot = '{}'::jsonb,
      media_snapshot = '{}'::jsonb,
      purged_at = coalesce(
        member.purged_at,
        greatest(member.captured_at, statement_timestamp())
      )
  where member.member_user_id = account.id;
  delete from private.bluedeck_job_application_member_reservations
  where member_user_id = account.id;

  -- Invitations that reached this person, with or without an account.
  delete from public.crew_invitations as invitation
  where invitation.invited_by = account.id
    or invitation.crew_profile_id = own_profile_id
    or (
      account.email <> ''
      and lower(btrim(invitation.invited_email)) = account.email
    )
    or exists (
      select 1
      from private.crew_invitation_targets as target
      where target.invitation_id = invitation.id
        and target.target_user_id = account.id
    );
  delete from public.crew_profiles as profile
  using private.crew_invitation_placeholders as placeholder
  where placeholder.normalized_email = account.email
    and profile.id = placeholder.crew_profile_id
    and profile.user_id is null;

  -- A yacht keeps its finished tasks, but no longer who finished them.
  update public.yacht_checklist_items as item
  set completed_by = null
  where item.completed_by = account.id::text;
  update private.bluedeck_task_photo_bindings as binding
  set bound_by = null
  where binding.bound_by = account.id;
  update private.bluedeck_checklist_item_tombstones as tombstone
  set deleted_by = null
  where tombstone.deleted_by = account.id;

  delete from private.bluedeck_signup_intents as intent
  where intent.email = account.email;
  delete from public.contact_messages as message
  where message.email = account.email;
  -- Tables from the first version of the site; nothing reads them any more.
  delete from public.crew_members as member
  where member.user_id = account.id
    or lower(btrim(member.email)) = account.email
    or lower(btrim(member.invite_email)) = account.email;
  update public.checklists as checklist
  set assigned_to_email = null
  where lower(btrim(checklist.assigned_to_email)) = account.email;

  -- Profile, CV, saved lists, team links, places on yachts, sessions and
  -- permissions follow the account.
  delete from auth.users where id = account.id;

  -- Leaving the yachts wrote a note about a profile that no longer exists.
  delete from private.membership_authority_quarantine as note
  where note.crew_profile_id = own_profile_id;
  delete from private.bluedeck_identity_drift_quarantine as note
  where note.missing_auth_user_id = account.id;
  delete from private.bluedeck_resource_quota_locks as quota
  where quota.resource_key in (account.id::text, own_profile_id::text);

  insert into private.bluedeck_deleted_accounts (user_id)
  values (account.id)
  on conflict (user_id) do update
    set deleted_at = excluded.deleted_at;

  return jsonb_build_object('ok', true, 'files', queued_files);
end;
$function$;

revoke all on function public.bluedeck_delete_account(uuid)
  from public, anon, authenticated;
grant execute on function public.bluedeck_delete_account(uuid)
  to service_role;

-- 2. The current password ---------------------------------------------------

create table private.bluedeck_password_checks (
  user_id uuid primary key references auth.users (id) on delete cascade,
  wrong_attempts integer not null default 0
    check (wrong_attempts between 0 and 100),
  first_wrong_at timestamptz not null default statement_timestamp()
);
alter table private.bluedeck_password_checks enable row level security;
revoke all on table private.bluedeck_password_checks
  from public, anon, authenticated, service_role;

-- Answers 'correct', 'wrong', 'too_many' or 'unavailable'. It is separate from
-- the deletion so that a slow deletion can never put a password into a log.
create function public.bluedeck_check_account_password(
  p_user_id uuid,
  p_password text
)
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  stored_password text;
  attempts record;
begin
  select account.encrypted_password
  into stored_password
  from auth.users as account
  where account.id = p_user_id
    and account.deleted_at is null;
  -- The three spellings of bcrypt mean the same; pgcrypto knows the first.
  if coalesce(stored_password, '') !~ '^\$2[aby]\$' then
    return 'unavailable';
  end if;
  stored_password := '$2a$' || substr(stored_password, 5);

  insert into private.bluedeck_password_checks (user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;
  select checks.wrong_attempts, checks.first_wrong_at
  into attempts
  from private.bluedeck_password_checks as checks
  where checks.user_id = p_user_id
  for update;

  if attempts.first_wrong_at < statement_timestamp() - interval '15 minutes'
  then
    attempts.wrong_attempts := 0;
    attempts.first_wrong_at := statement_timestamp();
  elsif attempts.wrong_attempts >= 5 then
    return 'too_many';
  end if;

  if extensions.crypt(coalesce(p_password, ''), stored_password)
    = stored_password
  then
    delete from private.bluedeck_password_checks as checks
    where checks.user_id = p_user_id;
    return 'correct';
  end if;

  update private.bluedeck_password_checks as checks
  set wrong_attempts = attempts.wrong_attempts + 1,
      first_wrong_at = attempts.first_wrong_at
  where checks.user_id = p_user_id;
  return 'wrong';
end;
$function$;

revoke all on function public.bluedeck_check_account_password(uuid, text)
  from public, anon, authenticated;
grant execute on function public.bluedeck_check_account_password(uuid, text)
  to service_role;

-- 3. A copy of one's own data -----------------------------------------------

-- The stored file behind a reference, if it lies in one of these folders.
create function private.bluedeck_stored_file(
  p_bucket_ids text[],
  p_folder text,
  p_reference text
)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object('bucket', object.bucket_id, 'path', object.name)
  from storage.objects as object
  where object.bucket_id = any (p_bucket_ids)
    and p_folder is not null
    and object.name like p_folder || '/%'
    and strpos(coalesce(p_reference, ''), object.name) > 0
  order by length(object.name) desc
  limit 1;
$function$;

revoke all on function private.bluedeck_stored_file(text[], text, text)
  from public, anon, authenticated, service_role;

create function public.bluedeck_export_account(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  with account as (
    select member.*
    from auth.users as member
    where member.id = p_user_id
  ), mine as (
    select profile.*
    from public.crew_profiles as profile
    where profile.user_id = p_user_id
  )
  select jsonb_build_object(
    'account', jsonb_build_object(
      'name', coalesce(
        nullif(btrim(contact.full_name), ''),
        mine.full_name
      ),
      'email', account.email,
      'type', entitlement.account_role,
      'createdAt', account.created_at,
      'lastSignInAt', account.last_sign_in_at,
      'photo', coalesce(
        private.bluedeck_stored_file(
          array['crew-portfolio'],
          p_user_id::text,
          account.raw_user_meta_data ->> 'avatar_path'
        ),
        private.bluedeck_stored_file(
          array['crew-portfolio'],
          mine.id::text,
          account.raw_user_meta_data ->> 'avatar_path'
        )
      )
    ),
    'acceptedPolicies', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'privacyPolicy', acceptance.privacy_policy_version,
        'termsOfUse', acceptance.terms_of_use_version,
        'acceptedAt', acceptance.accepted_at
      ) order by acceptance.accepted_at), '[]'::jsonb)
      from private.bluedeck_legal_acceptances as acceptance
      where acceptance.user_id = account.id
    ),
    'profile', case when mine.id is null then null else jsonb_build_object(
      'crewId', mine.public_crew_id,
      'name', mine.full_name,
      'email', mine.email,
      'phone', mine.phone,
      'location', mine.location,
      'nationality', mine.nationality,
      'dateOfBirth', mine.date_of_birth,
      'placeOfBirth', mine.place_of_birth,
      'gender', mine.gender,
      'maritalStatus', mine.marital_status,
      'heightCm', mine.height_cm,
      'weightKg', mine.weight_kg,
      'smoker', mine.smoker,
      'visibleTattoos', mine.visible_tattoos,
      'positions', coalesce(
        to_jsonb(nullif(mine.current_positions, '{}'::text[])),
        to_jsonb(array_remove(
          array[coalesce(mine.current_position, mine.position)], null
        ))
      ),
      'seekingPositions', mine.seeking_positions,
      'workPreferences', mine.work_preferences,
      'languages', mine.languages,
      'skills', mine.personal_skills,
      'characteristics', mine.personal_characteristics,
      'summary', mine.bio,
      'notes', mine.notes,
      'passportNumber', coalesce(
        nullif(btrim(mine.passport_number), ''), mine.passport_no
      ),
      'passportExpiry', mine.passport_expiry,
      'seamanBookExpiry', mine.seaman_book_expiry,
      'visaCountry', mine.visa_country,
      'visaExpiry', mine.visa_expiry,
      'stcwExpiry', mine.stcw_expiry,
      'medicalExpiry', mine.medical_expiry,
      'emergencyContact', mine.emergency_contact,
      'photo', coalesce(
        private.bluedeck_stored_file(
          array['crew-portfolio'], mine.id::text, mine.profile_photo_url
        ),
        private.bluedeck_stored_file(
          array['crew-portfolio'], p_user_id::text, mine.profile_photo_url
        )
      )
    ) end,
    'experiences', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'yacht', entry.yacht_name,
        'position', entry.position,
        'from', entry.start_date,
        'to', entry.end_date,
        'yachtType', entry.yacht_type,
        'yachtSize', entry.yacht_size,
        'program', entry.yacht_program,
        'location', entry.location,
        'description', entry.description,
        'photo', coalesce(
          private.bluedeck_stored_file(
            array['crew-portfolio'], mine.id::text, entry.photo_url
          ),
          private.bluedeck_stored_file(
            array['crew-portfolio'], p_user_id::text, entry.photo_url
          )
        )
      ) order by entry.start_date desc nulls last, entry.created_at),
      '[]'::jsonb)
      from public.crew_experiences as entry
      where entry.crew_profile_id = mine.id
    ),
    'references', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', entry.name,
        'role', entry.role,
        'yacht', entry.vessel,
        'company', entry.company,
        'phone', entry.phone,
        'email', entry.email,
        'notes', entry.notes,
        'shownOnCv', entry.show_on_cv
      ) order by entry.created_at), '[]'::jsonb)
      from public.crew_references as entry
      where entry.crew_profile_id = mine.id
    ),
    'documents', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', coalesce(
          nullif(btrim(entry.document_type), ''), entry.document_name
        ),
        'category', entry.category,
        'number', entry.document_no,
        'issuer', entry.issuer,
        'issuedOn', entry.issue_date,
        'expiresOn', entry.expiry_date,
        'noExpiry', entry.no_expiry,
        'notes', entry.notes,
        'shownOnCv', entry.show_on_cv,
        'file', private.bluedeck_stored_file(
          array['crew-documents', 'documents'],
          mine.id::text,
          entry.file_url
        )
      ) order by entry.created_at), '[]'::jsonb)
      from public.crew_documents as entry
      where entry.crew_profile_id = mine.id
    ),
    'photos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'title', entry.title,
        'location', entry.location,
        'shownOnProfile', entry.show_on_profile,
        'addedAt', entry.created_at,
        'file', coalesce(
          private.bluedeck_stored_file(
            array['crew-portfolio'], mine.id::text, entry.image_url
          ),
          private.bluedeck_stored_file(
            array['crew-portfolio'], p_user_id::text, entry.image_url
          )
        )
      ) order by entry.created_at), '[]'::jsonb)
      from public.crew_portfolio_photos as entry
      where entry.crew_profile_id = mine.id
    ),
    'applications', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'job', post.title,
        'jobNumber', post.listing_number,
        'position', post.position,
        'location', post.location,
        'status', application.status,
        'sentAt', application.submitted_at,
        'coverNote', application.cover_note,
        'sentWith', (
          select coalesce(
            jsonb_agg(partner.member_name_snapshot order by partner.id),
            '[]'::jsonb
          )
          from public.job_application_team_members as partner
          where partner.application_id = application.id
            and not partner.is_primary
        ),
        'history', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'status', event.to_status, 'at', event.created_at
          ) order by event.created_at, event.version), '[]'::jsonb)
          from public.job_application_events as event
          where event.application_id = application.id
        )
      ) order by application.submitted_at desc), '[]'::jsonb)
      from public.job_applications as application
      inner join public.job_posts as post
        on post.id = application.job_post_id
      where application.applicant_user_id = p_user_id
    ),
    'savedJobs', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'job', post.title,
        'jobNumber', post.listing_number,
        'savedAt', saved.created_at
      ) order by saved.created_at desc), '[]'::jsonb)
      from public.saved_job_posts as saved
      inner join public.job_posts as post on post.id = saved.job_post_id
      where saved.user_id = p_user_id
    ),
    'savedCrew', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'crewId', profile.public_crew_id,
        'savedAt', saved.created_at
      ) order by saved.created_at desc), '[]'::jsonb)
      from public.saved_crew_profiles as saved
      inner join public.crew_profiles as profile
        on profile.id = saved.crew_profile_id
      where saved.user_id = p_user_id
    ),
    'teamLinks', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', partner.full_name,
        'crewId', partner.public_crew_id,
        'status', link.status,
        'since', coalesce(link.accepted_at, link.created_at)
      ) order by link.created_at), '[]'::jsonb)
      from public.crew_team_relationships as link
      left join public.crew_profiles as partner
        on partner.user_id = case
          when link.requester_user_id = p_user_id then link.recipient_user_id
          else link.requester_user_id
        end
      where p_user_id in (link.requester_user_id, link.recipient_user_id)
    ),
    'placesOnBoard', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'yacht', yacht.name,
        'position', membership.position,
        'department', membership.department,
        'status', membership.status,
        'from', membership.start_date,
        'to', membership.end_date
      ) order by membership.created_at), '[]'::jsonb)
      from public.yacht_crew_memberships as membership
      inner join public.yachts as yacht on yacht.id = membership.yacht_id
      where membership.crew_profile_id = mine.id
    ),
    'invitations', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'yacht', yacht.name,
        'position', invitation.position,
        'status', invitation.status,
        'sentAt', invitation.created_at
      ) order by invitation.created_at), '[]'::jsonb)
      from public.crew_invitations as invitation
      inner join public.yachts as yacht on yacht.id = invitation.yacht_id
      where invitation.crew_profile_id = mine.id
        or exists (
          select 1
          from private.crew_invitation_targets as target
          where target.invitation_id = invitation.id
            and target.target_user_id = p_user_id
        )
    ),
    'finishedTasks', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'yacht', yacht.name,
        'checklist', checklist.title,
        'task', item.task_text,
        'finishedAt', item.completed_at
      ) order by item.completed_at desc nulls last), '[]'::jsonb)
      from public.yacht_checklist_items as item
      inner join public.yacht_checklists as checklist
        on checklist.id = item.checklist_id
      inner join public.yachts as yacht on yacht.id = checklist.yacht_id
      where item.completed_by = p_user_id::text
    ),
    'yachts', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', yacht.name,
        'type', yacht.yacht_type,
        'model', yacht.model,
        'flag', yacht.flag,
        'crewSize', yacht.crew_size,
        'addedAt', yacht.created_at,
        'photo', private.bluedeck_stored_file(
          array['yacht-photos'], p_user_id::text, yacht.photo_path
        ),
        'crew', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'name', profile.full_name,
            'position', membership.position,
            'department', membership.department,
            'status', membership.status,
            'from', membership.start_date,
            'to', membership.end_date
          ) order by membership.created_at), '[]'::jsonb)
          from public.yacht_crew_memberships as membership
          inner join public.crew_profiles as profile
            on profile.id = membership.crew_profile_id
          where membership.yacht_id = yacht.id
        ),
        'documents', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'name', document.title,
            'category', document.category,
            'expiresOn', document.expiry_date,
            'addedAt', document.created_at,
            'file', private.bluedeck_stored_file(
              array['documents', 'yacht-documents'],
              yacht.id::text,
              document.file_url
            )
          ) order by document.created_at), '[]'::jsonb)
          from public.yacht_documents as document
          where document.yacht_id = yacht.id
        ),
        'checklists', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'title', checklist.title,
            'department', checklist.department,
            'status', checklist.status,
            'dueOn', checklist.due_date,
            'finishedAt', checklist.completed_at,
            'tasks', (
              select count(*)
              from public.yacht_checklist_items as item
              where item.checklist_id = checklist.id
            )
          ) order by checklist.created_at), '[]'::jsonb)
          from public.yacht_checklists as checklist
          where checklist.yacht_id = yacht.id
        )
      ) order by yacht.created_at), '[]'::jsonb)
      from public.yachts as yacht
      where yacht.owner_id = p_user_id
    ),
    'jobPosts', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'title', post.title,
        'jobNumber', post.listing_number,
        'position', post.position,
        'employmentType', post.employment_type,
        'location', post.location,
        'startDate', post.start_date,
        'description', post.description,
        'status', post.status,
        'createdAt', post.created_at,
        'publishedAt', post.published_at,
        'applications', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'name', application.applicant_name_snapshot,
            'position', application.applicant_position_snapshot,
            'status', application.status,
            'sentAt', application.submitted_at
          ) order by application.submitted_at), '[]'::jsonb)
          from public.job_applications as application
          where application.job_post_id = post.id
            and application.status <> 'withdrawn'
        )
      ) order by post.created_at desc), '[]'::jsonb)
      from public.job_posts as post
      where post.created_by = p_user_id
    ),
    'messagesToBlueDeck', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'topic', message.topic,
        'message', message.message,
        'sentAt', message.created_at
      ) order by message.created_at), '[]'::jsonb)
      from public.contact_messages as message
      where message.email = lower(btrim(account.email))
    )
  )
  from account
  left join mine on true
  left join public.profiles as contact on contact.id = account.id
  left join public.marketplace_entitlements as entitlement
    on entitlement.user_id = account.id;
$function$;

revoke all on function public.bluedeck_export_account(uuid)
  from public, anon, authenticated;
grant execute on function public.bluedeck_export_account(uuid)
  to service_role;

-- 4. Files that nothing shows any more --------------------------------------

-- Every member refers only to files in the own folders, so the check reads
-- the records of one profile and stays quick when there are many files.
create function private.bluedeck_portfolio_file_is_used(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  folder uuid;
begin
  begin
    folder := split_part(p_name, '/', 1)::uuid;
  exception when invalid_text_representation then
    return false;
  end;

  return exists (
    select 1
    from public.crew_profiles as profile
    where (profile.id = folder or profile.user_id = folder)
      and (
        strpos(coalesce(profile.profile_photo_url, ''), p_name) > 0
        or exists (
          select 1
          from public.crew_portfolio_photos as photo
          where photo.crew_profile_id = profile.id
            and strpos(coalesce(photo.image_url, ''), p_name) > 0
        )
        or exists (
          select 1
          from public.crew_experiences as experience
          where experience.crew_profile_id = profile.id
            and strpos(coalesce(experience.photo_url, ''), p_name) > 0
        )
        or exists (
          select 1
          from public.job_application_snapshots as snapshot
          inner join public.job_applications as application
            on application.id = snapshot.application_id
          where application.applicant_user_id = profile.user_id
            and snapshot.purged_at is null
            and strpos(snapshot.media_snapshot::text, p_name) > 0
        )
        or exists (
          select 1
          from public.job_application_team_members as member
          where member.member_user_id = profile.user_id
            and member.purged_at is null
            and strpos(member.media_snapshot::text, p_name) > 0
        )
      )
  ) or exists (
    -- The photo on the dashboard of an account.
    select 1
    from auth.users as account
    where (
        account.id = folder
        or account.id = (
          select profile.user_id
          from public.crew_profiles as profile
          where profile.id = folder
        )
      )
      and strpos(
        coalesce(
          (account.raw_user_meta_data - 'avatar_cleanup_paths')::text, ''
        ),
        p_name
      ) > 0
  );
end;
$function$;

revoke all on function private.bluedeck_portfolio_file_is_used(text)
  from public, anon, authenticated, service_role;

create function private.bluedeck_stored_file_is_used(
  p_bucket_id text,
  p_name text
)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select case
    when p_bucket_id = 'crew-portfolio' then
      private.bluedeck_portfolio_file_is_used(p_name)
    when p_bucket_id = 'yacht-photos' then exists (
      select 1
      from public.yachts as yacht
      where yacht.photo_path = p_name
    )
    else exists (
      select 1
      from public.crew_documents as document
      where strpos(coalesce(document.file_url, ''), p_name) > 0
    ) or exists (
      select 1
      from public.yacht_documents as document
      where strpos(coalesce(document.file_url, ''), p_name) > 0
    )
  end;
$function$;

revoke all on function private.bluedeck_stored_file_is_used(text, text)
  from public, anon, authenticated, service_role;

-- Files that were already unused before this rule existed stay until the
-- owner of BlueDeck has decided about them.
create table private.bluedeck_files_kept_for_review (
  storage_object_id uuid primary key,
  noted_at timestamptz not null default statement_timestamp()
);
alter table private.bluedeck_files_kept_for_review enable row level security;
revoke all on table private.bluedeck_files_kept_for_review
  from public, anon, authenticated, service_role;

insert into private.bluedeck_files_kept_for_review (storage_object_id)
select object.id
from storage.objects as object
where object.bucket_id in (
    'crew-portfolio', 'crew-documents', 'documents',
    'yacht-documents', 'yacht-photos'
  )
  and not private.bluedeck_stored_file_is_used(object.bucket_id, object.name);

-- A document that is replaced or deleted queues its file by itself, so only
-- recent uploads can be left over there.
create function private.bluedeck_queue_unused_files(p_limit integer)
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  queued_files integer;
begin
  insert into private.bluedeck_storage_deletion_queue (
    storage_object_id, bucket_id, object_name, reason
  )
  select object.id, object.bucket_id, object.name, 'unused_file'
  from storage.objects as object
  where object.created_at < statement_timestamp() - interval '2 days'
    and (
      object.bucket_id in ('crew-portfolio', 'yacht-photos')
      or (
        object.bucket_id in ('crew-documents', 'documents', 'yacht-documents')
        and object.created_at > statement_timestamp() - interval '30 days'
      )
    )
    and char_length(object.name) <= 1024
    and position('..' in object.name) = 0
    and object.name ~ '^[A-Za-z0-9][A-Za-z0-9._/-]*$'
    and not exists (
      select 1
      from private.bluedeck_files_kept_for_review as kept
      where kept.storage_object_id = object.id
    )
    and not private.bluedeck_stored_file_is_used(object.bucket_id, object.name)
  order by object.created_at, object.id
  limit least(greatest(coalesce(p_limit, 500), 1), 1000)
  on conflict (storage_object_id) do nothing;
  get diagnostics queued_files = row_count;
  return queued_files;
end;
$function$;

revoke all on function private.bluedeck_queue_unused_files(integer)
  from public, anon, authenticated, service_role;

-- 5. Who finished a task ----------------------------------------------------

-- The guards let only the server change who finished a task.
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

update public.yacht_checklist_items as item
set completed_by = account.id::text
from auth.users as account
where item.completed_by like '%@%'
  and lower(btrim(account.email)) = lower(btrim(item.completed_by));
update public.yacht_checklist_items as item
set completed_by = null
where item.completed_by like '%@%'
  or btrim(item.completed_by) = '';

select set_config('request.jwt.claims', '', true);

alter table public.yacht_checklist_items
  add constraint yacht_checklist_items_completed_by_check check (
    completed_by is null
    or completed_by ~
      '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  );

-- 6. What the nightly job removes -------------------------------------------

create or replace function private.bluedeck_run_retention_database_phase(
  p_checklist_limit integer default 200,
  p_orphan_limit integer default 500,
  p_invitation_limit integer default 500
)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private', 'storage'
as $function$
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

  queued_objects := queued_objects
    + private.bluedeck_queue_unused_files(orphan_limit);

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

  delete from public.contact_messages as message
  where message.created_at < statement_timestamp() - interval '2 years';

  -- Notes about records that lost their account or their place long ago.
  delete from private.bluedeck_identity_drift_quarantine as note
  where note.quarantined_at < statement_timestamp() - interval '1 year';
  delete from private.membership_authority_quarantine as note
  where note.quarantined_at < statement_timestamp() - interval '1 year';

  -- Backups end earlier than this, so no deleted account can come back.
  delete from private.bluedeck_deleted_accounts as gone
  where gone.deleted_at < statement_timestamp() - interval '90 days';
  delete from private.bluedeck_password_checks as checks
  where checks.first_wrong_at < statement_timestamp() - interval '1 day';
  delete from private.bluedeck_files_kept_for_review as kept
  where not exists (
    select 1
    from storage.objects as object
    where object.id = kept.storage_object_id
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
$function$;

-- 7. Links between records ---------------------------------------------------

-- Without these, deleting one account reads every row of the linked tables.
create index if not exists crew_documents_yacht_id_idx
  on public.crew_documents (yacht_id) where yacht_id is not null;
create index if not exists crew_profiles_yacht_id_idx
  on public.crew_profiles (yacht_id) where yacht_id is not null;
create index if not exists employer_access_reviewed_by_idx
  on public.employer_access (reviewed_by) where reviewed_by is not null;
create index if not exists job_applications_crew_profile_id_idx
  on public.job_applications (crew_profile_id)
  where crew_profile_id is not null;
create index if not exists job_applications_updated_by_idx
  on public.job_applications (updated_by);
create index if not exists job_posts_updated_by_idx
  on public.job_posts (updated_by);
create index if not exists job_posts_published_by_idx
  on public.job_posts (published_by) where published_by is not null;
create index if not exists job_posts_closed_by_idx
  on public.job_posts (closed_by) where closed_by is not null;
create index if not exists marketplace_entitlements_suspended_by_idx
  on public.marketplace_entitlements (suspended_by)
  where suspended_by is not null;
create index if not exists yacht_checklist_items_completed_by_idx
  on public.yacht_checklist_items (completed_by)
  where completed_by is not null;
create index if not exists yacht_documents_uploaded_by_idx
  on public.yacht_documents (uploaded_by) where uploaded_by is not null;
create index if not exists yacht_imo_crew_lists_updated_by_idx
  on public.yacht_imo_crew_lists (updated_by) where updated_by is not null;
create index if not exists crew_invitation_targets_user_idx
  on private.crew_invitation_targets (target_user_id);
create index if not exists crew_invitation_placeholders_email_idx
  on private.crew_invitation_placeholders (normalized_email);
create index if not exists bluedeck_member_reservations_member_idx
  on private.bluedeck_job_application_member_reservations (
    application_id, member_user_id
  );
create index if not exists password_recovery_transactions_user_idx
  on private.password_recovery_transactions (user_id)
  where user_id is not null;

commit;
