-- Job posts and applications: what an employer and an applicant were missing.
--
-- 1. A published job post can stay online for another month, can be closed
--    because the role is filled, and a draft (or a closed post nobody applied
--    to) can be deleted.
-- 2. "Hired" is no longer a dead end: an employer who pressed the wrong button
--    can move the application again. An applicant can also withdraw an
--    application that was turned down, which ends the employer's access to the
--    CV.
-- 3. Members keep a list of saved job posts, employers a list of saved crew.
-- 4. The employer sees how many applications are new, and the list of a job
--    post can be read per status.

begin;

-- Rather fail and try again than make members wait behind this migration.
set local lock_timeout = '5s';

-- 1. Job posts --------------------------------------------------------------

alter table public.job_posts
  add column extended_at timestamptz;

comment on column public.job_posts.extended_at is
  'When the publisher last kept the post online for another month.';

alter table public.job_posts
  drop constraint job_posts_closing_window_check,
  drop constraint job_posts_closure_reason_check;

alter table public.job_posts
  add constraint job_posts_closing_window_check check (
    (
      published_at is null
      and extended_at is null
      and closes_at is null
    )
    or (
      published_at is not null
      and closes_at is not null
      and closes_at > published_at
      and (extended_at is null or extended_at >= published_at)
      and closes_at = (
        (
          coalesce(extended_at, published_at) at time zone 'UTC'
          + interval '1 month'
        ) at time zone 'UTC'
      )
    )
  ),
  add constraint job_posts_closure_reason_check check (
    (
      status = 'closed'
      and closure_reason in ('expired', 'cancelled', 'filled')
    )
    or (status <> 'closed' and closure_reason is null)
  );

create or replace function public.prepare_job_post_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
 SET "TimeZone" TO 'UTC'
AS $function$
declare
  actor_id uuid;
  authority_revocation_close boolean := false;
  automatic_expiry_close boolean := false;
  extension_requested boolean := false;
  write_time timestamptz := statement_timestamp();
begin
  new.title := btrim(coalesce(new.title, ''));
  new.position := btrim(coalesce(new.position, ''));
  new.department := btrim(coalesce(new.department, ''));
  new.employment_type := lower(btrim(coalesce(new.employment_type, '')));
  new.location := btrim(coalesce(new.location, ''));
  new.summary := btrim(coalesce(new.summary, ''));
  new.description := btrim(coalesce(new.description, ''));
  new.responsibilities := coalesce(new.responsibilities, array[]::text[]);
  new.requirements := coalesce(new.requirements, array[]::text[]);
  new.benefits := coalesce(new.benefits, array[]::text[]);
  new.salary_currency := upper(btrim(coalesce(new.salary_currency, 'EUR')));
  new.salary_period := lower(btrim(coalesce(new.salary_period, 'month')));
  new.salary_visible := new.salary_min is not null or new.salary_max is not null;
  -- These legacy columns are intentionally inert. A future recruitment/yacht
  -- association must be introduced explicitly instead of reviving this link.
  new.yacht_id := null;
  new.show_yacht_name := false;

  if tg_op = 'INSERT' then
    if new.created_by is null or new.updated_by is distinct from new.created_by then
      raise exception using
        errcode = '23514',
        message = 'A job post requires one authenticated creator.';
    end if;
    actor_id := new.created_by;
  else
    if new.id is distinct from old.id
      or new.created_by is distinct from old.created_by
      or new.created_at is distinct from old.created_at
    then
      raise exception using
        errcode = '22023',
        message = 'Job post identity fields cannot be changed.';
    end if;
    if new.updated_by is null or new.updated_by is distinct from old.created_by then
      raise exception using
        errcode = '42501',
        message = 'Only the account that created this job post may update it.';
    end if;
    actor_id := new.updated_by;

    automatic_expiry_close := (
      coalesce(current_setting('bluedeck.job_post_expiry_run', true), '') = 'on'
      and old.status = 'published'
      and new.status = 'closed'
      and old.closes_at is not null
      and old.closes_at <= write_time
    );

    if old.status = 'closed' then
      raise exception using
        errcode = '23514',
        message = 'Closed job posts are immutable.';
    end if;

    if old.status = 'published'
      and old.closes_at is not null
      and old.closes_at <= write_time
      and new.status is not distinct from old.status
    then
      raise exception using
        errcode = '23514',
        message = 'Expired job posts cannot be edited.';
    end if;
  end if;

  if not private.bluedeck_has_job_publisher_authority(actor_id) then
    authority_revocation_close := (
      tg_op = 'UPDATE'
      and old.status in ('draft', 'published')
      and new.status = 'closed'
      and new.updated_by = old.created_by
      and new.title is not distinct from old.title
      and new.position is not distinct from old.position
      and new.department is not distinct from old.department
      and new.employment_type is not distinct from old.employment_type
      and new.candidate_type is not distinct from old.candidate_type
      and new.smoker_policy is not distinct from old.smoker_policy
      and new.visible_tattoo_policy is not distinct from old.visible_tattoo_policy
      and new.required_languages is not distinct from old.required_languages
      and new.required_skills is not distinct from old.required_skills
      and new.required_characteristics is not distinct from old.required_characteristics
      and new.required_certificates is not distinct from old.required_certificates
      and new.required_visas is not distinct from old.required_visas
      and new.yacht_brand is not distinct from old.yacht_brand
      and new.yacht_flag_country_code is not distinct from old.yacht_flag_country_code
      and new.yacht_build_year is not distinct from old.yacht_build_year
      and new.yacht_type is not distinct from old.yacht_type
      and new.yacht_program is not distinct from old.yacht_program
      and new.yacht_length is not distinct from old.yacht_length
      and new.yacht_length_unit is not distinct from old.yacht_length_unit
      and new.crew_member_count is not distinct from old.crew_member_count
      and new.minimum_yacht_experience is not distinct from old.minimum_yacht_experience
      and new.location is not distinct from old.location
      and new.start_date is not distinct from old.start_date
      and new.summary is not distinct from old.summary
      and new.description is not distinct from old.description
      and new.responsibilities is not distinct from old.responsibilities
      and new.requirements is not distinct from old.requirements
      and new.benefits is not distinct from old.benefits
      and new.salary_visible is not distinct from old.salary_visible
      and new.salary_min is not distinct from old.salary_min
      and new.salary_max is not distinct from old.salary_max
      and new.salary_currency is not distinct from old.salary_currency
      and new.salary_period is not distinct from old.salary_period
      and new.closes_at is not distinct from old.closes_at
      and new.closure_reason is not distinct from old.closure_reason
    );

    if not authority_revocation_close then
      raise exception using
        errcode = '42501',
        message = 'Current account-level job publishing authority is required.';
    end if;
  end if;

  if tg_op = 'UPDATE'
    and new.status is distinct from old.status
    and not (
      (old.status = 'draft' and new.status in ('published', 'closed'))
      or (old.status = 'published' and new.status = 'closed')
    )
  then
    raise exception using
      errcode = '23514',
      message = format('Job post cannot move from %s to %s.', old.status, new.status);
  end if;

  if new.status = 'published'
    and (
      char_length(new.title) < 3
      or char_length(new.position) < 1
      or char_length(new.location) < 2
      or new.start_date is null
      or new.yacht_type is null
      or new.yacht_length is null
      or new.yacht_length_unit is null
      or not new.salary_visible
      or greatest(coalesce(new.salary_min, 0), coalesce(new.salary_max, 0)) <= 0
      or char_length(new.description) < 60
    )
  then
    raise exception using
      errcode = '23514',
      message = 'Published job posts require position, employment type, location, start date, salary, yacht type, yacht length and description.';
  end if;

  if tg_op = 'INSERT' then
    new.created_at := write_time;
    new.updated_at := write_time;
    new.version := 1;

    if new.status = 'published' then
      new.published_at := write_time;
      new.published_by := actor_id;
      new.extended_at := null;
      new.closes_at := (
        (write_time at time zone 'UTC' + interval '1 month') at time zone 'UTC'
      );
      new.closed_at := null;
      new.closed_by := null;
      new.closure_reason := null;
    elsif new.status = 'draft' then
      new.extended_at := null;
      new.published_at := null;
      new.published_by := null;
      new.closes_at := null;
      new.closed_at := null;
      new.closed_by := null;
      new.closure_reason := null;
    else
      raise exception using
        errcode = '23514',
        message = 'New job posts must start as draft or published.';
    end if;

    return new;
  end if;

  new.created_at := old.created_at;
  new.updated_at := write_time;
  new.version := old.version + 1;

  if new.status is not distinct from old.status then
    -- Only public.bluedeck_extend_job_post asks for one more month.
    extension_requested := (
      old.status = 'published'
      and coalesce(current_setting('bluedeck.job_post_extension', true), '')
        = old.id::text
    );
    new.published_at := old.published_at;
    new.published_by := old.published_by;
    new.extended_at := case
      when extension_requested then write_time else old.extended_at
    end;
    new.closes_at := case
      when extension_requested then
        ((write_time at time zone 'UTC' + interval '1 month') at time zone 'UTC')
      else old.closes_at
    end;
    new.closed_at := old.closed_at;
    new.closed_by := old.closed_by;
    new.closure_reason := old.closure_reason;
  elsif new.status = 'published' then
    new.extended_at := null;
    new.published_at := write_time;
    new.published_by := actor_id;
    new.closes_at := (
      (write_time at time zone 'UTC' + interval '1 month') at time zone 'UTC'
    );
    new.closed_at := null;
    new.closed_by := null;
    new.closure_reason := null;
  elsif new.status = 'closed' then
    new.extended_at := old.extended_at;
    new.published_at := old.published_at;
    new.published_by := old.published_by;
    new.closes_at := old.closes_at;
    new.closed_at := write_time;
    new.closed_by := actor_id;
    new.closure_reason := case
      when automatic_expiry_close then 'expired'
      when old.status = 'published' and new.closure_reason = 'filled'
        then 'filled'
      else 'cancelled'
    end;
  end if;

  return new;
end;
$function$;

-- The post of the caller, locked, in the version the caller has on screen.
create function private.bluedeck_lock_own_job_post(
  p_actor_user_id uuid,
  p_job_post_id uuid,
  p_expected_version integer
)
 returns public.job_posts
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  target public.job_posts%rowtype;
begin
  if not public.bluedeck_can_manage_job(p_actor_user_id, p_job_post_id) then
    raise exception using
      errcode = '42501',
      message = 'Only the account that created this job post may manage it.';
  end if;

  select post.*
  into target
  from public.job_posts as post
  where post.id = p_job_post_id
    and post.created_by = p_actor_user_id
  for update;

  if not found then
    raise exception using
      errcode = '42501',
      message = 'Only the account that created this job post may manage it.';
  end if;
  if target.version is distinct from p_expected_version then
    raise exception using
      errcode = '40001',
      message = 'Job post version conflict.';
  end if;
  return target;
end;
$function$;

create function public.bluedeck_extend_job_post(
  p_actor_user_id uuid,
  p_job_post_id uuid,
  p_expected_version integer
)
 returns setof public.job_posts
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  target public.job_posts%rowtype;
begin
  target := private.bluedeck_lock_own_job_post(
    p_actor_user_id, p_job_post_id, p_expected_version
  );

  if target.status <> 'published'
    or target.closes_at <= statement_timestamp()
  then
    raise exception using
      errcode = '23514',
      message = 'Only a published job post can stay online longer.';
  end if;

  perform set_config('bluedeck.job_post_extension', target.id::text, true);
  return query
  update public.job_posts as post
  set updated_by = p_actor_user_id
  where post.id = target.id
  returning post.*;
  perform set_config('bluedeck.job_post_extension', '', true);
end;
$function$;

create function public.bluedeck_close_job_post(
  p_actor_user_id uuid,
  p_job_post_id uuid,
  p_expected_version integer,
  p_reason text
)
 returns setof public.job_posts
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  target public.job_posts%rowtype;
begin
  if p_reason is null or p_reason not in ('filled', 'cancelled') then
    raise exception using
      errcode = '22023',
      message = 'A job post is closed as filled or cancelled.';
  end if;

  target := private.bluedeck_lock_own_job_post(
    p_actor_user_id, p_job_post_id, p_expected_version
  );

  if target.status <> 'published' then
    raise exception using
      errcode = '23514',
      message = 'Only a published job post can be closed.';
  end if;

  return query
  update public.job_posts as post
  set status = 'closed',
      closure_reason = p_reason,
      updated_by = p_actor_user_id
  where post.id = target.id
  returning post.*;
end;
$function$;

create function public.bluedeck_delete_job_post(
  p_actor_user_id uuid,
  p_job_post_id uuid,
  p_expected_version integer
)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  target public.job_posts%rowtype;
begin
  target := private.bluedeck_lock_own_job_post(
    p_actor_user_id, p_job_post_id, p_expected_version
  );

  if target.status = 'published'
    or exists (
      select 1
      from public.job_applications as application
      where application.job_post_id = target.id
    )
  then
    raise exception using
      errcode = '23514',
      message = 'A published job post, or one with applications, cannot be deleted.';
  end if;

  delete from public.job_post_events as event
  where event.job_post_id = target.id;
  delete from public.job_posts as post
  where post.id = target.id;
  return true;
end;
$function$;

-- 2. Applications -----------------------------------------------------------

create or replace function public.prepare_job_application_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  write_time timestamptz := statement_timestamp();
  account_email text;
  account_name text;
  resolved_role text;
  resolved_crew_profile_id uuid;
  resolved_position text;
  current_job public.job_posts%rowtype;
  actor_is_applicant boolean;
  actor_is_publisher boolean;
begin
  if tg_op = 'INSERT' then
    if new.applicant_user_id is null
      or new.updated_by is distinct from new.applicant_user_id
    then
      raise exception using
        errcode = '23514',
        message = 'A job application requires one authenticated applicant.';
    end if;

    select post.*
    into current_job
    from public.job_posts as post
    where post.id = new.job_post_id
    for share;

    if current_job.id is null
      or current_job.status <> 'published'
      or current_job.closes_at is null
      or current_job.closes_at <= write_time
      or not private.bluedeck_has_job_publisher_authority(current_job.created_by)
    then
      raise exception using
        errcode = '42501',
        message = 'This job is not currently accepting applications.';
    end if;

    if current_job.created_by = new.applicant_user_id then
      raise exception using
        errcode = '42501',
        message = 'A publisher cannot apply to their own job post.';
    end if;

    select
      lower(btrim(account.email)),
      coalesce(
        nullif(btrim(profile.full_name), ''),
        nullif(btrim(crew_profile.full_name), ''),
        nullif(btrim(account.raw_user_meta_data ->> 'full_name'), ''),
        split_part(lower(btrim(account.email)), '@', 1)
      ),
      entitlement.account_role,
      crew_profile.id,
      coalesce(
        nullif(btrim(crew_profile.current_position), ''),
        nullif(btrim(crew_profile.position), ''),
        nullif(btrim(account.raw_user_meta_data ->> 'position'), ''),
        ''
      )
    into
      account_email,
      account_name,
      resolved_role,
      resolved_crew_profile_id,
      resolved_position
    from auth.users as account
    inner join public.marketplace_entitlements as entitlement
      on entitlement.user_id = account.id
    left join public.profiles as profile
      on profile.id = account.id
    left join lateral (
      select candidate.*
      from public.crew_profiles as candidate
      where candidate.user_id = account.id
      order by candidate.created_at, candidate.id
      limit 1
    ) as crew_profile on true
    where account.id = new.applicant_user_id
      and account.email_confirmed_at is not null
      and account.deleted_at is null;

    if account_email is null or resolved_role not in ('crew', 'captain') then
      raise exception using
        errcode = '42501',
        message = 'Only confirmed crew and captain accounts may apply.';
    end if;

    new.crew_profile_id := resolved_crew_profile_id;
    new.applicant_role := resolved_role;
    new.applicant_name_snapshot := left(account_name, 120);
    new.applicant_email_snapshot := left(account_email, 320);
    new.applicant_position_snapshot := left(resolved_position, 120);
    new.cover_note := btrim(coalesce(new.cover_note, ''));
    new.status := 'submitted';
    new.submitted_at := write_time;
    new.status_changed_at := write_time;
    new.withdrawn_at := null;
    new.created_at := write_time;
    new.updated_at := write_time;
    new.updated_by := new.applicant_user_id;
    new.version := 1;
    return new;
  end if;

  if new.id is distinct from old.id
    or new.job_post_id is distinct from old.job_post_id
    or new.applicant_user_id is distinct from old.applicant_user_id
    or new.crew_profile_id is distinct from old.crew_profile_id
    or new.applicant_role is distinct from old.applicant_role
    or new.applicant_name_snapshot is distinct from old.applicant_name_snapshot
    or new.applicant_email_snapshot is distinct from old.applicant_email_snapshot
    or new.applicant_position_snapshot is distinct from old.applicant_position_snapshot
    or new.cover_note is distinct from old.cover_note
    or new.submitted_at is distinct from old.submitted_at
    or new.created_at is distinct from old.created_at
  then
    raise exception using
      errcode = '22023',
      message = 'Submitted application identity and snapshot fields are immutable.';
  end if;

  if new.updated_by is null then
    raise exception using
      errcode = '23502',
      message = 'An application update requires an authenticated actor.';
  end if;

  if new.status is not distinct from old.status then
    raise exception using
      errcode = '22023',
      message = 'An application update requires a new lifecycle status.';
  end if;

  if old.status = 'withdrawn' then
    raise exception using
      errcode = '23514',
      message = format('Application status %s is terminal.', old.status);
  end if;

  actor_is_applicant := new.updated_by = old.applicant_user_id;
  actor_is_publisher := public.bluedeck_can_manage_job(
    new.updated_by,
    old.job_post_id
  );

  if new.status = 'withdrawn' then
    if not actor_is_applicant
      or old.status not in (
        'submitted', 'reviewing', 'shortlisted', 'rejected'
      )
    then
      raise exception using
        errcode = '42501',
        message = 'Only the applicant may withdraw an active application.';
    end if;
  elsif new.status in ('reviewing', 'shortlisted', 'rejected', 'hired') then
    if not actor_is_publisher then
      raise exception using
        errcode = '42501',
        message = 'Current job publisher authority is required.';
    end if;
  else
    raise exception using
      errcode = '23514',
      message = format('Application cannot move from %s to %s.', old.status, new.status);
  end if;

  new.created_at := old.created_at;
  new.submitted_at := old.submitted_at;
  new.status_changed_at := write_time;
  new.withdrawn_at := case when new.status = 'withdrawn' then write_time else null end;
  new.updated_at := write_time;
  new.version := old.version + 1;
  return new;
end;
$function$;

create or replace function private.bluedeck_guard_expired_application_reopen()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  if old.status = 'rejected'
    and new.status in ('reviewing', 'shortlisted', 'hired')
    and not exists (
      select 1
      from public.job_application_snapshots as snapshot
      where snapshot.application_id = old.id
        and snapshot.purged_at is null
        and snapshot.expires_at > statement_timestamp()
    )
  then
    raise exception using
      errcode = '23514',
      message = 'An expired rejected application cannot be reopened.';
  end if;
  return new;
end;
$function$;

create or replace function private.bluedeck_update_job_application_snapshot_retention()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  if new.status in ('withdrawn', 'rejected')
    and new.status is distinct from old.status
  then
    update public.job_application_snapshots as snapshot
    set expires_at = least(
      snapshot.expires_at,
      new.status_changed_at + interval '30 days'
    )
    where snapshot.application_id = new.id
      and snapshot.purged_at is null;
  elsif old.status = 'rejected'
    and new.status in ('reviewing', 'shortlisted', 'hired')
  then
    -- Reopening is allowed by the application state machine. Restore a useful
    -- review window without ever retaining the original snapshot for longer
    -- than one year from submission.
    update public.job_application_snapshots as snapshot
    set expires_at = greatest(
      snapshot.expires_at,
      least(
        snapshot.captured_at + interval '1 year',
        new.status_changed_at + interval '180 days'
      )
    )
    where snapshot.application_id = new.id
      and snapshot.purged_at is null;
  end if;
  return new;
end;
$function$;

create or replace function private.bluedeck_update_team_member_snapshot_retention()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.status in ('withdrawn', 'rejected')
    and new.status is distinct from old.status
  then
    update public.job_application_team_members as member
    set expires_at = least(
      member.expires_at,
      new.status_changed_at + interval '30 days'
    )
    where member.application_id = new.id
      and member.purged_at is null;
  elsif old.status = 'rejected'
    and new.status in ('reviewing', 'shortlisted', 'hired')
  then
    update public.job_application_team_members as member
    set expires_at = greatest(
      member.expires_at,
      least(
        member.captured_at + interval '1 year',
        new.status_changed_at + interval '180 days'
      )
    )
    where member.application_id = new.id
      and member.purged_at is null;
  end if;
  return new;
end;
$function$;

-- 3. Saved lists ------------------------------------------------------------

create table public.saved_job_posts (
  user_id uuid not null references auth.users (id) on delete cascade,
  job_post_id uuid not null references public.job_posts (id) on delete cascade,
  created_at timestamptz not null default statement_timestamp(),
  primary key (user_id, job_post_id)
);
create index saved_job_posts_job_post_id_idx
  on public.saved_job_posts (job_post_id);

create table public.saved_crew_profiles (
  user_id uuid not null references auth.users (id) on delete cascade,
  crew_profile_id uuid not null
    references public.crew_profiles (id) on delete cascade,
  created_at timestamptz not null default statement_timestamp(),
  primary key (user_id, crew_profile_id)
);
create index saved_crew_profiles_crew_profile_id_idx
  on public.saved_crew_profiles (crew_profile_id);

comment on table public.saved_job_posts is
  'Job posts a member keeps for later. Only the server reads and writes it.';
comment on table public.saved_crew_profiles is
  'Crew an employer keeps for later. Only the server reads and writes it.';

alter table public.saved_job_posts enable row level security;
alter table public.saved_crew_profiles enable row level security;
revoke all on table public.saved_job_posts, public.saved_crew_profiles
  from public, anon, authenticated, service_role;
grant select, insert, delete
  on table public.saved_job_posts, public.saved_crew_profiles
  to service_role;

create function private.bluedeck_guard_saved_list_size()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  maximum_rows constant integer := 200;
  current_rows bigint;
begin
  perform private.bluedeck_lock_resource_quota(
    'saved-list:' || tg_table_name, new.user_id::text
  );
  execute format(
    'select count(*) from public.%I where user_id = $1', tg_table_name
  )
  into current_rows
  using new.user_id;

  if current_rows >= maximum_rows then
    raise exception using
      errcode = '54000',
      message = 'A saved list can hold at most 200 entries.';
  end if;
  return new;
end;
$function$;

create trigger saved_job_posts_size
before insert on public.saved_job_posts
for each row execute function private.bluedeck_guard_saved_list_size();
create trigger saved_crew_profiles_size
before insert on public.saved_crew_profiles
for each row execute function private.bluedeck_guard_saved_list_size();

-- 4. How many applications are new --------------------------------------------

drop function public.bluedeck_job_application_counts(uuid);

create function public.bluedeck_job_application_counts(p_actor_user_id uuid)
 returns table (
   job_post_id uuid,
   application_count bigint,
   new_application_count bigint
 )
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select
    post.id,
    pg_catalog.count(application.id),
    pg_catalog.count(application.id)
      filter (where application.status = 'submitted')
  from public.job_posts as post
  left join public.job_applications as application
    on application.job_post_id = post.id
   and application.status <> 'withdrawn'
  where post.created_by = p_actor_user_id
    and public.bluedeck_can_manage_job(p_actor_user_id, post.id)
  group by post.id
  order by post.updated_at desc, post.id
  limit 250;
$function$;

-- The list of one job post: per status, and with the numbers for every status.
drop function public.bluedeck_job_applications_page(
  uuid, uuid, timestamptz, uuid, integer
);

create function public.bluedeck_job_applications_page(
  p_actor_user_id uuid,
  p_job_post_id uuid,
  p_before_submitted_at timestamptz default null,
  p_before_id uuid default null,
  p_limit integer default 50,
  p_status text default null
)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
declare
  safe_limit integer := least(greatest(coalesce(p_limit, 50), 1), 50);
  status_counts jsonb;
  total_count bigint;
  page_rows jsonb;
  page_has_more boolean;
begin
  if (p_before_submitted_at is null) <> (p_before_id is null) then
    raise exception using
      errcode = '22023',
      message = 'A complete application cursor is required.';
  end if;
  if p_status is not null
    and p_status not in (
      'submitted', 'reviewing', 'shortlisted', 'rejected', 'hired'
    )
  then
    raise exception using
      errcode = '22023',
      message = 'Unknown application status.';
  end if;

  if not public.bluedeck_can_manage_job(p_actor_user_id, p_job_post_id) then
    raise exception using
      errcode = '42501',
      message = 'Current publisher authority is required.';
  end if;

  select
    coalesce(
      pg_catalog.jsonb_object_agg(counted.status, counted.amount),
      '{}'::jsonb
    ),
    coalesce(pg_catalog.sum(counted.amount), 0)::bigint
  into status_counts, total_count
  from (
    select application.status, pg_catalog.count(*) as amount
    from public.job_applications as application
    where application.job_post_id = p_job_post_id
      and application.status <> 'withdrawn'
    group by application.status
  ) as counted;

  select
    coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.to_jsonb(candidate) - 'page_number'
        order by candidate.submitted_at desc, candidate.id desc
      ) filter (where candidate.page_number <= safe_limit),
      '[]'::jsonb
    ),
    pg_catalog.count(*) > safe_limit
  into page_rows, page_has_more
  from (
    select
      application.*,
      pg_catalog.row_number() over (
        order by application.submitted_at desc, application.id desc
      ) as page_number
    from public.job_applications as application
    where application.job_post_id = p_job_post_id
      and application.status <> 'withdrawn'
      and (p_status is null or application.status = p_status)
      and (
        p_before_submitted_at is null
        or (application.submitted_at, application.id)
          < (p_before_submitted_at, p_before_id)
      )
    order by application.submitted_at desc, application.id desc
    limit safe_limit + 1
  ) as candidate;

  return pg_catalog.jsonb_build_object(
    'total', total_count,
    'counts', status_counts,
    'rows', page_rows,
    'has_more', page_has_more
  );
end;
$function$;

-- Who may call what ----------------------------------------------------------

revoke all on function
  private.bluedeck_lock_own_job_post(uuid, uuid, integer),
  private.bluedeck_guard_saved_list_size()
  from public, anon, authenticated, service_role;

revoke all on function
  public.bluedeck_extend_job_post(uuid, uuid, integer),
  public.bluedeck_close_job_post(uuid, uuid, integer, text),
  public.bluedeck_delete_job_post(uuid, uuid, integer),
  public.bluedeck_job_application_counts(uuid),
  public.bluedeck_job_applications_page(
    uuid, uuid, timestamptz, uuid, integer, text
  )
  from public, anon, authenticated;
grant execute on function
  public.bluedeck_extend_job_post(uuid, uuid, integer),
  public.bluedeck_close_job_post(uuid, uuid, integer, text),
  public.bluedeck_delete_job_post(uuid, uuid, integer),
  public.bluedeck_job_application_counts(uuid),
  public.bluedeck_job_applications_page(
    uuid, uuid, timestamptz, uuid, integer, text
  )
  to service_role;

commit;
