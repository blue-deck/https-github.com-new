-- One answer about the own account, one photo, and what goes wrong on the site.
--
-- 1. The name and the photo come with what the account may do, so every page
--    needs a single question.
-- 2. A member has one photo. Until now the dashboard had one of its own.
-- 3. Faults of the site are counted. Nothing in them says who met them.

begin;

-- Rather fail and try again than make members wait behind this migration.
set local lock_timeout = '5s';

insert into private.bluedeck_legal_versions (version, accepts_signups)
values ('2027-01-02', true);

-- 1. The own account --------------------------------------------------------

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
    -- Whoever only ever had a photo on the dashboard still sees it, and nobody
    -- else does. The next photo takes its place (see below).
    'photo', coalesce(
      nullif(btrim(crew.profile_photo_url), ''),
      nullif(btrim(account.raw_user_meta_data ->> 'avatar_url'), ''),
      ''
    ),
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

-- 2. The own photo ----------------------------------------------------------

-- An empty path takes the photo away. A file that nothing shows any more is
-- removed by the nightly job; a sent application keeps the one it came with.
create function public.bluedeck_change_own_photo(p_user_id uuid, p_path text)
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
  if not found then
    return false;
  end if;

  update auth.users
  set raw_user_meta_data = raw_user_meta_data
        - array['avatar_url', 'avatar_path', 'avatar_cleanup_paths'],
      updated_at = statement_timestamp()
  where id = p_user_id
    and raw_user_meta_data
      ?| array['avatar_url', 'avatar_path', 'avatar_cleanup_paths'];
  return true;
end;
$function$;

-- 3. Faults of the site -----------------------------------------------------

-- The same fault is one row with a count. The site takes out addresses, names
-- and numbers before it reports one.
create table private.bluedeck_site_errors (
  id uuid primary key default gen_random_uuid(),
  fingerprint text not null unique,
  side text not null check (side in ('browser', 'server')),
  -- The kind of page or address, without what stands in it.
  place text not null check (char_length(place) between 1 and 200),
  message text not null check (char_length(message) between 1 and 500),
  detail text not null default '' check (char_length(detail) <= 4000),
  build text not null default '' check (char_length(build) <= 100),
  times integer not null default 1,
  first_at timestamptz not null default statement_timestamp(),
  last_at timestamptz not null default statement_timestamp()
);
create index bluedeck_site_errors_last_idx
  on private.bluedeck_site_errors (last_at desc);

alter table private.bluedeck_site_errors enable row level security;
revoke all on table private.bluedeck_site_errors
  from public, anon, authenticated, service_role;

create function public.bluedeck_note_site_error(
  p_side text,
  p_place text,
  p_message text,
  p_detail text,
  p_build text
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  error_place text := coalesce(nullif(left(btrim(p_place), 200), ''), '/');
  error_message text :=
    coalesce(nullif(left(btrim(p_message), 500), ''), 'Unknown');
  error_mark text := encode(
    sha256(
      convert_to(
        concat_ws(chr(10), p_side, error_place, error_message), 'UTF8'
      )
    ),
    'hex'
  );
begin
  update private.bluedeck_site_errors as known
  set times = least(known.times, 1000000) + 1,
      detail = left(coalesce(p_detail, ''), 4000),
      build = left(coalesce(p_build, ''), 100),
      last_at = statement_timestamp()
  where known.fingerprint = error_mark;
  if found then
    return;
  end if;

  -- Somebody could make up new ones without end. The oldest make room, but
  -- what a browser tells never takes the place of what the server knows.
  delete from private.bluedeck_site_errors as known
  where known.id in (
    select older.id
    from private.bluedeck_site_errors as older
    where older.side = p_side
    order by older.last_at desc, older.id
    offset 249
  );
  insert into private.bluedeck_site_errors (
    fingerprint, side, place, message, detail, build
  )
  values (
    error_mark,
    p_side,
    error_place,
    error_message,
    left(coalesce(p_detail, ''), 4000),
    left(coalesce(p_build, ''), 100)
  )
  on conflict (fingerprint) do nothing;
end;
$function$;

create function public.bluedeck_list_site_errors(p_admin_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
begin
  perform private.bluedeck_require_administrator(p_admin_user_id);
  return coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'id', listed.id,
          'side', listed.side,
          'place', listed.place,
          'message', listed.message,
          'detail', listed.detail,
          'build', listed.build,
          'times', listed.times,
          'firstAt', listed.first_at,
          'lastAt', listed.last_at
        )
        order by listed.last_at desc, listed.id
      )
      from (
        select
          known.*,
          row_number() over (
            partition by known.side order by known.last_at desc, known.id
          ) as place_in_line
        from private.bluedeck_site_errors as known
      ) as listed
      where listed.place_in_line <= 100
    ),
    '[]'::jsonb
  );
end;
$function$;

create function public.bluedeck_count_site_errors()
returns integer
language sql
stable
security definer
set search_path to ''
as $function$
  select count(*)::integer from private.bluedeck_site_errors;
$function$;

-- Somebody has looked after it. If it happens again it comes back.
create function public.bluedeck_forget_site_error(
  p_admin_user_id uuid,
  p_error_id uuid
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
begin
  perform private.bluedeck_require_administrator(p_admin_user_id);
  delete from private.bluedeck_site_errors as known
  where known.id = p_error_id;
  return found;
end;
$function$;

create function private.bluedeck_purge_site_errors()
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  purged integer;
begin
  delete from private.bluedeck_site_errors as known
  where known.last_at < statement_timestamp() - interval '30 days';
  get diagnostics purged = row_count;
  return purged;
end;
$function$;

do $schedule$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    return;
  end if;
  perform cron.unschedule(planned.jobid)
  from cron.job as planned
  where planned.jobname = 'bluedeck-purge-site-errors';
  perform cron.schedule(
    'bluedeck-purge-site-errors',
    '11 3 * * *',
    'select private.bluedeck_purge_site_errors();'
  );
end;
$schedule$;

-- Rights: every answer goes through the server ------------------------------

revoke all on function
  private.bluedeck_account_overview(uuid),
  private.bluedeck_purge_site_errors()
  from public, anon, authenticated, service_role;

revoke all on function
  public.bluedeck_change_own_photo(uuid, text),
  public.bluedeck_note_site_error(text, text, text, text, text),
  public.bluedeck_list_site_errors(uuid),
  public.bluedeck_count_site_errors(),
  public.bluedeck_forget_site_error(uuid, uuid)
  from public, anon, authenticated;
grant execute on function
  public.bluedeck_change_own_photo(uuid, text),
  public.bluedeck_note_site_error(text, text, text, text, text),
  public.bluedeck_list_site_errors(uuid),
  public.bluedeck_count_site_errors(),
  public.bluedeck_forget_site_error(uuid, uuid)
  to service_role;

commit;
