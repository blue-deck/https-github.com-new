-- BlueDeck is the operations system for yachts. The records of its former job
-- board move into a closed archive; everything that only served the job board
-- goes.
--
-- 1. The kind of an account stands in its profile and nowhere else.
-- 2. Whom an administrator has paused stands in a list of its own.
-- 3. Conversations, blocks, reports and notifications no longer know jobs.
-- 4. The records of the job board stand in the schema job_archive. Nothing in
--    them is lost: they are part of the copy a member downloads, they go with
--    the account, and at the latest after two years.
-- 5. What only the job board used goes: functions, triggers and hourly work.
--
-- See docs/arsiv/is-platformu.md.

begin;

-- Rather fail and try again than make members wait behind this migration.
set local lock_timeout = '5s';

-- 1. The kind of an account --------------------------------------------------

insert into public.profiles (id, email, full_name, role)
select
  account.id,
  lower(btrim(account.email)),
  nullif(left(btrim(account.raw_user_meta_data ->> 'full_name'), 120), ''),
  entitlement.account_role
from public.marketplace_entitlements as entitlement
inner join auth.users as account on account.id = entitlement.user_id
on conflict (id) do update
  set role = excluded.role
  where profiles.role is distinct from excluded.role;

-- 2. Paused captains ---------------------------------------------------------

create table private.bluedeck_paused_captains (
  user_id uuid primary key references auth.users (id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 1 and 240),
  paused_by uuid references auth.users (id) on delete set null,
  paused_at timestamptz not null default statement_timestamp()
);
create index bluedeck_paused_captains_paused_by_idx
on private.bluedeck_paused_captains (paused_by);
alter table private.bluedeck_paused_captains enable row level security;
comment on table private.bluedeck_paused_captains is
  'Captains an administrator is looking at: they invite nobody and delete no yacht.';

insert into private.bluedeck_paused_captains (
  user_id, reason, paused_by, paused_at
)
select distinct on (access.user_id)
  access.user_id,
  access.review_note,
  access.reviewed_by,
  access.reviewed_at
from public.employer_access as access
where access.status in ('suspended', 'rejected')
order by access.user_id, access.reviewed_at desc;

-- 3. The archive -------------------------------------------------------------

create schema job_archive;
revoke all on schema job_archive from public;
comment on schema job_archive is
  'The records of the job board BlueDeck had until the end of 2026. Closed: see docs/arsiv/is-platformu.md.';

do $$
declare
  place record;
begin
  -- Nothing reacts to these records any more.
  for place in
    select tgname as name, tgrelid::regclass as records
    from pg_trigger
    where not tgisinternal
      and tgrelid = any (array[
        'public.job_posts',
        'public.job_applications',
        'public.job_application_team_members',
        'public.saved_job_posts',
        'public.saved_crew_profiles',
        'public.crew_team_relationships',
        'public.employer_access',
        'public.marketplace_entitlements',
        'private.bluedeck_hidden_profiles'
      ]::regclass[])
  loop
    execute format('drop trigger %I on %s', place.name, place.records);
  end loop;
end;
$$;

-- What was told about jobs, and what was reported about them.
create table job_archive.notifications as
select entry.*
from private.bluedeck_notifications as entry
where entry.kind like 'application%'
  or entry.kind like 'job%'
  or entry.kind like 'team%'
  or entry.kind = 'profile_hidden';
delete from private.bluedeck_notifications as entry
using job_archive.notifications as kept
where kept.id = entry.id;

create table job_archive.reports as
select report.*
from private.bluedeck_reports as report
where report.kind in ('crew', 'job', 'application', 'team')
  or report.outcome = 'content_removed';
delete from private.bluedeck_reports as report
using job_archive.reports as kept
where kept.id = report.id;

-- What somebody was looking for.
create table job_archive.wishes as
select
  profile.id as crew_profile_id,
  profile.user_id,
  profile.seeking_positions,
  profile.work_preferences,
  profile.notes,
  statement_timestamp() as archived_at
from public.crew_profiles as profile
where cardinality(profile.seeking_positions) > 0
  or cardinality(profile.work_preferences) > 0
  or nullif(btrim(profile.notes), '') is not null;

alter table private.bluedeck_notifications drop column job_post_id;
alter table private.bluedeck_conversations drop column job_post_id;
delete from private.bluedeck_conversation_openings where yacht_id is null;
alter table private.bluedeck_conversation_openings drop column job_post_id;

-- Lists that only the machinery of the job board needed.
delete from private.bluedeck_resource_quota_locks
where quota_scope like 'job-%' or quota_scope like 'saved-list:%';
drop table private.bluedeck_job_application_member_reservations;
drop table private.bluedeck_known_employers;
drop table private.bluedeck_unmatched_job_posts;
drop table private.job_listing_number_slots;

alter table public.job_posts set schema job_archive;
alter table public.job_post_events set schema job_archive;
alter table public.job_applications set schema job_archive;
alter table public.job_application_events set schema job_archive;
alter table public.job_application_snapshots set schema job_archive;
alter table public.job_application_team_members set schema job_archive;
alter table public.saved_job_posts set schema job_archive;
alter table public.saved_crew_profiles set schema job_archive;
alter table public.crew_team_relationships set schema job_archive;
alter table public.employer_access set schema job_archive;
alter table public.employer_access_events set schema job_archive;
alter table public.marketplace_entitlements set schema job_archive;
alter table private.bluedeck_job_alerts set schema job_archive;
alter table job_archive.bluedeck_job_alerts rename to job_alerts;
alter table private.bluedeck_hidden_profiles set schema job_archive;
alter table job_archive.bluedeck_hidden_profiles rename to hidden_profiles;

-- Whoever leaves BlueDeck takes these records along, by themselves.
alter table job_archive.job_posts
  alter column updated_by drop not null,
  drop constraint job_posts_created_by_fkey,
  drop constraint job_posts_updated_by_fkey,
  drop constraint job_posts_published_by_fkey,
  drop constraint job_posts_closed_by_fkey,
  add constraint job_posts_created_by_fkey
    foreign key (created_by) references auth.users (id) on delete cascade,
  add constraint job_posts_updated_by_fkey
    foreign key (updated_by) references auth.users (id) on delete set null,
  add constraint job_posts_published_by_fkey
    foreign key (published_by) references auth.users (id) on delete set null,
  add constraint job_posts_closed_by_fkey
    foreign key (closed_by) references auth.users (id) on delete set null;
alter table job_archive.job_post_events
  drop constraint job_post_events_job_post_id_fkey,
  add constraint job_post_events_job_post_id_fkey
    foreign key (job_post_id) references job_archive.job_posts (id)
    on delete cascade;
alter table job_archive.job_applications
  alter column updated_by drop not null,
  drop constraint job_applications_job_post_id_fkey,
  drop constraint job_applications_applicant_user_id_fkey,
  drop constraint job_applications_crew_profile_id_fkey,
  drop constraint job_applications_updated_by_fkey,
  add constraint job_applications_job_post_id_fkey
    foreign key (job_post_id) references job_archive.job_posts (id)
    on delete cascade,
  add constraint job_applications_applicant_user_id_fkey
    foreign key (applicant_user_id) references auth.users (id)
    on delete cascade,
  add constraint job_applications_crew_profile_id_fkey
    foreign key (crew_profile_id) references public.crew_profiles (id)
    on delete cascade,
  add constraint job_applications_updated_by_fkey
    foreign key (updated_by) references auth.users (id) on delete set null;
alter table job_archive.job_application_events
  drop constraint job_application_events_application_id_fkey,
  add constraint job_application_events_application_id_fkey
    foreign key (application_id) references job_archive.job_applications (id)
    on delete cascade;
-- Of people who have left there was nothing in here but an empty line.
delete from job_archive.job_application_team_members as partner
where not exists (
  select 1 from auth.users as account where account.id = partner.member_user_id
);
alter table job_archive.job_application_team_members
  add constraint job_application_team_members_member_user_id_fkey
    foreign key (member_user_id) references auth.users (id) on delete cascade;
alter table job_archive.notifications
  add primary key (id),
  add foreign key (user_id) references auth.users (id) on delete cascade,
  add foreign key (about_user_id) references auth.users (id)
    on delete cascade,
  add foreign key (yacht_id) references public.yachts (id) on delete cascade,
  add foreign key (job_post_id) references job_archive.job_posts (id)
    on delete cascade;
alter table job_archive.reports
  add primary key (id),
  add foreign key (reporter_user_id) references auth.users (id)
    on delete set null,
  add foreign key (reported_user_id) references auth.users (id)
    on delete cascade,
  add foreign key (decided_by) references auth.users (id)
    on delete set null;
alter table job_archive.wishes
  add primary key (crew_profile_id),
  add foreign key (crew_profile_id) references public.crew_profiles (id)
    on delete cascade;

-- What somebody was looking for no longer stands in the profile. The rules for
-- the length of the other fields stay as they were.
drop trigger crew_profile_30_words on public.crew_profiles;
drop index public.crew_profiles_active_directory_idx;
drop index public.crew_profiles_public_directory_page_idx;
alter index public.crew_profiles_public_directory_id_uidx
rename to crew_profiles_crew_id_uidx;
alter table public.crew_profiles
  drop constraint crew_profiles_bounded_collections_check,
  drop constraint crew_profiles_bounded_text_check,
  drop column seeking_positions,
  drop column work_preferences,
  drop column notes,
  add constraint crew_profiles_bounded_collections_check check (
    coalesce(cardinality(current_positions), 0) <= 100
    and octet_length(coalesce(array_to_string(current_positions, ''), ''))
      <= 32768
    and coalesce(cardinality(personal_skills), 0) <= 100
    and octet_length(coalesce(array_to_string(personal_skills, ''), ''))
      <= 32768
    and coalesce(cardinality(personal_characteristics), 0) <= 100
    and octet_length(
      coalesce(array_to_string(personal_characteristics, ''), '')
    ) <= 32768
    and (
      languages is null
      or (
        jsonb_typeof(languages) = 'array'
        and octet_length(languages::text) <= 32768
        and jsonb_array_length(languages) <= 100
      )
    )
  ),
  add constraint crew_profiles_bounded_text_check check (
    octet_length(coalesce(full_name, '')) <= 512
    and octet_length(coalesce(email, '')) <= 320
    and octet_length(coalesce(phone, '')) <= 128
    and octet_length(coalesce(nationality, '')) <= 256
    and octet_length(coalesce(current_position, '')) <= 256
    and octet_length(coalesce(location, '')) <= 512
    and octet_length(coalesce(bio, '')) <= 32768
    and octet_length(coalesce(profile_photo_url, '')) <= 4096
    and octet_length(coalesce(gender, '')) <= 64
    and octet_length(coalesce(smoker, '')) <= 64
    and octet_length(coalesce(visible_tattoos, '')) <= 64
    and octet_length(status) <= 64
    and octet_length(public_crew_id) <= 64
  );
create trigger crew_profile_30_words
before insert or update on public.crew_profiles
for each row execute function private.bluedeck_refuse_objectionable_text(
  'full_name', 'bio', 'location', 'current_position', 'current_positions',
  'personal_skills', 'personal_characteristics'
);

-- 4. Blocks, reports, notifications and support ------------------------------

-- A block is always about a person now. Somebody who was only known by a job
-- post has no name in the list.
delete from private.bluedeck_member_blocks as block
using private.bluedeck_member_blocks as other
where other.blocker_user_id = block.blocker_user_id
  and other.blocked_user_id = block.blocked_user_id
  and (other.known_from = 'person') >= (block.known_from = 'person')
  and other.id <> block.id
  and (other.known_from = 'person', other.id)
    > (block.known_from = 'person', block.id);
update private.bluedeck_member_blocks as block
set known_as = jsonb_build_object('kind', 'person', 'name', '')
where block.known_as ->> 'kind' <> 'person';
drop trigger bluedeck_member_blocks_forget on private.bluedeck_member_blocks;
alter table private.bluedeck_member_blocks
  drop column known_from,
  add constraint bluedeck_member_blocks_pair_key
    unique (blocker_user_id, blocked_user_id);
create trigger bluedeck_member_blocks_forget
after insert on private.bluedeck_member_blocks
for each row execute function private.bluedeck_forget_blocked_person();

alter table private.bluedeck_reports
  drop constraint bluedeck_reports_check,
  drop constraint bluedeck_reports_kind_check,
  drop constraint bluedeck_reports_outcome_check,
  add constraint bluedeck_reports_kind_check check (
    kind in ('conversation', 'invitation', 'captain', 'crew_member')
  ),
  add constraint bluedeck_reports_outcome_check check (
    outcome in ('no_problem', 'account_suspended')
  ),
  add constraint bluedeck_reports_check check (
    (status = 'open') = (outcome is null)
    and (status = 'open') = (decided_at is null)
    and (lifted_at is null or outcome = 'account_suspended')
  );

alter table private.bluedeck_notifications
  drop constraint bluedeck_notifications_kind_check,
  add constraint bluedeck_notifications_kind_check check (
    kind in (
      'crew_invited', 'invitation_answered', 'crew_left', 'crew_removed',
      'checklist_assigned', 'checklist_returned', 'checklist_done',
      'checklists_due', 'document_expiring', 'report_received',
      'support_message'
    )
  );

alter table private.bluedeck_notification_settings
  drop constraint bluedeck_notification_settings_topics_off_check;
update private.bluedeck_notification_settings
set topics_off = array_remove(topics_off, 'work')
where 'work' = any (topics_off);
alter table private.bluedeck_notification_settings
  add constraint bluedeck_notification_settings_topics_off_check check (
    topics_off <@ array['yacht', 'messages', 'documents']
  );

alter table public.contact_messages
  drop constraint contact_messages_topic_check;
update public.contact_messages
set topic = 'general'
where topic = 'recruitment';
alter table public.contact_messages
  add constraint contact_messages_topic_check check (
    topic in ('account', 'yacht-os', 'general')
  );

-- 5. Functions that stay, without jobs ---------------------------------------

-- Accounts

create or replace function private.bluedeck_account_overview(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object(
    'role', base.role,
    'position', coalesce(
      nullif(btrim(crew.current_position), ''),
      nullif(btrim(crew.current_positions[1]), ''),
      ''
    ),
    'name', private.bluedeck_person_name(account.id),
    'photo', coalesce(nullif(btrim(crew.profile_photo_url), ''), ''),
    'profileId', crew.id,
    'crewId', coalesce(crew.public_crew_id, ''),
    -- Only the own blocks: that somebody blocked this member is not told.
    'blocksPeople', exists (
      select 1
      from private.bluedeck_member_blocks as block
      where block.blocker_user_id = account.id
    ),
    'complete', base.id is not null and crew.id is not null
  )
  from auth.users as account
  left join public.profiles as base
    on base.id = account.id
  left join public.crew_profiles as crew
    on crew.user_id = account.id
  where account.id = p_user_id
    and account.deleted_at is null;
$function$;
create or replace function private.bluedeck_account_ties(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object(
    'yachts', (
      select count(*)
      from public.yachts as yacht
      where yacht.owner_id = p_user_id
    ),
    'yachtsOnBoard', (
      select count(*)
      from public.yacht_crew_memberships as membership
      inner join public.crew_profiles as profile
        on profile.id = membership.crew_profile_id
      where profile.user_id = p_user_id
        and lower(btrim(membership.status)) = 'active'
    )
  );
$function$;
create or replace function private.bluedeck_ensure_default_signup_account(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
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

  return true;
end;
$function$;
create function private.bluedeck_works_on_board()
returns boolean
language sql
stable
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
  select
    private.bluedeck_is_active_account()
    and exists (
      select 1
      from public.profiles as profile
      where profile.id = auth.uid()
        and profile.role in ('crew', 'captain')
    );
$function$;
revoke all on function private.bluedeck_works_on_board() from public;

create or replace function private.bluedeck_may_store_file(p_bucket_id text, p_name text)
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
          private.bluedeck_works_on_board()
          and private.bluedeck_owns_crew_profile_storage_path(p_name)
        )
      when 'crew-documents' then
        private.bluedeck_works_on_board()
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
create or replace function private.bluedeck_is_captain_paused(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1
    from private.bluedeck_paused_captains as pause
    where pause.user_id = p_user_id
  );
$function$;

-- Whether this account may bring crew on board of this yacht.
create or replace function private.bluedeck_has_yacht_invitation_authority(p_actor_user_id uuid, p_yacht_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1
    from public.yachts as yacht
    inner join public.profiles as profile
      on profile.id = yacht.owner_id
     and profile.role in ('captain', 'owner', 'management')
    inner join auth.users as account
      on account.id = yacht.owner_id
     and account.email_confirmed_at is not null
     and account.deleted_at is null
     and (
       account.banned_until is null
       or account.banned_until <= statement_timestamp()
     )
    where yacht.id = p_yacht_id
      and yacht.owner_id = p_actor_user_id
      and not private.bluedeck_is_captain_paused(p_actor_user_id)
  );
$function$;

create or replace function private.bluedeck_lock_photo_owner(p_user_id uuid)
returns uuid
language sql
security definer
set search_path to ''
as $function$
  select profile.id
  from public.crew_profiles as profile
  where profile.user_id = p_user_id
    and exists (
      select 1
      from public.profiles as base
      where base.id = p_user_id
        and base.role in ('crew', 'captain')
    )
  for update;
$function$;
create or replace function public.bluedeck_account_settings(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object(
    'name', coalesce(
      nullif(btrim(base.full_name), ''),
      nullif(btrim(crew.full_name), ''),
      nullif(btrim(account.raw_user_meta_data ->> 'full_name'), ''),
      ''
    ),
    'role', base.role,
    'position', coalesce(
      nullif(btrim(crew.current_position), ''),
      nullif(btrim(crew.current_positions[1]), ''),
      ''
    ),
    'ties', private.bluedeck_account_ties(account.id)
  )
  from auth.users as account
  inner join public.profiles as base
    on base.id = account.id
  left join public.crew_profiles as crew
    on crew.user_id = account.id
  where account.id = p_user_id
    and account.deleted_at is null;
$function$;
create or replace function public.bluedeck_change_account_role(p_user_id uuid, p_role text, p_position text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  next_role text := lower(btrim(coalesce(p_role, '')));
  next_position text := btrim(coalesce(p_position, ''));
  present_role text;
  ties jsonb;
begin
  if next_role not in ('crew', 'captain', 'owner', 'management')
    or char_length(next_position) not between 1 and 120
  then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  perform 1
  from auth.users as account
  where account.id = p_user_id
    and account.email_confirmed_at is not null
    and account.deleted_at is null
    and (
      account.banned_until is null
      or account.banned_until <= statement_timestamp()
    )
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select profile.role
  into present_role
  from public.profiles as profile
  where profile.id = p_user_id
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  -- A crew account cannot run a yacht, and an owner cannot be on board as
  -- crew: nothing may be left behind that nobody can open.
  ties := private.bluedeck_account_ties(p_user_id);
  if (
      next_role = 'crew'
      and present_role <> 'crew'
      and (ties ->> 'yachts')::integer > 0
    )
    or (
      next_role in ('owner', 'management')
      and present_role in ('crew', 'captain')
      and (ties ->> 'yachtsOnBoard')::integer > 0
    )
  then
    return jsonb_build_object('ok', false, 'reason', 'open_work', 'ties', ties);
  end if;

  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
        || jsonb_build_object(
          'role', next_role,
          'position', next_position,
          'bluedeck_account_role', next_role,
          'bluedeck_signup_position', next_position
        ),
      updated_at = statement_timestamp()
  where id = p_user_id;

  update public.profiles
  set role = next_role
  where id = p_user_id;

  update public.crew_profiles
  set current_position = next_position,
      current_positions = array[next_position]
  where user_id = p_user_id;

  return jsonb_build_object(
    'ok', true,
    'role', next_role,
    'position', next_position
  );
end;
$function$;
create or replace function public.bluedeck_open_account(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  overview jsonb := private.bluedeck_account_overview(p_user_id);
  usual_position text;
begin
  if overview is null then
    return null;
  end if;

  if not (overview ->> 'complete')::boolean then
    insert into public.profiles (id, email, full_name, role)
    select
      account.id,
      lower(btrim(account.email)),
      nullif(left(btrim(account.raw_user_meta_data ->> 'full_name'), 120), ''),
      case
        when lower(btrim(account.raw_app_meta_data ->> 'role')) in (
          'captain', 'owner', 'management'
        )
        then lower(btrim(account.raw_app_meta_data ->> 'role'))
        else 'crew'
      end
    from auth.users as account
    where account.id = p_user_id
    on conflict (id) do nothing;

    insert into public.crew_profiles (
      user_id,
      email,
      full_name,
      current_positions
    )
    select
      account.id,
      lower(btrim(account.email)),
      nullif(left(btrim(account.raw_user_meta_data ->> 'full_name'), 120), ''),
      '{}'::text[]
    from auth.users as account
    where account.id = p_user_id
    on conflict (user_id) where user_id is not null do nothing;

    overview := private.bluedeck_account_overview(p_user_id);
  end if;

  if overview ->> 'position' = '' then
    select coalesce(
      nullif(
        left(
          btrim(account.raw_app_meta_data ->> 'bluedeck_signup_position'),
          120
        ),
        ''
      ),
      nullif(left(btrim(account.raw_app_meta_data ->> 'position'), 120), ''),
      case overview ->> 'role'
        when 'captain' then 'Captain'
        when 'owner' then 'Owner'
        when 'management' then 'Yacht Manager'
      end
    )
    into usual_position
    from auth.users as account
    where account.id = p_user_id;

    if usual_position is not null then
      update public.crew_profiles
      set current_position = usual_position,
          current_positions = array[usual_position]
      where user_id = p_user_id;

      overview := private.bluedeck_account_overview(p_user_id);
    end if;
  end if;

  return overview;
end;
$function$;
create or replace function public.bluedeck_provision_signup_account(p_user_id uuid, p_email text, p_full_name text, p_account_role text, p_position text)
returns boolean
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  normalized_email text := lower(btrim(coalesce(p_email, '')));
  normalized_name text := btrim(coalesce(p_full_name, ''));
  normalized_role text := lower(btrim(coalesce(p_account_role, '')));
  normalized_position text := btrim(coalesce(p_position, ''));
  account_metadata jsonb;
  account_email text;
  account_confirmed_at timestamptz;
  provisioning_state text;
begin
  if p_user_id is null
    or normalized_email = ''
    or octet_length(normalized_email) > 320
    or normalized_name = ''
    or octet_length(normalized_name) > 512
    or normalized_role not in ('crew', 'captain', 'owner', 'management')
    or normalized_position = ''
    or octet_length(normalized_position) > 256
  then
    return false;
  end if;

  select
    lower(btrim(coalesce(account.email, ''))),
    coalesce(account.raw_app_meta_data, '{}'::jsonb),
    account.email_confirmed_at
  into account_email, account_metadata, account_confirmed_at
  from auth.users as account
  where account.id = p_user_id
    and account.deleted_at is null
    and (
      account.banned_until is null
      or account.banned_until <= statement_timestamp()
    )
  for update;

  if not found or account_email is distinct from normalized_email then
    return false;
  end if;

  select provisioning.state into provisioning_state
  from private.bluedeck_account_provisioning as provisioning
  where provisioning.user_id = p_user_id
  for update;

  -- Retried signup responses may identify an existing unconfirmed user. Once
  -- finalized, return success without rewriting that member's profile or role.
  if provisioning_state = 'ready' then
    return true;
  end if;

  -- An existing confirmed member must recover through the verified password
  -- session boundary, never through another anonymous signup submission.
  if account_confirmed_at is not null
    or provisioning_state is distinct from 'pending'
    or not private.bluedeck_ensure_default_signup_account(p_user_id)
  then
    return false;
  end if;

  update auth.users as account
  set
    raw_app_meta_data = account_metadata || jsonb_build_object(
      'role', normalized_role,
      'position', normalized_position,
      'bluedeck_account_role', normalized_role,
      'bluedeck_signup_position', normalized_position
    ),
    updated_at = statement_timestamp()
  where account.id = p_user_id;

  update public.profiles as profile
  set
    email = normalized_email,
    full_name = normalized_name,
    role = normalized_role
  where profile.id = p_user_id;

  update public.crew_profiles as profile
  set
    email = normalized_email,
    full_name = normalized_name,
    current_position = normalized_position,
    current_positions = array[normalized_position]::text[]
  where profile.user_id = p_user_id;

  update private.bluedeck_account_provisioning as provisioning
  set
    state = 'ready',
    failure_code = '',
    updated_at = statement_timestamp()
  where provisioning.user_id = p_user_id
    and provisioning.state in ('pending', 'ready');

  if not found then
    raise exception using
      errcode = '23514',
      message = 'The signup provisioning state could not be finalized.';
  end if;

  return true;
end;
$function$;
create or replace function public.bluedeck_recover_signup_account(p_user_id uuid, p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  account_metadata jsonb;
  provisioning_state text;
  profile_role text;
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
      
      and acceptance.source = 'account_signup'
  ) then
    return false;
  end if;

  select lower(btrim(profile.role)) into profile_role
  from public.profiles as profile where profile.id = p_user_id
  for share;
  metadata_account_role := nullif(lower(btrim(account_metadata ->> 'bluedeck_account_role')), '');
  metadata_role := nullif(lower(btrim(account_metadata ->> 'role')), '');

  -- Default signup rows are Crew. A different role can only be preserved if
  -- the protected profile and the account itself already agree.
  if profile_role is null
    or profile_role not in ('crew', 'captain', 'owner', 'management')
    or (
      profile_role <> 'crew'
      and metadata_account_role is null
      and metadata_role is null
    )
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
create or replace function public.bluedeck_save_crew_profile(p_user_id uuid, p_changes jsonb)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  before public.crew_profiles%rowtype;
  mine public.crew_profiles%rowtype;
begin
  select * into before
  from public.crew_profiles
  where user_id = p_user_id
  for update;
  if not found then
    return false;
  end if;
  mine := jsonb_populate_record(before, p_changes);

  update public.crew_profiles
  set full_name = mine.full_name,
      current_position = mine.current_position,
      current_positions = mine.current_positions,
      location = mine.location,
      nationality = mine.nationality,
      date_of_birth = mine.date_of_birth,
      gender = mine.gender,
      marital_status = mine.marital_status,
      height_cm = mine.height_cm,
      weight_kg = mine.weight_kg,
      smoker = mine.smoker,
      visible_tattoos = mine.visible_tattoos,
      phone = mine.phone,
      email = mine.email,
      bio = mine.bio,
      languages = mine.languages,
      personal_skills = mine.personal_skills,
      personal_characteristics = mine.personal_characteristics
  where id = before.id;

  -- The name also stands in the menu, in messages and on the crew list.
  if mine.full_name is distinct from before.full_name then
    perform public.bluedeck_change_account_name(p_user_id, mine.full_name);
  end if;

  -- The first version of the site kept a copy of these with the account.
  -- Nothing reads it, and it must not outlive what the member takes away.
  if p_changes ?| array['phone', 'gender'] then
    update public.profiles
    set phone = null
    where id = p_user_id
      and phone is not null;
    update auth.users
    set raw_user_meta_data = raw_user_meta_data - array['phone', 'gender'],
        updated_at = statement_timestamp()
    where id = p_user_id
      and raw_user_meta_data ?| array['phone', 'gender'];
  end if;
  return true;
end;
$function$;
create or replace function private.bluedeck_guard_crew_related_quota()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare
  maximum_rows integer;
  current_rows bigint;
  existing_row boolean;
begin
  if new.crew_profile_id is null then
    raise exception using
      errcode = '23514',
      message = 'Crew profile id is required.';
  end if;

  maximum_rows := case tg_table_name
    when 'crew_documents' then 100
    when 'crew_references' then 100
    when 'crew_experiences' then 200
    when 'crew_portfolio_photos' then 200
    else 0
  end;

  if maximum_rows = 0 then
    raise exception using
      errcode = 'P0001',
      message = 'Unsupported table of crew records.';
  end if;

  -- Postgres runs BEFORE INSERT triggers before resolving ON CONFLICT. Let a
  -- service-owned upsert of an existing row proceed; it does not increase the
  -- table cardinality and is used for gallery reordering at the quota ceiling.
  execute format(
    'select exists (select 1 from public.%I where id = $1)',
    tg_table_name
  )
  into existing_row
  using new.id;

  if existing_row then
    return new;
  end if;

  -- Serialize inserts for a profile/table pair so concurrent requests cannot
  -- race past the row quota.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      'bluedeck:crew-related:' || tg_table_name || ':' || new.crew_profile_id::text,
      0
    )
  );

  -- Lock the durable parent as well. This gives concurrent inserts a real row
  -- serialization point and ensures the count below observes a predecessor
  -- transaction before evaluating the limit.
  perform 1
  from public.crew_profiles as profile
  where profile.id = new.crew_profile_id
  for update;

  if not found then
    raise exception using
      errcode = '23503',
      message = 'Crew profile does not exist.';
  end if;

  execute format(
    'select count(*) from public.%I where crew_profile_id = $1',
    tg_table_name
  )
  into current_rows
  using new.crew_profile_id;

  if current_rows >= maximum_rows then
    raise exception using
      errcode = '23514',
      message = format('%s row limit reached.', tg_table_name),
      hint = 'Delete an existing record before adding another one.';
  end if;

  return new;
end;
$function$;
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
      )
  );
end;
$function$;
-- A photo that only an application still showed waits for a decision, like the
-- other files without a place.
insert into private.bluedeck_files_kept_for_review (storage_object_id)
select file.id
from storage.objects as file
where file.bucket_id = 'crew-portfolio'
  and not private.bluedeck_portfolio_file_is_used(file.name)
  and (
    exists (
      select 1
      from job_archive.job_application_snapshots as snapshot
      where strpos(snapshot.media_snapshot::text, file.name) > 0
    )
    or exists (
      select 1
      from job_archive.job_application_team_members as partner
      where strpos(partner.media_snapshot::text, file.name) > 0
    )
  )
on conflict do nothing;

create or replace function public.bluedeck_crew_photo_is_used(p_name text)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select private.bluedeck_stored_file_is_used('crew-portfolio', p_name);
$function$;

-- Yachts and invitations

create or replace function public.bluedeck_set_yacht_suspension(p_admin_user_id uuid, p_yacht_id uuid, p_suspended boolean, p_note text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  captain_id uuid;
  reason_text text := left(btrim(coalesce(p_note, '')), 240);
begin
  perform private.bluedeck_require_administrator(p_admin_user_id);
  if p_suspended and reason_text = '' then
    return jsonb_build_object('ok', false, 'reason', 'note_required');
  end if;

  select yacht.owner_id
  into captain_id
  from public.yachts as yacht
  where yacht.id = p_yacht_id;
  if captain_id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if not p_suspended then
    delete from private.bluedeck_paused_captains as pause
    where pause.user_id = captain_id;
    return jsonb_build_object('ok', true);
  end if;

  insert into private.bluedeck_paused_captains (user_id, reason, paused_by)
  values (captain_id, reason_text, p_admin_user_id)
  on conflict (user_id) do nothing;
  -- Whoever has not answered yet is no longer invited.
  update public.crew_invitations as invitation
  set status = 'revoked',
      revoked_at = statement_timestamp(),
      revoked_by = p_admin_user_id
  where invitation.invited_by = captain_id
    and invitation.status = 'pending';
  return jsonb_build_object('ok', true);
end;
$function$;

create or replace function public.bluedeck_list_yachts_for_admin(p_admin_user_id uuid, p_search text, p_limit integer)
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
      pause.user_id is not null as paused,
      pause.reason as pause_reason,
      pause.paused_at
    from public.yachts as yacht
    left join auth.users as account on account.id = yacht.owner_id
    left join public.profiles as profile on profile.id = yacht.owner_id
    left join private.bluedeck_paused_captains as pause
      on pause.user_id = yacht.owner_id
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
create or replace function public.bluedeck_issue_crew_invitation(p_actor_user_id uuid, p_yacht_id uuid, p_crew_id text, p_invited_email text, p_position text, p_department text, p_token text, p_invite_link text)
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
create or replace function private.bluedeck_issue_crew_invitation_core(p_actor_user_id uuid, p_yacht_id uuid, p_crew_id text, p_invited_email text, p_position text, p_department text, p_token text, p_invite_link text)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  normalized_crew_id text := upper(btrim(coalesce(p_crew_id, '')));
  normalized_recipient_email text := lower(btrim(coalesce(p_invited_email, '')));
  normalized_position text := btrim(coalesce(p_position, ''));
  normalized_department text := btrim(coalesce(p_department, ''));
  recipient_identity_mode text;
  target_profile public.crew_profiles%rowtype;
  target_user_id uuid;
  target_auth_email text;
  target_account_confirmed_at timestamptz;
  target_account_deleted_at timestamptz;
  target_account_banned_until timestamptz;
  matched_profile_ids uuid[];
  existing_membership public.yacht_crew_memberships%rowtype;
  invitation_id uuid;
  invitation_expires_at timestamptz :=
    statement_timestamp() + interval '14 days';
begin
  if p_actor_user_id is null
    or p_yacht_id is null
    or char_length(normalized_position) not between 1 and 80
    or char_length(normalized_department) not between 1 and 80
    or coalesce(p_token, '') !~ '^[0-9a-fA-F-]{36}$'
    or char_length(coalesce(p_invite_link, '')) not between 1 and 500
    or position(p_token in p_invite_link) = 0
  then
    raise exception using errcode = '22023', message = 'Invalid invitation request.';
  end if;

  if normalized_crew_id = '' and normalized_recipient_email = '' then
    raise exception using
      errcode = '22023', message = 'An invitation identity is required.';
  end if;

  perform 1 from auth.users where id = p_actor_user_id for share;
  perform 1 from public.profiles where id = p_actor_user_id for share;
  perform 1 from public.yachts where id = p_yacht_id for share;

  if not private.bluedeck_has_yacht_invitation_authority(
    p_actor_user_id,
    p_yacht_id
  ) then
    raise exception using
      errcode = '42501',
      message = 'This account cannot invite crew to this yacht.';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(
      p_yacht_id::text || ':' || coalesce(
        nullif(normalized_crew_id, ''),
        normalized_recipient_email
      ),
      0
    )
  );

  if normalized_crew_id <> '' then
    recipient_identity_mode := 'crew_id';
    if normalized_crew_id !~ '^[A-Z0-9_-]{1,64}$' then
      raise exception using errcode = '22023', message = 'Invalid Crew ID.';
    end if;

    select profile.*
    into target_profile
    from public.crew_profiles as profile
    inner join public.profiles as base
      on base.id = profile.user_id
     and base.role in ('crew', 'captain')
    inner join auth.users as account
      on account.id = profile.user_id
     and account.email_confirmed_at is not null
     and account.deleted_at is null
     and (
       account.banned_until is null
       or account.banned_until <= statement_timestamp()
     )
    where profile.status = 'active'
      and upper(btrim(profile.public_crew_id)) = normalized_crew_id
    for share of profile, account;

    if target_profile.id is null then
      raise exception using errcode = 'P0002', message = 'Crew profile not found.';
    end if;

    select lower(btrim(account.email))
    into target_auth_email
    from auth.users as account
    where account.id = target_profile.user_id;

    if normalized_recipient_email <> ''
      and normalized_recipient_email <> target_auth_email
    then
      raise exception using
        errcode = '22023',
        message = 'Crew ID and canonical account email do not match.';
    end if;
    target_user_id := target_profile.user_id;
    normalized_recipient_email := '';
  else
    recipient_identity_mode := 'email';
    if char_length(normalized_recipient_email) > 254
      or normalized_recipient_email !~
        '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    then
      raise exception using errcode = '22023', message = 'Invalid crew email.';
    end if;

    select
      account.id,
      lower(btrim(account.email)),
      account.email_confirmed_at,
      account.deleted_at,
      account.banned_until
    into
      target_user_id,
      target_auth_email,
      target_account_confirmed_at,
      target_account_deleted_at,
      target_account_banned_until
    from auth.users as account
    where lower(btrim(account.email)) = normalized_recipient_email
    for share;

    if target_user_id is not null and (
      target_account_confirmed_at is null
      or target_account_deleted_at is not null
      or (
        target_account_banned_until is not null
        and target_account_banned_until > statement_timestamp()
      )
    ) then
      raise exception using errcode = 'P0001', message = 'Crew account is inactive.';
    end if;

    -- Expire and de-duplicate by canonical email before creating or resolving a
    -- placeholder profile. Otherwise every reissue for an unregistered email
    -- could strand another profile while the old pending row blocks the new
    -- invitation's email uniqueness constraint.
    update public.crew_invitations as invitation
    set status = 'expired'
    where invitation.yacht_id = p_yacht_id
      and invitation.identity_mode = 'email'
      and lower(btrim(coalesce(invitation.invited_email, ''))) =
        normalized_recipient_email
      and invitation.status = 'pending'
      and invitation.expires_at <= statement_timestamp();

    if exists (
      select 1
      from public.crew_invitations as invitation
      where invitation.yacht_id = p_yacht_id
        and invitation.identity_mode = 'email'
        and lower(btrim(coalesce(invitation.invited_email, ''))) =
          normalized_recipient_email
        and invitation.status = 'pending'
        and invitation.expires_at > statement_timestamp()
    ) then
      raise exception using errcode = '23505', message = 'A pending invitation already exists.';
    end if;

    -- A terminal placeholder is history, not reusable identity. Reissuing to
    -- the same mailbox allocates a fresh profile, while the old invitation
    -- remains bound to its original target/tombstone.
    delete from private.crew_invitation_placeholders as placeholder
    where placeholder.yacht_id = p_yacht_id
      and placeholder.normalized_email = normalized_recipient_email;

    if target_user_id is not null then
      select array_agg(profile.id order by profile.created_at, profile.id)
      into matched_profile_ids
      from public.crew_profiles as profile
      where profile.user_id = target_user_id;

      if cardinality(coalesce(matched_profile_ids, '{}'::uuid[])) > 1 then
        raise exception using errcode = '23505', message = 'Crew account profile is ambiguous.';
      end if;

      if cardinality(coalesce(matched_profile_ids, '{}'::uuid[])) = 1 then
        select profile.* into target_profile
        from public.crew_profiles as profile
        where profile.id = matched_profile_ids[1]
        for update;
      else
        insert into public.crew_profiles (
          user_id, email, full_name, current_position, status
        )
        values (
          target_user_id,
          normalized_recipient_email,
          left(split_part(normalized_recipient_email, '@', 1), 120),
          normalized_position,
          'active'
        )
        returning * into target_profile;
      end if;
    else
      -- Unregistered placeholders deliberately do not copy the mailbox into a
      -- mutable profile field. The invitation and private target ledger own
      -- recipient identity, and a terminal reissue can therefore allocate a
      -- fresh profile without colliding with historical/poisoned email rows.
      select profile.*
      into target_profile
      from private.crew_invitation_placeholders as placeholder
      inner join public.crew_profiles as profile
        on profile.id = placeholder.crew_profile_id
       and profile.user_id is null
      where placeholder.yacht_id = p_yacht_id
        and placeholder.normalized_email = normalized_recipient_email
      for update of placeholder, profile;

      if target_profile.id is null then
        insert into public.crew_profiles (
          full_name, current_position, status
        )
        values (
          left(split_part(normalized_recipient_email, '@', 1), 120),
          normalized_position,
          'active'
        )
        returning * into target_profile;

        insert into private.crew_invitation_placeholders (
          yacht_id,
          normalized_email,
          crew_profile_id
        ) values (
          p_yacht_id,
          normalized_recipient_email,
          target_profile.id
        );
      end if;
    end if;
  end if;

  update public.crew_invitations as invitation
  set status = 'expired'
  where invitation.yacht_id = p_yacht_id
    and invitation.crew_profile_id = target_profile.id
    and invitation.status = 'pending'
    and invitation.expires_at <= statement_timestamp();

  if exists (
    select 1
    from public.crew_invitations as invitation
    where invitation.yacht_id = p_yacht_id
      and invitation.crew_profile_id = target_profile.id
      and invitation.status = 'pending'
      and invitation.expires_at > statement_timestamp()
  ) then
    raise exception using errcode = '23505', message = 'A pending invitation already exists.';
  end if;

  select membership.*
  into existing_membership
  from public.yacht_crew_memberships as membership
  where membership.yacht_id = p_yacht_id
    and (
      membership.crew_profile_id = target_profile.id
      or (
        recipient_identity_mode = 'email'
        and lower(btrim(coalesce(membership.invited_email, ''))) =
          normalized_recipient_email
        and lower(btrim(coalesce(membership.status, ''))) in (
          'pending',
          'invited'
        )
      )
    )
  order by
    case when membership.crew_profile_id = target_profile.id then 0 else 1 end,
    membership.created_at,
    membership.id
  limit 1
  for update;

  if lower(btrim(coalesce(existing_membership.status, ''))) = 'active' then
    raise exception using errcode = '23505', message = 'Crew member is already active.';
  end if;

  insert into public.crew_invitations (
    yacht_id,
    crew_profile_id,
    invited_by,
    invited_email,
    public_crew_id,
    position,
    department,
    status,
    token,
    invite_link,
    expires_at,
    identity_mode
  )
  values (
    p_yacht_id,
    target_profile.id,
    p_actor_user_id,
    case
      when recipient_identity_mode = 'email' then normalized_recipient_email
      else null
    end,
    case
      when recipient_identity_mode = 'crew_id' then target_profile.public_crew_id
      else null
    end,
    normalized_position,
    normalized_department,
    'pending',
    p_token,
    p_invite_link,
    invitation_expires_at,
    recipient_identity_mode
  )
  returning id into invitation_id;

  if existing_membership.id is not null then
    update public.yacht_crew_memberships
    set crew_profile_id = target_profile.id,
        invited_email = case
          when recipient_identity_mode = 'email' then normalized_recipient_email
          else null
        end,
        position = normalized_position,
        department = normalized_department,
        status = 'invited'
    where id = existing_membership.id;
  else
    insert into public.yacht_crew_memberships (
      yacht_id,
      crew_profile_id,
      invited_email,
      position,
      department,
      status
    )
    values (
      p_yacht_id,
      target_profile.id,
      case
        when recipient_identity_mode = 'email' then normalized_recipient_email
        else null
      end,
      normalized_position,
      normalized_department,
      'invited'
    );
  end if;

  return jsonb_build_object(
    'id', invitation_id,
    'crew_profile_id', target_profile.id,
    'position', normalized_position,
    'department', normalized_department,
    'expires_at', invitation_expires_at
  );
end;
$function$;
create or replace function public.bluedeck_accept_crew_invitation(p_token text, p_user_id uuid, p_full_name text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  invitation_identity record;
  account_email text;
  pinned_target_user_id uuid;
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
    )
  for share;

  if account_email is null then
    return jsonb_build_object('ok', false, 'reason', 'verified_email_required');
  end if;

  select
    invitation.id,
    invitation.invited_by,
    invitation.yacht_id,
    invitation.identity_mode,
    target.target_user_id,
    invitation.invited_email,
    invitation.status,
    invitation.expires_at,
    profile.user_id as profile_user_id
  into invitation_identity
  from public.crew_invitations as invitation
  left join private.crew_invitation_targets as target
    on target.invitation_id = invitation.id
  left join public.crew_profiles as profile
    on profile.id = invitation.crew_profile_id
  where invitation.token = btrim(coalesce(p_token, ''));

  if invitation_identity.yacht_id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  perform 1 from auth.users
    where id = invitation_identity.invited_by for share;
  perform 1 from public.profiles
    where id = invitation_identity.invited_by for share;
  perform 1 from public.yachts
    where id = invitation_identity.yacht_id for share;

  select
    invitation.id,
    invitation.invited_by,
    invitation.yacht_id,
    invitation.identity_mode,
    target.target_user_id,
    invitation.invited_email,
    invitation.status,
    invitation.expires_at,
    profile.user_id as profile_user_id
  into invitation_identity
  from public.crew_invitations as invitation
  left join private.crew_invitation_targets as target
    on target.invitation_id = invitation.id
  left join public.crew_profiles as profile
    on profile.id = invitation.crew_profile_id
  where invitation.token = btrim(coalesce(p_token, ''))
  for update of invitation;

  if invitation_identity.status = 'pending'
    and invitation_identity.expires_at <= statement_timestamp()
  then
    update public.crew_invitations
    set status = 'expired'
    where id = invitation_identity.id
      and status = 'pending';

    insert into private.crew_invitation_targets (
      invitation_id,
      target_user_id
    ) values (
      invitation_identity.id,
      gen_random_uuid()
    )
    on conflict (invitation_id) do nothing;

    return jsonb_build_object('ok', false, 'reason', 'expired');
  end if;

  if invitation_identity.identity_mode = 'email' and (
    case
      when invitation_identity.target_user_id is null
        then lower(btrim(coalesce(invitation_identity.invited_email, ''))) <>
          account_email
      else invitation_identity.target_user_id <> p_user_id
    end
  ) then
    return jsonb_build_object('ok', false, 'reason', 'forbidden');
  end if;

  if invitation_identity.identity_mode = 'crew_id' and (
    invitation_identity.profile_user_id is distinct from p_user_id
    or (
      invitation_identity.target_user_id is not null
      and invitation_identity.target_user_id <> p_user_id
    )
  ) then
    return jsonb_build_object('ok', false, 'reason', 'forbidden');
  end if;

  -- Pin an unbound pre-account invitation to the first verified canonical
  -- account inside this same locked transaction. The immutable conflict path
  -- prevents a later account reusing the email from accepting old history.
  if invitation_identity.target_user_id is null
    and invitation_identity.status = 'pending'
  then
    insert into private.crew_invitation_targets (
      invitation_id,
      target_user_id
    ) values (
      invitation_identity.id,
      p_user_id
    )
    on conflict (invitation_id) do nothing;
  end if;

  select target.target_user_id
  into pinned_target_user_id
  from private.crew_invitation_targets as target
  where target.invitation_id = invitation_identity.id;

  if pinned_target_user_id is distinct from p_user_id then
    return jsonb_build_object('ok', false, 'reason', 'forbidden');
  end if;

  if invitation_identity.status = 'pending'
    and not private.bluedeck_has_yacht_invitation_authority(
      invitation_identity.invited_by,
      invitation_identity.yacht_id
    )
  then
    return jsonb_build_object('ok', false, 'reason', 'issuer_inactive');
  end if;

  return public.bluedeck_accept_crew_invitation_core(
    p_token,
    p_user_id,
    p_full_name
  );
end;
$function$;
create or replace function public.bluedeck_accept_crew_invitation_core(p_token text, p_user_id uuid, p_full_name text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare
  account_email text;
  invitation public.crew_invitations%rowtype;
  invited_profile public.crew_profiles%rowtype;
  resolved_profile_id uuid;
  resolved_membership_id uuid;
  invited_membership_id uuid;
  invited_membership_status text;
  normalized_name text;
  was_already_accepted boolean := false;
begin
  select nullif(lower(btrim(account.email)), '')
  into account_email
  from auth.users as account
  where account.id = p_user_id
    and account.email_confirmed_at is not null;

  if account_email is null then
    return jsonb_build_object('ok', false, 'reason', 'verified_email_required');
  end if;

  select invitation_row.*
  into invitation
  from public.crew_invitations as invitation_row
  where invitation_row.token = btrim(coalesce(p_token, ''))
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if invitation.status = 'revoked' or invitation.revoked_at is not null then
    return jsonb_build_object('ok', false, 'reason', 'revoked');
  end if;

  if invitation.status = 'expired' then
    return jsonb_build_object('ok', false, 'reason', 'expired');
  end if;

  if invitation.status = 'pending' and invitation.expires_at <= now() then
    update public.crew_invitations
    set status = 'expired'
    where id = invitation.id
      and status = 'pending';
    return jsonb_build_object('ok', false, 'reason', 'expired');
  end if;

  if coalesce(invitation.status, '') not in ('pending', 'accepted') then
    return jsonb_build_object('ok', false, 'reason', 'inactive');
  end if;

  if invitation.status = 'pending'
    and not private.bluedeck_has_yacht_invitation_authority(
      invitation.invited_by, invitation.yacht_id
    )
  then
    return jsonb_build_object('ok', false, 'reason', 'issuer_inactive');
  end if;

  if invitation.crew_profile_id is not null then
    select profile.*
    into invited_profile
    from public.crew_profiles as profile
    where profile.id = invitation.crew_profile_id
    for update;
  end if;

  if invited_profile.user_id is not null
    and invited_profile.user_id <> p_user_id
  then
    return jsonb_build_object('ok', false, 'reason', 'forbidden');
  end if;

  if not (
    coalesce(invited_profile.user_id = p_user_id, false)
    or coalesce(
      nullif(lower(btrim(invitation.invited_email)), '') = account_email,
      false
    )
    or coalesce(
      invited_profile.user_id is null
        and nullif(lower(btrim(invited_profile.email)), '') = account_email,
      false
    )
    or exists (
      select 1
      from private.crew_invitation_targets as target
      where target.invitation_id = invitation.id
        and target.target_user_id = p_user_id
        and invitation.identity_mode = 'email'
    )
  ) then
    return jsonb_build_object('ok', false, 'reason', 'forbidden');
  end if;

  if invitation.status = 'accepted' then
    was_already_accepted := true;

    if invited_profile.user_id = p_user_id then
      return jsonb_build_object(
        'ok', true,
        'already_accepted', true,
        'crew_profile_id', invited_profile.id
      );
    end if;

    if invited_profile.user_id is not null then
      return jsonb_build_object('ok', false, 'reason', 'already_claimed');
    end if;
  end if;

  select profile.id
  into resolved_profile_id
  from public.crew_profiles as profile
  where profile.user_id = p_user_id
  for update;

  if resolved_profile_id is null
    and invited_profile.id is not null
    and invited_profile.user_id is null
    and nullif(lower(btrim(invited_profile.email)), '') = account_email
  then
    update public.crew_profiles
    set user_id = p_user_id,
        email = coalesce(nullif(btrim(email), ''), account_email)
    where id = invited_profile.id
      and user_id is null
    returning id into resolved_profile_id;
  end if;

  if resolved_profile_id is null then
    select profile.id
    into resolved_profile_id
    from public.crew_profiles as profile
    where profile.user_id is null
      and nullif(lower(btrim(profile.email)), '') = account_email
    for update;

    if resolved_profile_id is not null then
      update public.crew_profiles
      set user_id = p_user_id
      where id = resolved_profile_id
        and user_id is null
      returning id into resolved_profile_id;
    end if;
  end if;

  if resolved_profile_id is null then
    normalized_name := left(
      coalesce(
        nullif(btrim(p_full_name), ''),
        split_part(account_email, '@', 1),
        'BlueDeck crew'
      ),
      120
    );

    begin
      insert into public.crew_profiles (user_id, email, full_name)
      values (p_user_id, account_email, normalized_name)
      returning id into resolved_profile_id;
    exception
      when unique_violation then
        select profile.id
        into resolved_profile_id
        from public.crew_profiles as profile
        where profile.user_id = p_user_id;

        if resolved_profile_id is null then
          raise;
        end if;
    end;
  end if;

  select membership.id
  into resolved_membership_id
  from public.yacht_crew_memberships as membership
  where membership.yacht_id = invitation.yacht_id
    and membership.crew_profile_id = resolved_profile_id
  order by
    case lower(coalesce(membership.status, ''))
      when 'active' then 0
      when 'invited' then 1
      when 'pending' then 1
      else 2
    end,
    membership.created_at nulls last,
    membership.id
  limit 1
  for update;

  select membership.id, membership.status
  into invited_membership_id, invited_membership_status
  from public.yacht_crew_memberships as membership
  where membership.yacht_id = invitation.yacht_id
    and (
      membership.crew_profile_id = invitation.crew_profile_id
      or (
        nullif(lower(btrim(invitation.invited_email)), '') is not null
        and nullif(lower(btrim(membership.invited_email)), '') =
          nullif(lower(btrim(invitation.invited_email)), '')
      )
    )
  order by
    case
      when membership.crew_profile_id = invitation.crew_profile_id then 0
      else 1
    end,
    membership.created_at
  limit 1
  for update;

  if resolved_membership_id is not null
    and invited_membership_id is not null
    and resolved_membership_id <> invited_membership_id
  then
    if lower(coalesce(invited_membership_status, '')) not in ('invited', 'pending') then
      return jsonb_build_object('ok', false, 'reason', 'membership_conflict');
    end if;

    delete from public.yacht_crew_memberships
    where id = invited_membership_id;
    invited_membership_id := null;
  end if;

  if resolved_membership_id is not null then
    update public.yacht_crew_memberships
    set invited_email = coalesce(
          nullif(btrim(invitation.invited_email), ''),
          account_email
        ),
        position = invitation.position,
        department = invitation.department,
        status = 'active'
    where id = resolved_membership_id;
  elsif invited_membership_id is not null then
    update public.yacht_crew_memberships
    set crew_profile_id = resolved_profile_id,
        invited_email = coalesce(
          nullif(btrim(invitation.invited_email), ''),
          account_email
        ),
        position = invitation.position,
        department = invitation.department,
        status = 'active'
    where id = invited_membership_id;
  else
    insert into public.yacht_crew_memberships (
      yacht_id,
      crew_profile_id,
      invited_email,
      position,
      department,
      status
    )
    values (
      invitation.yacht_id,
      resolved_profile_id,
      coalesce(nullif(btrim(invitation.invited_email), ''), account_email),
      invitation.position,
      invitation.department,
      'active'
    );
  end if;

  if was_already_accepted then
    update public.crew_invitations
    set crew_profile_id = resolved_profile_id
    where id = invitation.id
      and status = 'accepted';
  else
    update public.crew_invitations
    set crew_profile_id = resolved_profile_id,
        status = 'accepted',
        accepted_at = now()
    where id = invitation.id
      and status = 'pending';

    if not found then
      raise exception using
        errcode = '40001',
        message = 'Invitation state changed during acceptance.';
    end if;
  end if;

  return jsonb_build_object(
    'ok', true,
    'already_accepted', was_already_accepted,
    'crew_profile_id', resolved_profile_id
  );
end;
$function$;
-- Conversations, blocks and reports

drop function private.bluedeck_conversation_occasion(uuid, uuid, uuid, uuid);
drop function private.bluedeck_person_behind(uuid, text, text, uuid);

-- One at a time for the same two people, whoever of them begins.
create function private.bluedeck_lock_two_people(p_user_id uuid, p_other_user_id uuid)
returns void
language sql
security definer
set search_path to ''
as $function$
  select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'bluedeck:two-people:'
      || least(p_user_id::text, p_other_user_id::text) || ':'
      || greatest(p_user_id::text, p_other_user_id::text),
    0
  ));
$function$;

-- The yacht two people write about.
create function private.bluedeck_conversation_occasion(p_viewer_user_id uuid, p_yacht_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object(
    'kind', 'yacht',
    'id', yacht.id,
    'name', yacht.name,
    'own', yacht.owner_id = p_viewer_user_id
  )
  from public.yachts as yacht
  where yacht.id = p_yacht_id;
$function$;

-- Finds out who is meant. A page never learns the number of an account.
create function private.bluedeck_person_behind(p_viewer_user_id uuid, p_kind text, p_subject_id text)
returns table(person_id uuid, subject_id uuid, yacht_id uuid, name text)
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  subject uuid := p_subject_id::uuid;
begin
  case p_kind
    when 'conversation' then
      return query
      select
        membership.other_user_id,
        conversation.id,
        conversation.yacht_id,
        private.bluedeck_person_name(membership.other_user_id)
      from private.bluedeck_conversation_members as membership
      inner join private.bluedeck_conversations as conversation
        on conversation.id = membership.conversation_id
      where membership.conversation_id = subject
        and membership.user_id = p_viewer_user_id;
    when 'invitation' then
      return query
      select
        invitation.invited_by,
        invitation.id,
        invitation.yacht_id,
        private.bluedeck_person_name(invitation.invited_by)
      from public.crew_invitations as invitation
      left join public.crew_profiles as profile
        on profile.id = invitation.crew_profile_id
      left join private.crew_invitation_targets as target
        on target.invitation_id = invitation.id
      where invitation.token = subject::text
        and invitation.invited_by is not null
        and p_viewer_user_id in (profile.user_id, target.target_user_id)
        and (
          invitation.status = 'accepted'
          or (
            invitation.status = 'pending'
            and invitation.expires_at > statement_timestamp()
          )
        );
    when 'captain' then
      return query
      select
        yacht.owner_id,
        yacht.id,
        yacht.id,
        private.bluedeck_person_name(yacht.owner_id)
      from public.yachts as yacht
      where yacht.id = subject
        and yacht.owner_id is not null
        and exists (
          select 1
          from public.yacht_crew_memberships as membership
          inner join public.crew_profiles as profile
            on profile.id = membership.crew_profile_id
          where membership.yacht_id = yacht.id
            and membership.status = 'active'
            and profile.user_id = p_viewer_user_id
        );
    when 'crew_member' then
      return query
      select
        profile.user_id,
        membership.id,
        yacht.id,
        private.bluedeck_person_name(profile.user_id)
      from public.yacht_crew_memberships as membership
      inner join public.yachts as yacht
        on yacht.id = membership.yacht_id
       and yacht.owner_id = p_viewer_user_id
      inner join public.crew_profiles as profile
        on profile.id = membership.crew_profile_id
      where membership.id = subject
        and membership.status = 'active'
        and profile.user_id is not null;
    else
      raise exception using
        errcode = '22023',
        message = 'This cannot be blocked, reported or written to.';
  end case;
end;
$function$;
create or replace function private.bluedeck_reported_content(p_kind text, p_subject_id uuid, p_reported_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select coalesce(case p_kind
    when 'conversation' then (
      select jsonb_build_object('messages', coalesce(
        jsonb_agg(
          jsonb_build_object(
            'from', case
              when latest.sender_user_id = p_reported_user_id then 'reported'
              else 'reporter'
            end,
            'text', latest.body,
            'at', latest.created_at
          )
          order by latest.id
        ),
        '[]'::jsonb
      ))
      from (
        select
          message.id,
          message.sender_user_id,
          message.body,
          message.created_at
        from private.bluedeck_messages as message
        where message.conversation_id = p_subject_id
        order by message.id desc
        limit 30
      ) as latest
    )
    when 'invitation' then (
      select jsonb_build_object(
        'yacht', yacht.name, 'position', invitation.position
      )
      from public.crew_invitations as invitation
      inner join public.yachts as yacht on yacht.id = invitation.yacht_id
      where invitation.id = p_subject_id
    )
    when 'captain' then (
      select jsonb_build_object('yacht', yacht.name)
      from public.yachts as yacht
      where yacht.id = p_subject_id
    )
    when 'crew_member' then (
      select jsonb_build_object(
        'yacht', yacht.name, 'position', membership.position
      )
      from public.yacht_crew_memberships as membership
      inner join public.yachts as yacht on yacht.id = membership.yacht_id
      where membership.id = p_subject_id
    )
  end, '{}'::jsonb);
$function$;
create or replace function private.bluedeck_are_apart(p_user_id uuid, p_other_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1
    from private.bluedeck_member_blocks as block
    where (block.blocker_user_id, block.blocked_user_id) in (
      (p_user_id, p_other_user_id), (p_other_user_id, p_user_id)
    )
  );
$function$;

create or replace function private.bluedeck_conversation_state(p_user_id uuid, p_other_user_id uuid)
returns text
language sql
stable
security definer
set search_path to ''
as $function$
  select case
    when exists (
      select 1
      from private.bluedeck_member_blocks as block
      where block.blocker_user_id = p_user_id
        and block.blocked_user_id = p_other_user_id
    ) then 'blocked'
    when private.bluedeck_are_apart(p_user_id, p_other_user_id)
      or not public.bluedeck_account_is_ready(p_other_user_id)
      then 'unavailable'
    else 'open'
  end;
$function$;
create or replace function private.bluedeck_refuse_blocked_pair(p_actor_user_id uuid, p_other_user_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  -- A captain can put the own profile on board.
  if p_actor_user_id = p_other_user_id then
    return;
  end if;
  perform private.bluedeck_lock_two_people(p_actor_user_id, p_other_user_id);
  if exists (
    select 1
    from private.bluedeck_member_blocks as block
    where block.blocker_user_id = p_actor_user_id
      and block.blocked_user_id = p_other_user_id
  ) then
    raise exception using
      errcode = 'BD002',
      message = 'You blocked this person.';
  end if;
  if private.bluedeck_are_apart(p_actor_user_id, p_other_user_id) then
    raise exception using
      errcode = '22023',
      message = 'This person cannot be invited.';
  end if;
end;
$function$;
create or replace function public.bluedeck_block_member(p_user_id uuid, p_kind text, p_subject_id text, p_member_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  person record;
  waiting record;
  new_block_id uuid;
begin
  select behind.*
  into person
  from private.bluedeck_person_behind(
    p_user_id, p_kind, p_subject_id
  ) as behind;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if person.person_id = p_user_id then
    return jsonb_build_object('ok', false, 'reason', 'yourself');
  end if;
  if (
    select count(*)
    from private.bluedeck_member_blocks as block
    where block.blocker_user_id = p_user_id
  ) >= 1000 then
    return jsonb_build_object('ok', false, 'reason', 'too_many');
  end if;

  perform private.bluedeck_lock_two_people(p_user_id, person.person_id);
  insert into private.bluedeck_member_blocks as block (
    blocker_user_id, blocked_user_id, known_as
  )
  values (
    p_user_id,
    person.person_id,
    jsonb_build_object('kind', 'person', 'name', person.name)
  )
  on conflict (blocker_user_id, blocked_user_id) do update
    set known_as = excluded.known_as
  returning block.id into new_block_id;

  -- Whatever waits between the two ends here: own invitations are taken back,
  -- received ones declined.
  for waiting in
    select
      invitation.id,
      invitation.yacht_id,
      invitation.crew_profile_id,
      invitation.invited_by = p_user_id as own
    from public.crew_invitations as invitation
    left join public.crew_profiles as profile
      on profile.id = invitation.crew_profile_id
    left join private.crew_invitation_targets as target
      on target.invitation_id = invitation.id
    where invitation.status = 'pending'
      and invitation.expires_at > statement_timestamp()
      and (
        (
          invitation.invited_by = p_user_id
          and person.person_id in (profile.user_id, target.target_user_id)
        )
        or (
          invitation.invited_by = person.person_id
          and p_user_id in (profile.user_id, target.target_user_id)
        )
      )
    order by invitation.id
    for update of invitation
  loop
    update public.crew_invitations as invitation
    set status = case when waiting.own then 'revoked' else 'declined' end,
        revoked_by = case when waiting.own then p_user_id end
    where invitation.id = waiting.id;
    perform private.bluedeck_release_invited_membership(
      waiting.yacht_id, waiting.crew_profile_id
    );
  end loop;

  return jsonb_build_object('ok', true, 'blockId', new_block_id);
end;
$function$;
create or replace function public.bluedeck_find_block(p_user_id uuid, p_kind text, p_subject_id text, p_member_id uuid default null)
returns uuid
language sql
stable
security definer
set search_path to ''
as $function$
  select block.id
  from private.bluedeck_person_behind(p_user_id, p_kind, p_subject_id)
    as behind
  inner join private.bluedeck_member_blocks as block
    on block.blocker_user_id = p_user_id
   and block.blocked_user_id = behind.person_id;
$function$;

create or replace function public.bluedeck_report_member(p_user_id uuid, p_kind text, p_subject_id text, p_member_id uuid, p_reason text, p_note text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  person record;
  note_text text := btrim(coalesce(p_note, ''));
begin
  select behind.*
  into person
  from private.bluedeck_person_behind(
    p_user_id, p_kind, p_subject_id
  ) as behind;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if person.person_id = p_user_id then
    return jsonb_build_object('ok', false, 'reason', 'yourself');
  end if;
  -- Sent once more after a lost answer it is no second report. Everything else
  -- is: what somebody adds later must not replace what was seen before.
  if exists (
    select 1
    from private.bluedeck_reports as report
    where report.reporter_user_id = p_user_id
      and report.reported_user_id = person.person_id
      and report.kind = p_kind
      and report.subject_id = person.subject_id
      and report.reason = p_reason
      and report.note = note_text
      and report.created_at > statement_timestamp() - interval '10 minutes'
  ) then
    return jsonb_build_object('ok', true);
  end if;
  if (
    select count(*)
    from private.bluedeck_reports as report
    where report.reporter_user_id = p_user_id
      and report.created_at > statement_timestamp() - interval '1 day'
  ) >= 20 then
    return jsonb_build_object('ok', false, 'reason', 'too_many');
  end if;

  insert into private.bluedeck_reports (
    reporter_user_id, reported_user_id, kind, subject_id, reason, note, content
  )
  values (
    p_user_id,
    person.person_id,
    p_kind,
    person.subject_id,
    p_reason,
    note_text,
    private.bluedeck_reported_content(
      p_kind, person.subject_id, person.person_id
    )
  );
  return jsonb_build_object('ok', true);
end;
$function$;
create or replace function public.bluedeck_list_conversations(p_user_id uuid, p_limit integer default 30)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', entry.id,
      'name', private.bluedeck_person_name(entry.other_user_id),
      'about', private.bluedeck_conversation_occasion(
        p_user_id, entry.yacht_id
      ),
      'text', left(last_message.body, 200),
      'mine', last_message.sender_user_id = p_user_id,
      'at', entry.last_message_at,
      'unread', (
        select count(*)
        from (
          select 1
          from private.bluedeck_messages as message
          where message.conversation_id = entry.id
            and message.id > greatest(
              entry.last_read_message_id, entry.cleared_message_id
            )
            and message.sender_user_id <> p_user_id
          limit 100
        ) as new_message
      )
    )
    order by entry.last_message_at desc, entry.id desc
  ), '[]'::jsonb)
  from (
    select
      conversation.id,
      conversation.yacht_id,
      conversation.last_message_id,
      conversation.last_message_at,
      membership.other_user_id,
      membership.last_read_message_id,
      membership.cleared_message_id
    from private.bluedeck_conversation_members as membership
    inner join private.bluedeck_conversations as conversation
      on conversation.id = membership.conversation_id
    where membership.user_id = p_user_id
      and conversation.last_message_id > membership.cleared_message_id
    order by conversation.last_message_at desc, conversation.id desc
    limit least(greatest(coalesce(p_limit, 30), 1), 500)
  ) as entry
  inner join private.bluedeck_messages as last_message
    on last_message.id = entry.last_message_id;
$function$;
create or replace function public.bluedeck_open_conversation(p_user_id uuid, p_kind text, p_subject_id text, p_member_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  person record;
  found_id uuid;
  state text;
begin
  -- Nobody is written to out of the blue.
  if p_kind is null
    or p_kind not in ('invitation', 'captain', 'crew_member')
  then
    raise exception using
      errcode = '22023',
      message = 'A conversation cannot start here.';
  end if;

  select behind.*
  into person
  from private.bluedeck_person_behind(
    p_user_id, p_kind, p_subject_id
  ) as behind;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if person.person_id = p_user_id then
    return jsonb_build_object('ok', false, 'reason', 'yourself');
  end if;

  perform private.bluedeck_lock_two_people(p_user_id, person.person_id);
  select membership.conversation_id
  into found_id
  from private.bluedeck_conversation_members as membership
  where membership.user_id = p_user_id
    and membership.other_user_id = person.person_id;
  if not found then
    state := private.bluedeck_conversation_state(p_user_id, person.person_id);
    if state <> 'open' then
      return jsonb_build_object('ok', false, 'reason', state);
    end if;
    if (
      select count(*)
      from private.bluedeck_conversations as conversation
      where conversation.started_by = p_user_id
        and conversation.created_at > statement_timestamp() - interval '1 day'
    ) >= 50 then
      return jsonb_build_object('ok', false, 'reason', 'too_many');
    end if;

    insert into private.bluedeck_conversations as conversation (started_by)
    values (p_user_id)
    returning conversation.id into found_id;
    insert into private.bluedeck_conversation_members (
      conversation_id, user_id, other_user_id
    )
    values
      (found_id, p_user_id, person.person_id),
      (found_id, person.person_id, p_user_id);
  end if;

  insert into private.bluedeck_conversation_openings as opening (
    conversation_id, user_id, yacht_id, after_message_id
  )
  select
    conversation.id,
    p_user_id,
    person.yacht_id,
    coalesce(conversation.last_message_id, 0)
  from private.bluedeck_conversations as conversation
  where conversation.id = found_id
  on conflict (conversation_id, user_id) do update
    set yacht_id = excluded.yacht_id,
        after_message_id = excluded.after_message_id,
        opened_at = excluded.opened_at;
  return jsonb_build_object('ok', true, 'conversationId', found_id);
end;
$function$;
create or replace function public.bluedeck_read_conversation(p_user_id uuid, p_conversation_id uuid, p_before_id bigint default null, p_limit integer default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  page_size integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  entry record;
  messages jsonb;
  has_more boolean;
begin
  select
    case
      when opening.user_id is null then conversation.yacht_id
      else opening.yacht_id
    end as yacht_id,
    membership.other_user_id,
    membership.cleared_message_id
  into entry
  from private.bluedeck_conversation_members as membership
  inner join private.bluedeck_conversations as conversation
    on conversation.id = membership.conversation_id
  left join private.bluedeck_current_opening(p_user_id, p_conversation_id)
    as opening
    on opening.conversation_id = membership.conversation_id
  where membership.conversation_id = p_conversation_id
    and membership.user_id = p_user_id;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', page.id,
          'mine', page.sender_user_id = p_user_id,
          'text', page.body,
          'at', page.created_at,
          -- By this the sender's device knows that the message arrived.
          'key', case
            when page.sender_user_id = p_user_id then page.message_key
          end
        )
        order by page.id
      ) filter (where page.place <= page_size),
      '[]'::jsonb
    ),
    count(*) > page_size
  into messages, has_more
  from (
    select
      message.id,
      message.sender_user_id,
      message.message_key,
      message.body,
      message.created_at,
      row_number() over (order by message.id desc) as place
    from private.bluedeck_messages as message
    where message.conversation_id = p_conversation_id
      and message.id > entry.cleared_message_id
      and (p_before_id is null or message.id < p_before_id)
    order by message.id desc
    limit page_size + 1
  ) as page;

  return jsonb_build_object(
    'ok', true,
    'name', private.bluedeck_person_name(entry.other_user_id),
    'about', private.bluedeck_conversation_occasion(
      p_user_id, entry.yacht_id
    ),
    'state', private.bluedeck_conversation_state(
      p_user_id, entry.other_user_id
    ),
    'blockId', (
      select block.id
      from private.bluedeck_member_blocks as block
      where block.blocker_user_id = p_user_id
        and block.blocked_user_id = entry.other_user_id
    ),
    'messages', messages,
    'more', has_more
  );
end;
$function$;
create or replace function public.bluedeck_send_message(p_user_id uuid, p_conversation_id uuid, p_body text, p_key uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  message_text text := btrim(
    regexp_replace(coalesce(p_body, ''), E'\r\n?', E'\n', 'g'), E' \n\t'
  );
  other_person uuid;
  about_yacht_id uuid;
  opened record;
  state text;
  sent record;
begin
  if p_key is null or char_length(message_text) not between 1 and 2000 then
    raise exception using
      errcode = '22023',
      message = 'A message has between 1 and 2000 characters.';
  end if;

  select membership.other_user_id
  into other_person
  from private.bluedeck_conversation_members as membership
  where membership.conversation_id = p_conversation_id
    and membership.user_id = p_user_id;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  perform private.bluedeck_lock_two_people(p_user_id, other_person);
  -- The two people first and then the conversation, as when an account is
  -- deleted: otherwise the one could wait for the other for ever.
  perform 1
  from auth.users as account
  where account.id in (p_user_id, other_person)
  order by account.id
  for key share;
  select conversation.yacht_id
  into about_yacht_id
  from private.bluedeck_conversations as conversation
  where conversation.id = p_conversation_id
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select message.id, message.body, message.created_at
  into sent
  from private.bluedeck_messages as message
  where message.conversation_id = p_conversation_id
    and message.sender_user_id = p_user_id
    and message.message_key = p_key;
  if not found then
    state := private.bluedeck_conversation_state(p_user_id, other_person);
    if state <> 'open' then
      return jsonb_build_object('ok', false, 'reason', state);
    end if;
    if (
      select count(*)
      from private.bluedeck_messages as message
      where message.sender_user_id = p_user_id
        and message.created_at > statement_timestamp() - interval '1 minute'
    ) >= 20
    or (
      select count(*)
      from private.bluedeck_messages as message
      where message.sender_user_id = p_user_id
        and message.created_at > statement_timestamp() - interval '1 day'
    ) >= 500
    then
      return jsonb_build_object('ok', false, 'reason', 'too_many');
    end if;

    insert into private.bluedeck_messages as message (
      conversation_id, sender_user_id, message_key, body
    )
    values (p_conversation_id, p_user_id, p_key, message_text)
    returning message.id, message.body, message.created_at into sent;

    -- The heading for both is what the sender opened the conversation from.
    select opening.yacht_id
    into opened
    from private.bluedeck_current_opening(p_user_id, p_conversation_id)
      as opening;
    if found then
      about_yacht_id := opened.yacht_id;
    end if;
    delete from private.bluedeck_conversation_openings as opening
    where opening.conversation_id = p_conversation_id
      and opening.user_id = p_user_id;
    update private.bluedeck_conversations as conversation
    set last_message_id = sent.id,
        last_message_at = sent.created_at,
        yacht_id = about_yacht_id
    where conversation.id = p_conversation_id;
  end if;

  return jsonb_build_object('ok', true, 'message', jsonb_build_object(
    'id', sent.id, 'mine', true, 'text', sent.body, 'at', sent.created_at
  ));
end;
$function$;
create or replace function public.bluedeck_decide_report(p_admin_user_id uuid, p_report_id uuid, p_decision text, p_note text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  target private.bluedeck_reports%rowtype;
  note_text text := left(btrim(coalesce(p_note, '')), 500);
  place record;
begin
  perform private.bluedeck_require_administrator(p_admin_user_id);
  if p_decision is null or p_decision not in (
    'no_problem', 'account_suspended', 'lift'
  ) then
    raise exception using
      errcode = '22023',
      message = 'This is not a decision about a report.';
  end if;

  -- The person first and then the reports, as when an account is deleted.
  perform 1
  from auth.users as account
  where account.id = (
    select report.reported_user_id
    from private.bluedeck_reports as report
    where report.id = p_report_id
  )
  for no key update;
  select report.*
  into target
  from private.bluedeck_reports as report
  where report.id = p_report_id
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if p_decision = 'lift' then
    if target.outcome is distinct from 'account_suspended'
      or target.lifted_at is not null
    then
      return jsonb_build_object('ok', false, 'reason', 'not_possible');
    end if;
    update auth.users as account
    set banned_until = null
    where account.id = target.reported_user_id;
    -- The suspension took this person off the yachts, so that ends as well.
    for place in
      select membership.id, membership.start_date
      from private.membership_authority_quarantine as note
      inner join public.yacht_crew_memberships as membership
        on membership.id = note.membership_id
      inner join public.crew_profiles as profile
        on profile.id = membership.crew_profile_id
      where profile.user_id = target.reported_user_id
        and membership.status = 'inactive'
        and note.reason = 'active_membership_account_disabled'
        and note.quarantined_at >= (
          select min(report.decided_at)
          from private.bluedeck_reports as report
          where report.reported_user_id = target.reported_user_id
            and report.outcome = 'account_suspended'
            and report.lifted_at is null
        )
      order by membership.id
      for update of membership
    loop
      update public.yacht_crew_memberships as membership
      set status = 'active'
      where membership.id = place.id;
      -- Coming on board sets the day; here it is the same stay as before.
      update public.yacht_crew_memberships as membership
      set start_date = place.start_date
      where membership.id = place.id;
      delete from private.membership_authority_quarantine as note
      where note.membership_id = place.id;
    end loop;
    update private.bluedeck_reports as report
    set lifted_at = statement_timestamp()
    where report.reported_user_id = target.reported_user_id
      and report.outcome = 'account_suspended'
      and report.lifted_at is null;
    return jsonb_build_object('ok', true);
  end if;

  if target.status <> 'open' then
    return jsonb_build_object('ok', false, 'reason', 'already_decided');
  end if;

  if p_decision = 'account_suspended' then
    if exists (
      select 1
      from auth.users as account
      where account.id = target.reported_user_id
        and account.raw_app_meta_data -> 'bluedeck_admin' = 'true'::jsonb
    ) then
      return jsonb_build_object('ok', false, 'reason', 'administrator');
    end if;
    -- A note about an earlier time would hide the one about this suspension.
    delete from private.membership_authority_quarantine as note
    using public.yacht_crew_memberships as membership,
      public.crew_profiles as profile
    where membership.id = note.membership_id
      and membership.status = 'active'
      and profile.id = membership.crew_profile_id
      and profile.user_id = target.reported_user_id;
    -- The sign-in service cannot read "for ever"; a hundred years will do.
    update auth.users as account
    set banned_until = statement_timestamp() + interval '100 years'
    where account.id = target.reported_user_id;
    delete from auth.sessions as account_session
    where account_session.user_id = target.reported_user_id;
  end if;

  -- A suspension answers everybody who reported this person.
  update private.bluedeck_reports as report
  set status = 'closed',
      outcome = p_decision,
      decided_by = p_admin_user_id,
      decided_at = statement_timestamp(),
      decision_note = note_text
  where report.status = 'open'
    and (
      report.id = target.id
      or (
        p_decision = 'account_suspended'
        and report.reported_user_id = target.reported_user_id
      )
    );
  return jsonb_build_object('ok', true);
end;
$function$;
create or replace function public.bluedeck_list_reports_for_admin(p_admin_user_id uuid, p_status text, p_limit integer)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  found_reports jsonb;
begin
  perform private.bluedeck_require_administrator(p_admin_user_id);

  -- What waits longest comes first; of the closed ones the latest.
  select coalesce(
    jsonb_agg(entry.report order by entry.place), '[]'::jsonb
  )
  into found_reports
  from (
    select
      row_number() over (
        order by
          case when report.status = 'open' then report.created_at end,
          report.decided_at desc,
          report.id
      ) as place,
      jsonb_build_object(
        'id', report.id,
        'kind', report.kind,
        'subjectId', report.subject_id,
        'reason', report.reason,
        'note', report.note,
        'content', report.content,
        'createdAt', report.created_at,
        'status', report.status,
        'outcome', report.outcome,
        'decidedAt', report.decided_at,
        'decisionNote', report.decision_note,
        'liftedAt', report.lifted_at,
        'reporter', case when report.reporter_user_id is not null then
          private.bluedeck_person_name(report.reporter_user_id)
        end,
        'person', jsonb_build_object(
          'name', private.bluedeck_person_name(account.id),
          'email', account.email,
          'role', profile.role,
          'administrator', coalesce(
            account.raw_app_meta_data -> 'bluedeck_admin' = 'true'::jsonb,
            false
          ),
          'suspended', coalesce(
            account.banned_until > statement_timestamp(), false
          ),
          'reports', (
            select count(*)
            from private.bluedeck_reports as other
            where other.reported_user_id = account.id
          )
        )
      ) as report
    from private.bluedeck_reports as report
    inner join auth.users as account on account.id = report.reported_user_id
    left join public.profiles as profile on profile.id = account.id
    where report.status = p_status
    order by place
    limit least(greatest(coalesce(p_limit, 100), 1), 200)
  ) as entry;
  return found_reports;
end;
$function$;
-- Notifications

drop function private.bluedeck_notify(
  uuid, text, text, text, jsonb, uuid, uuid, uuid
);

create function private.bluedeck_notify(p_user_id uuid, p_kind text, p_subject text, p_link text, p_facts jsonb, p_about_user_id uuid default null, p_yacht_id uuid default null)
returns void
language plpgsql
security definer
set search_path to ''
set lock_timeout to '300ms'
as $function$
declare
  entry_id bigint;
begin
  if p_user_id is null or p_user_id is not distinct from p_about_user_id then
    return;
  end if;
  -- An account that is being deleted at this very moment is not waited for:
  -- its end may in turn wait for what this action holds.
  if (
    select count(*)
    from (
      select account.id
      from auth.users as account
      where account.id in (p_user_id, p_about_user_id)
      for key share skip locked
    ) as present
  ) < num_nonnulls(p_user_id, p_about_user_id) then
    return;
  end if;
  delete from private.bluedeck_notifications as entry
  where entry.user_id = p_user_id
    and entry.kind = p_kind
    and entry.subject = p_subject;
  insert into private.bluedeck_notifications as entry (
    user_id, kind, subject, about_user_id, yacht_id, facts, link
  )
  values (
    p_user_id, p_kind, p_subject, p_about_user_id, p_yacht_id,
    (
      -- A name or a title somebody made endlessly long fits on no phone.
      select coalesce(jsonb_object_agg(
        fact.key,
        case jsonb_typeof(fact.value)
          when 'string' then to_jsonb(left(fact.value #>> '{}', 160))
          else fact.value
        end
      ), '{}')
      from jsonb_each(p_facts) as fact
      where fact.value <> 'null'
    ),
    p_link
  )
  returning entry.id into entry_id;

  perform private.bluedeck_send_out(
    p_user_id,
    private.bluedeck_notification_topic(p_kind),
    entry_id,
    null,
    -- The daily work on board is worth a line on the phone, not an e-mail.
    case when p_kind not in (
      'crew_left', 'checklist_assigned', 'checklist_returned',
      'checklist_done', 'checklists_due'
    ) then interval '10 minutes' end
  );
exception
  when others then
    raise warning 'A notification (%) was not made: % %',
      p_kind, sqlstate, sqlerrm;
end;
$function$;
create or replace function private.bluedeck_notification_topic(p_kind text)
returns text
language sql
immutable
set search_path to ''
as $function$
  select case
    when p_kind in ('report_received', 'support_message') then 'always'
    when p_kind = 'document_expiring' then 'documents'
    else 'yacht'
  end;
$function$;
create or replace function private.bluedeck_purge_notifications()
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  purged integer;
begin
  delete from private.bluedeck_notifications as entry
  where entry.created_at < statement_timestamp() - interval '90 days';
  get diagnostics purged = row_count;
  delete from private.bluedeck_deliveries as delivery
  where delivery.created_at < statement_timestamp() - interval '3 days';
  delete from private.bluedeck_push_devices as device
  where device.last_seen_at < statement_timestamp() - interval '180 days';
  -- The rounds of delivery leave a line every minute.
  delete from cron.job_run_details as run
  where coalesce(run.end_time, run.start_time)
    < statement_timestamp() - interval '7 days';
  return purged;
end;
$function$;
create or replace function private.bluedeck_purge_conversations_and_reports()
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  purged_conversations integer;
begin
  -- Two years after the last message, and at once what nobody wrote in.
  delete from private.bluedeck_conversations as conversation
  where conversation.last_message_at < statement_timestamp() - interval '2 years'
    or (
      conversation.last_message_id is null
      and conversation.created_at < statement_timestamp() - interval '2 days'
    )
    or not exists (
      select 1
      from private.bluedeck_conversation_members as membership
      where membership.conversation_id = conversation.id
    );
  get diagnostics purged_conversations = row_count;
  delete from private.bluedeck_conversation_openings as opening
  where opening.opened_at < statement_timestamp() - interval '2 days';

  -- A report stays as long as its measure is in force.
  delete from private.bluedeck_reports as report
  where report.status = 'closed'
    and coalesce(report.lifted_at, report.decided_at) <
      statement_timestamp() - interval '1 year'
    and (report.outcome = 'no_problem' or report.lifted_at is not null);
  return purged_conversations;
end;
$function$;
create or replace function private.bluedeck_wake_deliveries()
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  keys record;
begin
  if to_regnamespace('net') is null
    or not exists (
      select 1
      from private.bluedeck_deliveries as delivery
      where delivery.due_at <= statement_timestamp()
    )
  then
    return;
  end if;
  select delivery_keys.wake_address, delivery_keys.wake_key
  into keys
  from private.bluedeck_delivery_keys as delivery_keys;
  perform net.http_post(
    url := keys.wake_address,
    body := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || keys.wake_key
    ),
    timeout_milliseconds := 30000
  );
end;
$function$;
create or replace function private.bluedeck_note_what_is_due(p_today date default current_date)
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  item record;
  noted integer := 0;
begin
  -- Certificates and yacht documents: a month before, a week before, and on
  -- the day itself. A day on which this did not run is made up for.
  for item in
    with papers as (
      select
        document.id,
        profile.user_id,
        null::uuid as yacht_id,
        null::text as yacht_name,
        document.document_type as name,
        document.expiry_date,
        '/profile'::text as link
      from public.crew_documents as document
      inner join public.crew_profiles as profile
        on profile.id = document.crew_profile_id
      where document.no_expiry is not true
        and document.expiry_date between p_today - 2 and p_today + 30
      union all
      select
        document.id,
        yacht.owner_id,
        yacht.id,
        yacht.name,
        document.title,
        document.expiry_date,
        format('/yachts/%s/documents', yacht.id)
      from public.yacht_documents as document
      inner join public.yachts as yacht on yacht.id = document.yacht_id
      where document.expiry_date between p_today - 2 and p_today + 30
    ),
    staged as (
      select
        papers.*,
        case
          when papers.expiry_date <= p_today then 'day'
          when papers.expiry_date <= p_today + 7 then 'week'
          else 'month'
        end as stage
      from papers
      where papers.user_id is not null
    )
    select staged.*
    from staged
    where not exists (
      select 1
      from private.bluedeck_notifications as entry
      where entry.user_id = staged.user_id
        and entry.kind = 'document_expiring'
        and entry.subject = staged.id::text
        and entry.facts ->> 'stage' = staged.stage
    )
  loop
    perform private.bluedeck_notify(
      item.user_id,
      'document_expiring',
      item.id::text,
      item.link,
      jsonb_build_object(
        'document', item.name,
        'yacht', item.yacht_name,
        'day', item.expiry_date,
        'stage', item.stage
      ),
      null,
      item.yacht_id
    );
    noted := noted + 1;
  end loop;

  return noted;
end;
$function$;
create or replace function public.bluedeck_read_notification_settings(p_user_id uuid, p_session_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object(
    'topicsOff', coalesce(to_jsonb(settings.topics_off), '[]'::jsonb),
    'byEmail', coalesce(settings.by_email, true),
    -- Without a mail service there is nothing to switch on or off.
    'sendsEmail', keys.mail_key is not null,
    'onThisDevice', exists (
      select 1
      from private.bluedeck_push_devices as device
      where device.user_id = p_user_id
        and device.session_id = p_session_id
    )
  )
  from private.bluedeck_delivery_keys as keys
  left join private.bluedeck_notification_settings as settings
    on settings.user_id = p_user_id;
$function$;
-- The copy of the own data, and the end of an account

-- What the archive holds about somebody, in words that need no other page.
create function job_archive.records_of(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'title', record.title,
        'description', nullif(record.description, ''),
        'at', record.at
      )
      order by record.at desc nulls last
    ),
    '[]'::jsonb
  )
  from (
    select
      concat('Application: ', post.title, ' #', post.listing_number) as title,
      concat_ws(
        E'\n', application.status, post.location,
        nullif(application.cover_note, '')
      ) as description,
      application.submitted_at as at
    from job_archive.job_applications as application
    inner join job_archive.job_posts as post
      on post.id = application.job_post_id
    where application.applicant_user_id = p_user_id
      or exists (
        select 1
        from job_archive.job_application_team_members as partner
        where partner.application_id = application.id
          and partner.member_user_id = p_user_id
      )
    union all
    select
      concat('Job post: ', post.title, ' #', post.listing_number),
      concat_ws(E'\n', post.status, post.location, post.description),
      post.created_at
    from job_archive.job_posts as post
    where post.created_by = p_user_id
    union all
    select
      concat('Saved job post: ', post.title, ' #', post.listing_number),
      null,
      saved.created_at
    from job_archive.saved_job_posts as saved
    inner join job_archive.job_posts as post on post.id = saved.job_post_id
    where saved.user_id = p_user_id
    union all
    select
      concat('Saved crew member: Crew ID ', profile.public_crew_id),
      null,
      saved.created_at
    from job_archive.saved_crew_profiles as saved
    inner join public.crew_profiles as profile
      on profile.id = saved.crew_profile_id
    where saved.user_id = p_user_id
    union all
    select
      concat('Couple or team: Crew ID ', partner.public_crew_id),
      link.status,
      link.created_at
    from job_archive.crew_team_relationships as link
    left join public.crew_profiles as partner
      on partner.user_id = case
        when link.requester_user_id = p_user_id then link.recipient_user_id
        else link.requester_user_id
      end
    where p_user_id in (link.requester_user_id, link.recipient_user_id)
    union all
    select 'Search for new job posts', alert.search, alert.created_at
    from job_archive.job_alerts as alert
    where alert.user_id = p_user_id
    union all
    select
      'What you were looking for',
      concat_ws(
        E'\n',
        nullif(array_to_string(wish.seeking_positions, ', '), ''),
        nullif(array_to_string(wish.work_preferences, ', '), ''),
        nullif(replace(wish.notes, '__BLUDECK_FIND_CREW__', ''), '')
      ),
      wish.archived_at
    from job_archive.wishes as wish
    where wish.user_id = p_user_id
  ) as record;
$function$;

create or replace function public.bluedeck_export_account(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select private.bluedeck_export_account_records(p_user_id)
    || jsonb_build_object(
      'conversations', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'with', private.bluedeck_person_name(membership.other_user_id),
          'about', private.bluedeck_conversation_occasion(
            p_user_id, conversation.yacht_id
          ),
          'messages', (
            select jsonb_agg(jsonb_build_object(
              'mine', message.sender_user_id = p_user_id,
              'text', message.body,
              'at', message.created_at
            ) order by message.id)
            from private.bluedeck_messages as message
            where message.conversation_id = conversation.id
              and message.id > membership.cleared_message_id
          )
        ) order by conversation.last_message_at desc), '[]'::jsonb)
        from private.bluedeck_conversation_members as membership
        inner join private.bluedeck_conversations as conversation
          on conversation.id = membership.conversation_id
        where membership.user_id = p_user_id
          and conversation.last_message_id > membership.cleared_message_id
      ),
      'blockedPeople', public.bluedeck_list_blocks(p_user_id),
      'reports', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'reported', report.kind,
          'reason', report.reason,
          'notes', report.note,
          'status', report.status,
          'sentAt', report.created_at
        ) order by report.created_at), '[]'::jsonb)
        from private.bluedeck_reports as report
        where report.reporter_user_id = p_user_id
      ),
      'notifications', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'kind', entry.kind,
          'facts', entry.facts,
          'at', entry.created_at,
          'readAt', entry.read_at
        ) order by entry.id desc), '[]'::jsonb)
        from private.bluedeck_notifications as entry
        where entry.user_id = p_user_id
      ),
      'notificationSettings', (
        select jsonb_build_object(
          'language', settings.language,
          'topicsOff', settings.topics_off,
          'byEmail', settings.by_email
        )
        from private.bluedeck_notification_settings as settings
        where settings.user_id = p_user_id
      ),
      'devices', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'language', device.language,
          'since', device.created_at,
          'lastSeenAt', device.last_seen_at
        ) order by device.created_at), '[]'::jsonb)
        from private.bluedeck_push_devices as device
        where device.user_id = p_user_id
      ),
      'olderRecords', job_archive.records_of(p_user_id)
    );
$function$;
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
      'type', contact.role,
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
      'languages', mine.languages,
      'skills', mine.personal_skills,
      'characteristics', mine.personal_characteristics,
      'summary', mine.bio,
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
        'shownOnCv', entry.show_on_profile,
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
  left join public.profiles as contact on contact.id = account.id;
$function$;
create or replace function public.bluedeck_delete_account(p_user_id uuid)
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
  -- Tables of the first version of the site, for as long as they are kept.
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

  -- Profile, CV, places on yachts, sessions, permissions and what the archive
  -- of the former job board holds follow the account.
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
-- Somebody with a repeating checklist could not delete the account: the list
-- refused to be without a person.

create or replace function private.bluedeck_guard_checklist_recurrence()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  internal_actor boolean;
  manager_actor boolean;
  next_template jsonb;
begin
  new.recurrence_enabled := coalesce(new.recurrence_enabled, false);
  internal_actor := coalesce(
      auth.jwt() ->> 'role',
      nullif(current_setting('request.jwt.claim.role', true), ''),
      ''
    ) = 'service_role'
    or (
      auth.uid() is null
      and coalesce(
        auth.jwt() ->> 'role',
        nullif(current_setting('request.jwt.claim.role', true), ''),
        ''
      ) not in ('anon', 'authenticated')
      and session_user in ('postgres', 'supabase_admin')
    );

  if tg_op = 'INSERT' then
    manager_actor := internal_actor
      or private.bluedeck_is_yacht_manager(new.yacht_id);

    if not internal_actor and (
      new.recurrence_key is not null
      or new.recurrence_period is not null
      or new.recurring_from is not null
      or new.recurrence_template is not null
    ) then
      raise exception using
        errcode = '42501',
        message = 'Recurring checklist lineage metadata is maintained by BlueDeck.';
    end if;

    if new.recurrence_enabled and not manager_actor then
      raise exception using
        errcode = '42501',
        message = 'Only a yacht manager may enable recurring checklists.';
    end if;

    if new.recurrence_enabled then
      if private.bluedeck_recurring_parent(new.recurring_from, new.items)
        is not null
      then
        raise exception using
          errcode = '23514',
          message = 'Only a canonical checklist root may recur.';
      end if;

      if private.bluedeck_recurring_frequency(new.items) is null
        or not private.bluedeck_lock_active_checklist_assignee(
          new.yacht_id,
          new.assigned_to
        )
      then
        raise exception using
          errcode = '23514',
          message = 'A recurring checklist requires a supported frequency and an active same-yacht assignee.';
      end if;

      next_template := private.bluedeck_template_from_items_metadata(new.items);
      if not private.bluedeck_valid_recurrence_template_for_yacht(
        next_template,
        new.yacht_id
      ) then
        raise exception using
          errcode = '23514',
          message = 'Add at least one non-empty task before enabling recurrence.';
      end if;

      new.recurrence_template := next_template;
      new.recurrence_key := private.bluedeck_recurring_key(new.id);
      new.recurrence_period := null;
      new.recurring_from := null;
    elsif new.recurrence_template is not null
      and not private.bluedeck_valid_recurrence_template_for_yacht(
        new.recurrence_template,
        new.yacht_id
      )
    then
      raise exception using
        errcode = '23514',
        message = 'Recurring checklist template metadata is invalid.';
    end if;

    return new;
  end if;

  -- Whoever leaves BlueDeck leaves the lists behind without a name, and what
  -- was repeated for this person stops.
  if new.assigned_to is null
    and old.assigned_to is not null
    and not exists (
      select 1
      from public.crew_profiles as profile
      where profile.id = old.assigned_to
    )
  then
    new.recurrence_enabled := false;
    return new;
  end if;

  if pg_trigger_depth() > 1
    and (to_jsonb(new) - 'recurrence_template')
      is not distinct from (to_jsonb(old) - 'recurrence_template')
    and new.recurrence_template is distinct from old.recurrence_template
  then
    if new.recurrence_enabled
      and not private.bluedeck_valid_recurrence_template_for_yacht(
        new.recurrence_template,
        new.yacht_id
      )
    then
      raise exception using
        errcode = '23514',
        message = 'A recurring checklist must retain at least one non-empty task.';
    end if;
    return new;
  end if;

  if (
      old.recurrence_enabled is true
      or old.recurrence_template is not null
      or old.recurrence_period is not null
      or private.bluedeck_recurring_parent(
        old.recurring_from,
        old.items
      ) is not null
    )
    and (
      new.yacht_id is distinct from old.yacht_id
      or new.assigned_to is distinct from old.assigned_to
    )
  then
    raise exception using
      errcode = '23514',
      message = 'Recurring checklist yacht and assignee identity is immutable; create a new root instead.';
  end if;

  manager_actor := internal_actor
    or (
      private.bluedeck_is_yacht_manager(old.yacht_id)
      and private.bluedeck_is_yacht_manager(new.yacht_id)
    );

  if new.recurrence_enabled is distinct from old.recurrence_enabled
    and not manager_actor
  then
    raise exception using
      errcode = '42501',
      message = 'Only a yacht manager may change checklist recurrence.';
  end if;

  if new.recurrence_template is distinct from old.recurrence_template
    and not internal_actor
  then
    raise exception using
      errcode = '42501',
      message = 'Recurring checklist templates are refreshed from manager-authored tasks.';
  end if;

  if not internal_actor and (
    new.recurrence_key is distinct from old.recurrence_key
    or new.recurrence_period is distinct from old.recurrence_period
    or new.recurring_from is distinct from old.recurring_from
  ) then
    raise exception using
      errcode = '42501',
      message = 'Recurring checklist lineage metadata is maintained by BlueDeck.';
  end if;

  if new.recurrence_enabled then
    if private.bluedeck_recurring_parent(new.recurring_from, new.items)
      is not null
    then
      raise exception using
        errcode = '23514',
        message = 'Only a canonical checklist root may recur.';
    end if;

    if private.bluedeck_recurring_frequency(new.items) is null
      or not private.bluedeck_lock_active_checklist_assignee(
        new.yacht_id,
        new.assigned_to
      )
    then
      raise exception using
        errcode = '23514',
        message = 'A recurring checklist requires a supported frequency and an active same-yacht assignee.';
    end if;

    if old.recurrence_enabled is distinct from true then
      new.recurrence_template := private.bluedeck_build_recurrence_template(
        old.id
      );
    end if;

    if not private.bluedeck_valid_recurrence_template_for_yacht(
      new.recurrence_template,
      new.yacht_id
    ) then
      raise exception using
        errcode = '23514',
        message = 'Add at least one non-empty task before enabling recurrence.';
    end if;

    new.recurrence_key := private.bluedeck_recurring_key(new.id);
    new.recurrence_period := null;
    new.recurring_from := null;
  elsif new.recurrence_template is not null
    and not private.bluedeck_valid_recurrence_template_for_yacht(
      new.recurrence_template,
      new.yacht_id
    )
  then
    raise exception using
      errcode = '23514',
      message = 'Recurring checklist template metadata is invalid.';
  end if;

  return new;
end;
$function$;
-- 6. What only the job board used ---------------------------------------------

do $$
declare
  former text;
begin
  foreach former in array array[
    'bluedeck-expire-job-posts',
    'bluedeck-purge-job-application-snapshots',
    'bluedeck-purge-job-application-team-members'
  ] loop
    perform cron.unschedule(job.jobid)
    from cron.job as job
    where job.jobname = former;
  end loop;
end;
$$;

drop function private.bluedeck_assert_team_application_member_quotas(uuid[]);
drop function private.bluedeck_capture_job_application_snapshot();
drop function private.bluedeck_crew_availability_status(text);
drop function private.bluedeck_enforce_job_post_yacht_details();
drop function private.bluedeck_expire_due_job_posts();
drop function private.bluedeck_finalize_job_application_media_snapshot(jsonb);
drop function private.bluedeck_guard_application_blocks();
drop function private.bluedeck_guard_expired_application_reopen();
drop function private.bluedeck_guard_job_application_deadline();
drop function private.bluedeck_guard_job_application_mode();
drop function private.bluedeck_guard_job_application_resource_quota();
drop function private.bluedeck_guard_job_application_team_member_identity();
drop function private.bluedeck_guard_job_post_resource_quota();
drop function private.bluedeck_guard_saved_list_size();
drop function private.bluedeck_guard_team_blocks();
drop function private.bluedeck_has_crew_career_access();
drop function private.bluedeck_has_job_publisher_authority(uuid);
drop function private.bluedeck_has_yacht_publisher_authority(uuid, uuid);
drop function private.bluedeck_is_behind_block(uuid, uuid, uuid);
drop function private.bluedeck_is_out_of_reach(uuid, uuid);
drop function private.bluedeck_job_application_candidate_snapshot(job_archive.job_applications);
drop function private.bluedeck_job_application_media_snapshot(job_archive.job_applications);
drop function private.bluedeck_lock_job_application_media_path(text);
drop function private.bluedeck_lock_job_application_media_snapshot(jsonb);
drop function private.bluedeck_lock_own_job_post(uuid, uuid, integer);
drop function private.bluedeck_lock_team_couple_pair(uuid, uuid);
drop function private.bluedeck_mark_removed_job_post();
drop function private.bluedeck_note_application();
drop function private.bluedeck_note_application_partner();
drop function private.bluedeck_note_closed_job_post();
drop function private.bluedeck_note_extended_job_post();
drop function private.bluedeck_note_hidden_profile();
drop function private.bluedeck_note_published_job_post();
drop function private.bluedeck_note_team();
drop function private.bluedeck_open_yacht_invitations(uuid);
drop function private.bluedeck_prepare_job_post_selection_fields();
drop function private.bluedeck_purge_expired_job_application_snapshots();
drop function private.bluedeck_purge_expired_job_application_team_members();
drop function private.bluedeck_purge_expired_job_applications();
drop function private.bluedeck_release_withdrawn_application_members();
drop function private.bluedeck_reserve_job_application_member();
drop function private.bluedeck_revoke_invitations_on_entitlement_loss();
drop function private.bluedeck_team_couple_account_ready(uuid);
drop function private.bluedeck_team_couple_person_payload(uuid, uuid, integer, timestamp with time zone);
drop function private.bluedeck_team_member_candidate_snapshot(uuid, uuid, text, text);
drop function private.bluedeck_team_member_media_snapshot(uuid, uuid);
drop function private.bluedeck_update_job_application_snapshot_retention();
drop function private.bluedeck_update_team_member_snapshot_retention();
drop function public.bluedeck_can_apply_to_job(uuid, uuid);
drop function public.bluedeck_can_manage_job(uuid, uuid);
drop function public.bluedeck_can_publish_jobs(uuid);
drop function public.bluedeck_close_job_post(uuid, uuid, integer, text);
drop function public.bluedeck_current_job_application_membership(uuid, uuid);
drop function public.bluedeck_current_public_job_post_ids(uuid[]);
drop function public.bluedeck_delete_job_alert(uuid, uuid);
drop function public.bluedeck_delete_job_post(uuid, uuid, integer);
drop function public.bluedeck_ensure_marketplace_entitlement(uuid, text, text);
drop function public.bluedeck_extend_job_post(uuid, uuid, integer);
drop function public.bluedeck_invite_team_couple(uuid, text);
drop function public.bluedeck_job_application_counts(uuid);
drop function public.bluedeck_job_applications_page(uuid, uuid, timestamp with time zone, uuid, integer, text);
drop function public.bluedeck_member_is_out_of_reach(uuid, uuid);
drop function public.bluedeck_note_job_matches(uuid, uuid[]);
drop function public.bluedeck_people_to_hide(uuid);
drop function public.bluedeck_profile_is_hidden(uuid);
drop function public.bluedeck_public_crew_media_manifest(uuid[], boolean);
drop function public.bluedeck_public_crew_page(timestamp with time zone, uuid, integer);
drop function public.bluedeck_remove_team_couple(uuid, uuid, text, integer);
drop function public.bluedeck_resolve_account_role(uuid);
drop function public.bluedeck_respond_team_couple(uuid, uuid, integer);
drop function public.bluedeck_save_job_alert(uuid, text);
drop function public.bluedeck_submit_job_application_v2(uuid, uuid, text, boolean);
drop function public.bluedeck_team_couple_dashboard(uuid);
drop function public.bluedeck_unmatched_job_posts();
drop function public.bluedeck_update_job_application_status(uuid, uuid, text, integer);
drop function public.bluedeck_withdraw_job_application(uuid, uuid, integer);
drop function public.close_job_posts_on_marketplace_entitlement_loss();
drop function public.log_employer_access_event();
drop function public.log_job_application_event();
drop function public.log_job_post_event();
drop function public.prepare_employer_access_write();
drop function public.prepare_job_application_write();
drop function public.prepare_job_post_listing_number();
drop function public.prepare_job_post_write();
drop function public.prepare_marketplace_entitlement_write();
drop function public.revoke_employer_crew_invitations();

-- 7. How long the archive is kept, and who may see it ------------------------

create function job_archive.purge()
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  longest timestamptz := statement_timestamp() - interval '2 years';
begin
  -- The copy of a profile goes when it was promised to go.
  delete from job_archive.job_application_snapshots as snapshot
  where snapshot.expires_at <= statement_timestamp();
  delete from job_archive.job_application_team_members as partner
  where partner.expires_at <= statement_timestamp();
  delete from job_archive.notifications as entry
  where entry.created_at < statement_timestamp() - interval '90 days';

  delete from job_archive.job_applications as application
  where application.submitted_at < longest;
  delete from job_archive.job_posts as post
  where post.created_at < longest;
  delete from job_archive.saved_job_posts as saved
  where saved.created_at < longest;
  delete from job_archive.saved_crew_profiles as saved
  where saved.created_at < longest;
  delete from job_archive.crew_team_relationships as link
  where link.created_at < longest;
  delete from job_archive.job_alerts as alert
  where alert.created_at < longest;
  delete from job_archive.employer_access as access
  where access.created_at < longest;
  delete from job_archive.marketplace_entitlements as entitlement
  where entitlement.created_at < longest;
  delete from job_archive.reports as report
  where report.created_at < longest;
  delete from job_archive.wishes as wish
  where wish.archived_at < longest;
end;
$function$;

select cron.schedule(
  'bluedeck-purge-job-archive', '17 3 * * *', 'select job_archive.purge();'
);

revoke all on all tables in schema job_archive
from public, anon, authenticated, service_role;
revoke all on all functions in schema job_archive
from public, anon, authenticated, service_role;
do $$
declare
  place record;
begin
  for place in
    select tablename as name from pg_tables where schemaname = 'job_archive'
  loop
    execute format(
      'alter table job_archive.%I enable row level security', place.name
    );
  end loop;
end;
$$;

revoke all on function private.bluedeck_lock_two_people(uuid, uuid)
from public;
revoke all on function private.bluedeck_conversation_occasion(uuid, uuid)
from public;
revoke all on function private.bluedeck_person_behind(uuid, text, text)
from public;
revoke all on function private.bluedeck_notify(
  uuid, text, text, text, jsonb, uuid, uuid
) from public;

commit;
