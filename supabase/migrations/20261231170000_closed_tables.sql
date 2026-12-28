-- The database answers only the server of the site.
--
-- 1. A browser signs in, and it stores a file in the own folder. It can no
--    longer read or write a single record.
-- 2. A photo that was sent with an application stays as long as the
--    application, also when its member deletes it from the gallery.
-- 3. What only watched the requests of browsers goes.
-- 4. The tables of the first version of the site stand in a schema of their
--    own. Nothing in them is deleted.
-- 5. What was kept beside the accounts moves to where the site looks for it.
-- 6. Fields that no record fills go, and what every record needs is required.
-- 7. Whatever is added later is closed until somebody opens it.

begin;

-- Rather fail and try again than make members wait behind this migration.
set local lock_timeout = '5s';

insert into private.bluedeck_legal_versions (version, accepts_signups)
values ('2027-01-04', true);

-- 1. Records and files ------------------------------------------------------

do $$
declare
  rule record;
begin
  for rule in
    select policyname as name, tablename as place
    from pg_policies
    where schemaname = 'public'
  loop
    execute format('drop policy %I on public.%I', rule.name, rule.place);
  end loop;
end;
$$;

drop policy "Authenticated crew portfolio uploads" on storage.objects;
drop policy "Authenticated crew portfolio deletes" on storage.objects;
drop policy "Crew portfolio owner read" on storage.objects;
drop policy "Crew document owner uploads" on storage.objects;
drop policy "Crew document owner updates" on storage.objects;
drop policy "Crew document owner deletes" on storage.objects;
drop policy "Crew document owner read" on storage.objects;
drop policy "Yacht document owner uploads" on storage.objects;
drop policy "Yacht document owner updates" on storage.objects;
drop policy "Yacht document owner deletes" on storage.objects;
drop policy "Yacht document access read" on storage.objects;
drop policy "Task photo yacht access uploads" on storage.objects;
drop policy "Task photo uploader or yacht owner updates" on storage.objects;
drop policy "Task photo uploader or yacht owner deletes" on storage.objects;
drop policy "Task photo yacht access read" on storage.objects;

-- Whether a record still shows a file. The first folder names whose file it
-- is: an account, a profile or a yacht.
create or replace function private.bluedeck_stored_file_is_used(
  p_bucket_id text,
  p_name text
)
returns boolean
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  folder uuid := private.bluedeck_storage_path_yacht_id(p_name);
begin
  if p_bucket_id = 'crew-portfolio' then
    return private.bluedeck_portfolio_file_is_used(p_name);
  end if;

  if p_bucket_id = 'yacht-photos' then
    return exists (
      select 1
      from public.yachts as yacht
      where yacht.owner_id = folder
        and yacht.photo_path = p_name
    );
  end if;

  if p_bucket_id = 'task-photos' then
    return exists (
      select 1
      from private.bluedeck_task_photo_bindings as binding
      where binding.object_name = p_name
    ) or exists (
      select 1
      from public.yacht_checklist_items as item
      where item.id = private.bluedeck_storage_path_task_id(p_name)
        and strpos(coalesce(item.note, ''), p_name) > 0
    );
  end if;

  return exists (
    select 1
    from public.crew_profiles as profile
    inner join public.crew_documents as document
      on document.crew_profile_id = profile.id
    where (profile.id = folder or profile.user_id = folder)
      and strpos(coalesce(document.file_url, ''), p_name) > 0
  ) or exists (
    select 1
    from public.yacht_documents as document
    where document.yacht_id = folder
      and strpos(coalesce(document.file_url, ''), p_name) > 0
  );
end;
$function$;

-- A file is stored first and its record is saved after it. Only somebody who
-- may save the record may store the file.
create function private.bluedeck_may_store_file(
  p_bucket_id text,
  p_name text
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if (
    private.bluedeck_is_active_account()
    and char_length(p_name) <= 1024
    and position('..' in p_name) = 0
    and p_name ~ '^[A-Za-z0-9][A-Za-z0-9._/-]*$'
    and case p_bucket_id
      when 'crew-portfolio' then
        -- The photo of an account; a gallery is for crew and captains.
        p_name like auth.uid()::text || '/dashboard-%'
        or (
          private.bluedeck_has_crew_career_access()
          and private.bluedeck_owns_crew_profile_storage_path(p_name)
        )
      when 'crew-documents' then
        private.bluedeck_has_crew_career_access()
        and private.bluedeck_owns_crew_profile_storage_path(p_name)
      when 'documents' then
        private.bluedeck_is_yacht_owner(
          private.bluedeck_storage_path_yacht_id(p_name)
        )
      when 'task-photos' then
        private.bluedeck_can_write_task_photo(p_name)
      else false
    end
  ) is not true then
    return false;
  end if;

  -- Where a record already names a file, nobody can put another one.
  return not private.bluedeck_stored_file_is_used(p_bucket_id, p_name);
end;
$function$;

-- A form that is closed without saving takes its files back. As soon as a
-- record shows a file, only the server removes it.
create function private.bluedeck_may_take_back_file(
  p_bucket_id text,
  p_name text
)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select private.bluedeck_is_active_account()
    and p_bucket_id in (
      'crew-portfolio', 'crew-documents', 'documents', 'task-photos'
    )
    and not private.bluedeck_stored_file_is_used(p_bucket_id, p_name);
$function$;

create policy "Members store files in their own folders"
on storage.objects
for insert
to authenticated
with check (
  owner_id = (select auth.uid())::text
  and private.bluedeck_may_store_file(bucket_id, name)
);

create policy "Members find their files that no record shows"
on storage.objects
for select
to authenticated
using (
  owner_id = (select auth.uid())::text
  and private.bluedeck_may_take_back_file(bucket_id, name)
);

create policy "Members take back files that no record shows"
on storage.objects
for delete
to authenticated
using (
  owner_id = (select auth.uid())::text
  and private.bluedeck_may_take_back_file(bucket_id, name)
);

-- 2. Photos of applications -------------------------------------------------

-- The server asks before it removes the file of a deleted photo. Its question
-- so far was meant for browsers and always answered the server with no.
create function public.bluedeck_crew_photo_is_used(p_name text)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
begin
  -- An application that is being sent at this moment is finished first.
  perform private.bluedeck_lock_job_application_media_path(p_name);
  return private.bluedeck_stored_file_is_used('crew-portfolio', p_name);
end;
$function$;

revoke all on function public.bluedeck_crew_photo_is_used(text)
  from public, anon, authenticated;
grant execute on function public.bluedeck_crew_photo_is_used(text)
  to service_role;

drop function public.bluedeck_job_application_media_path_locked(text);

-- 3. What only watched browsers ---------------------------------------------

drop trigger profiles_guard_account_role on public.profiles;
drop function public.guard_profile_account_role();

drop trigger bluedeck_guard_checklist_insert_integrity
  on public.yacht_checklists;
drop trigger bluedeck_guard_checklist_update
  on public.yacht_checklists;
drop trigger bluedeck_guard_checklist_delete_integrity
  on public.yacht_checklists;
drop trigger bluedeck_guard_checklist_item_update
  on public.yacht_checklist_items;
drop trigger bluedeck_guard_recurring_item_insert
  on public.yacht_checklist_items;
drop trigger bluedeck_guard_recurring_item_target_update
  on public.yacht_checklist_items;
drop trigger bluedeck_guard_recurring_item_delete
  on public.yacht_checklist_items;
drop function private.bluedeck_guard_checklist_insert_integrity();
drop function private.bluedeck_guard_checklist_update();
drop function private.bluedeck_guard_checklist_delete_integrity();
drop function private.bluedeck_guard_checklist_item_update();
drop function private.bluedeck_guard_recurring_item_insert();

-- A photo is stored under the number of its task, so the number of a deleted
-- task never comes back.
create or replace function private.bluedeck_guard_checklist_item_insert_integrity()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if exists (
    select 1
    from private.bluedeck_checklist_item_tombstones as tombstone
    where tombstone.item_id = new.id
  ) then
    raise exception using
      errcode = '23505',
      message = 'A deleted checklist task identifier cannot be reused.';
  end if;
  return new;
end;
$function$;

create or replace function private.bluedeck_guard_checklist_item_delete_integrity()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  insert into private.bluedeck_checklist_item_tombstones (
    item_id, yacht_id, source
  )
  values (
    old.id,
    (
      select checklist.yacht_id
      from public.yacht_checklists as checklist
      where checklist.id = old.checklist_id
    ),
    'item-delete'
  )
  on conflict (item_id) do nothing;
  return old;
end;
$function$;

-- Steps of the server that newer ones have replaced.
drop function public.bluedeck_create_checklist(jsonb, jsonb);
drop function public.bluedeck_submit_job_application(uuid, uuid, text);
drop function public.bluedeck_list_job_applications(uuid, uuid);
drop function public.bluedeck_can_manage_yacht_marketplace(uuid, uuid);
drop function public.bluedeck_marketplace_capabilities(uuid);
drop function public.bluedeck_claim_legacy_crew_profile(uuid, text);
drop function public.bluedeck_fail_signup_provisioning(uuid, text);
drop function private.bluedeck_reconcile_recurring_checklists(boolean);

-- What the rules and guards above asked.
drop function private.bluedeck_task_photo_sources_are_authorized(
  uuid, uuid, text, text, text, boolean
);
drop function private.bluedeck_can_insert_checklist_item(uuid);
drop function private.bluedeck_can_edit_checklist(uuid);
drop function private.bluedeck_can_manage_checklist(uuid);
drop function private.bluedeck_can_read_checklist(uuid);
drop function private.bluedeck_can_read_task_photo(text);
drop function private.bluedeck_can_add_yacht();
drop function private.bluedeck_has_yacht_access(uuid);
drop function private.bluedeck_is_own_invitation(uuid);
drop function private.bluedeck_is_own_membership(uuid);
drop function private.bluedeck_current_email();

-- 4. The first version of the site ------------------------------------------

-- Nothing reads or writes these tables any more. Once the owner of BlueDeck
-- has agreed, "drop schema legacy cascade" removes them.
drop trigger yacht_documents_sync_expiry_alert on public.yacht_documents;
drop function private.bluedeck_sync_yacht_document_expiry_alert();
-- Together with its triggers on thirteen of these tables.
drop function private.bluedeck_guard_operational_yacht_row() cascade;

create schema legacy;
comment on schema legacy is
  'Tables of the first version of the site. Nothing uses them any more.';

do $$
declare
  old_table text;
begin
  foreach old_table in array array[
      'ai_insights', 'ais_targets', 'anchor_watch', 'app_users',
      'bluedeck_events', 'captain_logbook', 'captain_logs', 'checklist_items',
      'checklists', 'command_alerts', 'crew_assignments', 'crew_members',
      'crew_role_assignments', 'crew_shift_logs', 'crew_tasks', 'crews',
      'engine_hours', 'engine_logs', 'engineering_assets',
      'engineering_service_logs', 'expiry_alerts', 'finance_items',
      'fuel_logs', 'global_notifications', 'guest_profiles', 'guest_requests',
      'inventory_items', 'maintenance_logs', 'maintenance_schedules',
      'maintenance_tasks', 'marina_operations', 'notifications',
      'operation_reports', 'owner_preparations', 'owner_updates',
      'quick_engine_reports', 'role_assignments', 'user_profiles',
      'voyage_plans', 'voyages', 'watchkeeping_duties', 'watchkeeping_logs',
      'watchkeeping_rota', 'weather_snapshots', 'yacht_expenses',
      'yacht_positions', 'yacht_reports', 'yacht_status'
  ]
  loop
    execute format('alter table public.%I set schema legacy', old_table);
    execute format(
      'revoke all on table legacy.%I
         from public, anon, authenticated, service_role',
      old_table
    );
  end loop;
end;
$$;

-- A deleted paper of a yacht takes its old reminder along, as the trigger did.
alter table legacy.expiry_alerts
  add constraint expiry_alerts_document_fkey
  foreign key (source_id) references public.yacht_documents (id)
  on delete cascade not valid;

-- 5. Beside the accounts ----------------------------------------------------

-- The old dashboard kept a photo and a list of saved crew with the sign-in
-- data of an account. Crew and captains have shown the photo of their profile
-- for a while; the photo of an owner or a company moves there now.
drop trigger crew_profiles_follow_photo on public.crew_profiles;
drop function private.bluedeck_follow_profile_photo();

update public.crew_profiles as profile
set profile_photo_url = file.name
from auth.users as account
inner join public.marketplace_entitlements as entitlement
  on entitlement.user_id = account.id
inner join storage.objects as file
  on file.bucket_id = 'crew-portfolio'
where profile.user_id = account.id
  and entitlement.account_role in ('owner', 'management')
  and btrim(coalesce(profile.profile_photo_url, '')) = ''
  and split_part(file.name, '/', 1) in (account.id::text, profile.id::text)
  and strpos(
    coalesce(account.raw_user_meta_data ->> 'avatar_url', ''), file.name
  ) > 0;

insert into public.saved_crew_profiles (user_id, crew_profile_id)
select account.id, profile.id
from auth.users as account
cross join lateral jsonb_array_elements_text(
  case jsonb_typeof(account.raw_user_meta_data -> 'crew_shortlist')
    when 'array' then account.raw_user_meta_data -> 'crew_shortlist'
    else '[]'::jsonb
  end
) as entry (crew_id)
inner join public.crew_profiles as profile
  on profile.public_crew_id = entry.crew_id
where profile.user_id is not null
on conflict do nothing;

create or replace function private.bluedeck_portfolio_file_is_used(p_name text)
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
  );
end;
$function$;

-- A photo that no page shows waits for a decision, like the files before it.
insert into private.bluedeck_files_kept_for_review (storage_object_id)
select file.id
from storage.objects as file
where file.bucket_id = 'crew-portfolio'
  and not private.bluedeck_stored_file_is_used(file.bucket_id, file.name)
  and exists (
    select 1
    from auth.users as account
    where strpos(
      (account.raw_user_meta_data - 'avatar_cleanup_paths')::text, file.name
    ) > 0
  )
on conflict do nothing;

update auth.users
set raw_user_meta_data = raw_user_meta_data
  - array['avatar_url', 'avatar_path', 'avatar_cleanup_paths', 'crew_shortlist']
where raw_user_meta_data
  ?| array['avatar_url', 'avatar_path', 'avatar_cleanup_paths', 'crew_shortlist'];

create or replace function private.bluedeck_account_overview(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object(
    'role', entitlement.account_role,
    'position', coalesce(
      nullif(btrim(crew.current_position), ''),
      nullif(btrim(crew.current_positions[1]), ''),
      ''
    ),
    'name', private.bluedeck_person_name(account.id),
    'photo', coalesce(nullif(btrim(crew.profile_photo_url), ''), ''),
    'profileId', crew.id,
    'canPublishJobs', private.bluedeck_has_job_publisher_authority(account.id),
    'crewId', coalesce(crew.public_crew_id, ''),
    'profileHidden', exists (
      select 1
      from private.bluedeck_hidden_profiles as hidden
      where hidden.crew_profile_id = crew.id
    ),
    -- Only the own blocks: that somebody blocked this member is not told.
    'blocksPeople', exists (
      select 1
      from private.bluedeck_member_blocks as block
      where block.blocker_user_id = account.id
    ),
    'complete', entitlement.user_id is not null
      and base.id is not null
      and crew.id is not null
  )
  from auth.users as account
  left join public.marketplace_entitlements as entitlement
    on entitlement.user_id = account.id
  left join public.profiles as base
    on base.id = account.id
  left join public.crew_profiles as crew
    on crew.user_id = account.id
  where account.id = p_user_id
    and account.deleted_at is null;
$function$;

create or replace function public.bluedeck_change_own_photo(p_user_id uuid, p_path text)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  next_path text := nullif(btrim(coalesce(p_path, '')), '');
begin
  -- Only a file this member has stored in the own folder.
  if next_path is not null and not (
    split_part(next_path, '/', 1) = p_user_id::text
    and exists (
      select 1
      from storage.objects as file
      where file.bucket_id = 'crew-portfolio'
        and file.name = next_path
    )
  ) then
    return false;
  end if;

  update public.crew_profiles
  set profile_photo_url = next_path
  where user_id = p_user_id;
  return found;
end;
$function$;

drop function private.bluedeck_forget_dashboard_photo(uuid);

-- 6. Fields -----------------------------------------------------------------

-- Nothing is lost: this migration stops when a record holds anything in a
-- field that goes.
do $$
declare
  field record;
  is_filled boolean;
begin
  for field in
    select *
    from (
      values
        ('crew_profiles', 'yacht_id', ''),
        ('crew_profiles', 'position', ''),
        ('crew_profiles', 'passport_no', ''),
        ('crew_profiles', 'passport_number', ''),
        ('crew_profiles', 'passport_expiry', ''),
        ('crew_profiles', 'place_of_birth', ''),
        ('crew_profiles', 'emergency_contact', ''),
        ('crew_profiles', 'cv_url', ''),
        ('crew_profiles', 'stcw_expiry', ''),
        ('crew_profiles', 'medical_expiry', ''),
        ('crew_profiles', 'visa_country', ''),
        ('crew_profiles', 'visa_expiry', ''),
        ('crew_profiles', 'seaman_book_expiry', ''),
        ('crew_documents', 'yacht_id', ''),
        ('crew_documents', 'crew_id', ''),
        ('crew_documents', 'document_name', ''),
        ('crew_documents', 'document_no', ''),
        ('crew_documents', 'notes', ''),
        ('crew_documents', 'status', 'valid'),
        ('crew_references', 'company', ''),
        ('crew_references', 'notes', ''),
        ('crew_portfolio_photos', 'title', '')
    ) as going (place, name, always)
  loop
    execute format(
      'select exists (
         select 1
         from public.%I
         where btrim(coalesce(%I::text, %L)) <> %L
       )',
      field.place, field.name, field.always, field.always
    ) into is_filled;
    if is_filled then
      raise exception 'public.%.% is in use.', field.place, field.name;
    end if;
  end loop;
end;
$$;

alter table public.crew_profiles
  drop column yacht_id,
  drop column position,
  drop column passport_no,
  drop column passport_number,
  drop column passport_expiry,
  drop column place_of_birth,
  drop column emergency_contact,
  drop column cv_url,
  drop column stcw_expiry,
  drop column medical_expiry,
  drop column visa_country,
  drop column visa_expiry,
  drop column seaman_book_expiry;
alter table public.crew_documents
  drop column yacht_id,
  drop column crew_id,
  drop column document_name,
  drop column document_no,
  drop column notes,
  drop column status;
alter table public.crew_references
  drop column company,
  drop column notes;
alter table public.crew_portfolio_photos
  drop column title;

-- A rule about several fields goes with the first of them. These say the same
-- about the fields that stay, and that nothing important is missing.
alter table public.profiles
  alter column role set not null,
  add constraint profiles_role_check check (
    role in ('crew', 'captain', 'owner', 'management')
  );

alter table public.crew_profiles
  alter column created_at set not null,
  alter column updated_at set not null,
  add constraint crew_profiles_bounded_text_check check (
    octet_length(coalesce(full_name, '')) <= 512
    and octet_length(coalesce(email, '')) <= 320
    and octet_length(coalesce(phone, '')) <= 128
    and octet_length(coalesce(nationality, '')) <= 256
    and octet_length(coalesce(current_position, '')) <= 256
    and octet_length(coalesce(location, '')) <= 512
    and octet_length(coalesce(bio, '')) <= 32768
    and octet_length(coalesce(notes, '')) <= 65536
    and octet_length(coalesce(profile_photo_url, '')) <= 4096
    and octet_length(coalesce(gender, '')) <= 64
    and octet_length(coalesce(smoker, '')) <= 64
    and octet_length(coalesce(visible_tattoos, '')) <= 64
    and octet_length(status) <= 64
    and octet_length(public_crew_id) <= 64
  );

alter table public.crew_experiences
  alter column crew_profile_id set not null,
  alter column yacht_name set not null,
  alter column position set not null,
  alter column start_date set not null,
  alter column created_at set not null,
  add constraint crew_experiences_named_check check (
    btrim(yacht_name) <> '' and btrim(position) <> ''
  );

alter table public.crew_references
  alter column crew_profile_id set not null,
  alter column crew_experience_id set not null,
  alter column name set not null,
  alter column show_on_cv set not null,
  alter column created_at set not null,
  add constraint crew_references_bounded_payload_check check (
    btrim(name) <> ''
    and octet_length(name) <= 1000
    and octet_length(coalesce(role, '')) <= 1000
    and octet_length(coalesce(vessel, '')) <= 1000
    and octet_length(coalesce(phone, '')) <= 1000
    and octet_length(coalesce(email, '')) <= 1000
  );

alter table public.crew_documents
  alter column crew_profile_id set not null,
  alter column document_type set not null,
  alter column no_expiry set not null,
  alter column show_on_cv set not null,
  alter column created_at set not null,
  add constraint crew_documents_bounded_payload_check check (
    btrim(document_type) <> ''
    and octet_length(document_type) <= 1000
    and octet_length(coalesce(category, '')) <= 1000
    and octet_length(coalesce(issuer, '')) <= 1000
    and octet_length(coalesce(file_url, '')) <= 4096
  );

alter table public.crew_portfolio_photos
  alter column crew_profile_id set not null,
  alter column image_url set not null,
  alter column created_at set not null,
  add constraint crew_portfolio_photos_bounded_payload_check check (
    btrim(image_url) <> ''
    and octet_length(image_url) <= 4096
    and octet_length(coalesce(location, '')) <= 1000
  );

alter table public.yachts
  alter column owner_id set not null,
  alter column name set not null,
  add constraint yachts_text_check check (
    btrim(name) <> ''
    and char_length(name) <= 120
    and char_length(coalesce(model, '')) <= 120
    and octet_length(coalesce(flag, '')) <= 256
  );

alter table public.yacht_crew_memberships
  alter column yacht_id set not null,
  alter column crew_profile_id set not null,
  alter column status set not null,
  alter column created_at set not null;

alter table public.yacht_documents
  alter column yacht_id set not null,
  alter column title set not null,
  add constraint yacht_documents_text_check check (
    btrim(title) <> ''
    and char_length(title) <= 120
    and octet_length(coalesce(category, '')) <= 256
    and octet_length(coalesce(file_url, '')) <= 4096
    and octet_length(coalesce(file_name, '')) <= 1024
  );

alter table public.yacht_checklists
  alter column yacht_id set not null,
  alter column title set not null,
  alter column items set not null,
  alter column status set not null,
  alter column created_at set not null,
  add constraint yacht_checklists_state_check check (
    status in ('open', 'completed')
    and (status = 'completed') = (completed_at is not null)
  );

alter table public.yacht_checklist_items
  alter column checklist_id set not null,
  alter column task_text set not null,
  alter column completed set not null,
  alter column created_at set not null,
  add constraint yacht_checklist_items_state_check check (
    completed = (completed_at is not null)
    and (completed or completed_by is null)
  );

-- The fields in which refused words are looked for.
create or replace trigger crew_profile_30_words
before insert or update on public.crew_profiles
for each row execute function private.bluedeck_refuse_objectionable_text(
  'full_name', 'bio', 'location', 'current_position', 'current_positions',
  'seeking_positions', 'work_preferences', 'personal_skills',
  'personal_characteristics', 'notes'
);
create or replace trigger crew_references_words
before insert or update on public.crew_references
for each row execute function private.bluedeck_refuse_objectionable_text(
  'name', 'role', 'vessel'
);
create or replace trigger crew_documents_words
before insert or update on public.crew_documents
for each row execute function private.bluedeck_refuse_objectionable_text(
  'document_type', 'issuer'
);
create or replace trigger crew_portfolio_photos_words
before insert or update on public.crew_portfolio_photos
for each row execute function private.bluedeck_refuse_objectionable_text(
  'location'
);

-- Functions that still named something that has moved or gone. Only these
-- lines of them change, so a function that no longer holds them stops this
-- migration.
do $$
declare
  change record;
  definition text;
begin
  for change in
    select *
    from (
      values
        (
          'public.prepare_job_application_write()',
          E'        nullif(btrim(crew_profile.position), \'\'),\n',
          ''
        ),
        (
          'public.bluedeck_submit_job_application_v2(uuid, uuid, text, boolean)',
          E'        nullif(pg_catalog.btrim(crew.position), \'\'),\n',
          ''
        ),
        (
          'private.bluedeck_team_couple_person_payload(uuid, uuid, integer, timestamptz)',
          E'      nullif(pg_catalog.btrim(crew.position), \'\'),\n',
          ''
        ),
        (
          'private.bluedeck_note_what_is_due(date)',
          $old$        coalesce(
          nullif(btrim(document.document_type), ''),
          nullif(btrim(document.document_name), '')
        ) as name,
$old$,
          $new$        document.document_type as name,
$new$
        ),
        (
          'public.bluedeck_delete_account(uuid)',
          $old$  -- Tables from the first version of the site; nothing reads them any more.
  delete from public.crew_members as member
  where member.user_id = account.id
    or lower(btrim(member.email)) = account.email
    or lower(btrim(member.invite_email)) = account.email;
  update public.checklists as checklist
  set assigned_to_email = null
  where lower(btrim(checklist.assigned_to_email)) = account.email;
$old$,
          $new$  -- Tables of the first version of the site, for as long as they are kept.
  if to_regclass('legacy.crew_members') is not null then
    delete from legacy.crew_members as member
    where member.user_id = account.id
      or lower(btrim(member.email)) = account.email
      or lower(btrim(member.invite_email)) = account.email;
  end if;
  if to_regclass('legacy.checklists') is not null then
    update legacy.checklists as checklist
    set assigned_to_email = null
    where lower(btrim(checklist.assigned_to_email)) = account.email;
  end if;
$new$
        )
    ) as planned (target, old_text, new_text)
  loop
    definition := pg_get_functiondef(change.target::regprocedure);
    if array_length(string_to_array(definition, change.old_text), 1)
      is distinct from 2
    then
      raise exception '% has changed.', change.target;
    end if;
    execute replace(definition, change.old_text, change.new_text);
  end loop;
end;
$$;

-- The copy of everything BlueDeck holds about a member.
create or replace function private.bluedeck_export_account_records(p_user_id uuid)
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
      'lastSignInAt', account.last_sign_in_at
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
      'gender', mine.gender,
      'maritalStatus', mine.marital_status,
      'heightCm', mine.height_cm,
      'weightKg', mine.weight_kg,
      'smoker', mine.smoker,
      'visibleTattoos', mine.visible_tattoos,
      'positions', coalesce(
        to_jsonb(nullif(mine.current_positions, '{}'::text[])),
        to_jsonb(array_remove(array[mine.current_position], null))
      ),
      'seekingPositions', mine.seeking_positions,
      'workPreferences', mine.work_preferences,
      'languages', mine.languages,
      'skills', mine.personal_skills,
      'characteristics', mine.personal_characteristics,
      'summary', mine.bio,
      'notes', mine.notes,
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
        'referencesOnRequest', entry.references_on_request,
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
        'phone', entry.phone,
        'email', entry.email,
        'shownOnCv', entry.show_on_cv
      ) order by entry.created_at), '[]'::jsonb)
      from public.crew_references as entry
      where entry.crew_profile_id = mine.id
    ),
    'documents', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', entry.document_type,
        'category', entry.category,
        'issuer', entry.issuer,
        'issuedOn', entry.issue_date,
        'expiresOn', entry.expiry_date,
        'noExpiry', entry.no_expiry,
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

-- 7. Closed until opened ----------------------------------------------------

-- What a later migration adds to the tables and functions of the site is for
-- its server only, unless that migration says otherwise.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated;
alter default privileges for role postgres
  revoke execute on functions from public;

revoke all on all tables in schema public, private
  from public, anon, authenticated;
revoke all on all sequences in schema public, private
  from public, anon, authenticated;
revoke all on all functions in schema public, private
  from public, anon, authenticated;

-- What the three rules for files ask.
grant execute on function private.bluedeck_may_store_file(text, text)
  to authenticated;
grant execute on function private.bluedeck_may_take_back_file(text, text)
  to authenticated;

commit;
