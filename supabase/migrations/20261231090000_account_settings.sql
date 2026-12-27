-- Account settings: what a member could not change about their own account.
--
-- 1. Changing the sign-in address reaches every place that shows it, and two
--    profiles may give the same contact address.
-- 2. Name and account type are changed in one step, so the profile, the
--    publishing rights and the sign-in data can never disagree.
-- 3. A crew member picks the four photos on the public profile and their
--    order. Until now they were picked by chance.
-- 4. Photos are stored by their place in the private file storage only. Ten
--    of eleven still had a full web address, which left them out of the copy
--    an employer receives with an application.
-- 5. An invitation stays with the person it reached when that person changes
--    the e-mail address before answering.

begin;

-- Rather fail and try again than make members wait behind this migration.
set local lock_timeout = '5s';

-- 1. The sign-in address ----------------------------------------------------

create function private.bluedeck_follow_login_email()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  previous_email text := lower(btrim(coalesce(old.email, '')));
  next_email text := lower(btrim(coalesce(new.email, '')));
begin
  if next_email = '' or next_email = previous_email then
    return new;
  end if;

  update public.profiles
  set email = next_email
  where id = new.id;

  -- The contact address of a profile follows only while it is the same one:
  -- a member may show another address on the CV.
  update public.crew_profiles
  set email = next_email
  where user_id = new.id
    and lower(btrim(coalesce(email, ''))) = previous_email;

  return new;
end;
$function$;

revoke all on function private.bluedeck_follow_login_email()
  from public, anon, authenticated, service_role;

create trigger auth_users_follow_login_email
after update of email on auth.users
for each row
when (old.email is distinct from new.email)
execute function private.bluedeck_follow_login_email();

-- With this rule, somebody who typed another person's address into their own
-- profile kept that person from opening an account.
alter table public.crew_profiles
  drop constraint if exists crew_profiles_email_unique;
drop index if exists public.crew_profiles_email_unique;

-- 2. Name and account type --------------------------------------------------

create function private.bluedeck_account_overview(p_user_id uuid)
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
    'canPublishJobs', private.bluedeck_has_job_publisher_authority(account.id),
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

revoke all on function private.bluedeck_account_overview(uuid)
  from public, anon, authenticated;

-- What an account is and may do, in one question. Accounts from before the
-- present sign-up receive the records they are missing on their first visit.
create function public.bluedeck_open_account(p_user_id uuid)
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
    perform public.bluedeck_ensure_marketplace_entitlement(p_user_id);

    insert into public.profiles (id, email, full_name, role)
    select
      account.id,
      lower(btrim(account.email)),
      nullif(left(btrim(account.raw_user_meta_data ->> 'full_name'), 120), ''),
      entitlement.account_role
    from auth.users as account
    inner join public.marketplace_entitlements as entitlement
      on entitlement.user_id = account.id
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

revoke all on function public.bluedeck_open_account(uuid)
  from public, anon, authenticated;
grant execute on function public.bluedeck_open_account(uuid)
  to service_role;

-- What has to be finished before an account can become another type.
create function private.bluedeck_account_ties(p_user_id uuid)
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
    'openJobPosts', (
      select count(*)
      from public.job_posts as post
      where post.created_by = p_user_id
        and post.status in ('draft', 'published')
    ),
    'yachtsOnBoard', (
      select count(*)
      from public.yacht_crew_memberships as membership
      inner join public.crew_profiles as profile
        on profile.id = membership.crew_profile_id
      where profile.user_id = p_user_id
        and lower(btrim(membership.status)) = 'active'
    ),
    'openApplications', (
      select count(*)
      from public.job_applications as application
      where application.applicant_user_id = p_user_id
        and application.status in ('submitted', 'reviewing', 'shortlisted')
    ),
    'teamLinks', (
      select count(*)
      from public.crew_team_relationships as relationship
      where relationship.status = 'accepted'
        and p_user_id in (
          relationship.requester_user_id,
          relationship.recipient_user_id
        )
    )
  );
$function$;

revoke all on function private.bluedeck_account_ties(uuid)
  from public, anon, authenticated;

create function public.bluedeck_account_settings(p_user_id uuid)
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
    'role', entitlement.account_role,
    'position', coalesce(
      nullif(btrim(crew.current_position), ''),
      nullif(btrim(crew.current_positions[1]), ''),
      ''
    ),
    'ties', private.bluedeck_account_ties(account.id)
  )
  from auth.users as account
  inner join public.marketplace_entitlements as entitlement
    on entitlement.user_id = account.id
  left join public.profiles as base
    on base.id = account.id
  left join public.crew_profiles as crew
    on crew.user_id = account.id
  where account.id = p_user_id
    and account.deleted_at is null;
$function$;

revoke all on function public.bluedeck_account_settings(uuid)
  from public, anon, authenticated;
grant execute on function public.bluedeck_account_settings(uuid)
  to service_role;

create function public.bluedeck_change_account_name(
  p_user_id uuid,
  p_full_name text
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  next_name text := btrim(coalesce(p_full_name, ''));
begin
  if char_length(next_name) not between 2 and 120 then
    return false;
  end if;

  update auth.users
  set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb)
        || jsonb_build_object('full_name', next_name),
      updated_at = statement_timestamp()
  where id = p_user_id
    and deleted_at is null;
  if not found then
    return false;
  end if;

  update public.profiles
  set full_name = next_name
  where id = p_user_id;

  update public.crew_profiles
  set full_name = next_name
  where user_id = p_user_id;

  return true;
end;
$function$;

revoke all on function public.bluedeck_change_account_name(uuid, text)
  from public, anon, authenticated;
grant execute on function public.bluedeck_change_account_name(uuid, text)
  to service_role;

-- A paused account stays paused: posting_status is left alone.
create function public.bluedeck_change_account_role(
  p_user_id uuid,
  p_role text,
  p_position text
)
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

  select entitlement.account_role
  into present_role
  from public.marketplace_entitlements as entitlement
  where entitlement.user_id = p_user_id
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  -- A crew account cannot run a yacht or a job post, and an owner cannot be
  -- on board as crew: nothing may be left behind that nobody can open.
  ties := private.bluedeck_account_ties(p_user_id);
  if (
      next_role = 'crew'
      and present_role <> 'crew'
      and (
        (ties ->> 'yachts')::integer > 0
        or (ties ->> 'openJobPosts')::integer > 0
      )
    )
    or (
      next_role in ('owner', 'management')
      and present_role in ('crew', 'captain')
      and (
        (ties ->> 'yachtsOnBoard')::integer > 0
        or (ties ->> 'openApplications')::integer > 0
        or (ties ->> 'teamLinks')::integer > 0
      )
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

  update public.marketplace_entitlements
  set account_role = next_role
  where user_id = p_user_id;

  -- Nobody has agreed to these yet, and the new account could not answer.
  if next_role in ('owner', 'management') then
    delete from public.crew_team_relationships
    where status = 'pending'
      and p_user_id in (requester_user_id, recipient_user_id);
  end if;

  return jsonb_build_object(
    'ok', true,
    'role', next_role,
    'position', next_position
  );
end;
$function$;

revoke all on function public.bluedeck_change_account_role(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.bluedeck_change_account_role(uuid, text, text)
  to service_role;

-- 3. Photos of a crew member ------------------------------------------------

alter table public.crew_portfolio_photos
  add column show_on_profile boolean not null default false,
  add column sort_order integer not null default 0;

comment on column public.crew_portfolio_photos.show_on_profile is
  'Chosen by the member for the public profile. At most four.';
comment on column public.crew_portfolio_photos.sort_order is
  'Smaller comes first, among the photos with the same show_on_profile.';

-- Nobody should find a profile without photos after today: the first four in
-- the order the member arranged become the chosen ones. That order was kept
-- inside the text of location, which holds only the place from now on.
with arranged as (
  select
    photo.id,
    row_number() over (
      partition by photo.crew_profile_id
      order by
        case
          when photo.location ~ '^__BLUDECK_GALLERY_ORDER__-?[0-9]{1,15}(\n|$)'
            then substring(
              photo.location from '^__BLUDECK_GALLERY_ORDER__(-?[0-9]{1,15})'
            )::numeric
          else -extract(epoch from photo.created_at) * 1000
        end,
        photo.created_at desc,
        photo.id
    ) as place
  from public.crew_portfolio_photos as photo
)
update public.crew_portfolio_photos as photo
set show_on_profile = arranged.place <= 4,
    sort_order = arranged.place,
    location = case
      when photo.location ~ '^__BLUDECK_GALLERY_ORDER__'
        then nullif(
          btrim(regexp_replace(photo.location, '^[^\n]*\n?', '')),
          ''
        )
      else photo.location
    end
from arranged
where arranged.id = photo.id;

create index crew_portfolio_photos_shown_idx
  on public.crew_portfolio_photos (crew_profile_id, sort_order)
  where show_on_profile;

create function private.bluedeck_guard_profile_photos()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if not new.show_on_profile then
    return new;
  end if;

  -- Two devices choosing at the same time wait for each other here.
  perform 1
  from public.crew_profiles as profile
  where profile.id = new.crew_profile_id
  for update;

  if (
    select count(*)
    from public.crew_portfolio_photos as photo
    where photo.crew_profile_id = new.crew_profile_id
      and photo.show_on_profile
      and photo.id <> new.id
  ) >= 4 then
    raise exception using
      errcode = '54000',
      message = 'At most four photos can be shown on a profile.';
  end if;

  return new;
end;
$function$;

revoke all on function private.bluedeck_guard_profile_photos()
  from public, anon, authenticated, service_role;

create trigger crew_portfolio_photos_zzz_profile_photo_limit
before insert or update of show_on_profile, crew_profile_id
on public.crew_portfolio_photos
for each row
execute function private.bluedeck_guard_profile_photos();

-- The profile of a crew member who may keep photos, locked until the change
-- is done.
create function private.bluedeck_lock_photo_owner(p_user_id uuid)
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
      from public.marketplace_entitlements as entitlement
      where entitlement.user_id = p_user_id
        and entitlement.account_role in ('crew', 'captain')
    )
  for update;
$function$;

revoke all on function private.bluedeck_lock_photo_owner(uuid)
  from public, anon, authenticated;

-- A new photo goes on the profile while there is room for it. Sending the
-- same file again after a lost answer does not add it twice.
create function public.bluedeck_add_crew_photo(
  p_user_id uuid,
  p_storage_path text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  owner_profile_id uuid := private.bluedeck_lock_photo_owner(p_user_id);
  photo_path text;
  saved_photo_id uuid;
  has_room boolean;
  next_place integer;
begin
  if owner_profile_id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  photo_path := private.bluedeck_snapshot_media_path(
    p_storage_path,
    owner_profile_id,
    p_user_id
  );
  if photo_path = '' or not exists (
    select 1
    from storage.objects as stored
    where stored.bucket_id = 'crew-portfolio'
      and stored.name = photo_path
  ) then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  select photo.id
  into saved_photo_id
  from public.crew_portfolio_photos as photo
  where photo.crew_profile_id = owner_profile_id
    and photo.image_url = photo_path
  limit 1;

  if saved_photo_id is null then
    select count(*) filter (where photo.show_on_profile) < 4
    into has_room
    from public.crew_portfolio_photos as photo
    where photo.crew_profile_id = owner_profile_id;

    select case
      when has_room then coalesce(max(photo.sort_order), 0) + 1
      else coalesce(min(photo.sort_order), 0) - 1
    end
    into next_place
    from public.crew_portfolio_photos as photo
    where photo.crew_profile_id = owner_profile_id
      and photo.show_on_profile = has_room;

    insert into public.crew_portfolio_photos (
      crew_profile_id,
      image_url,
      show_on_profile,
      sort_order
    ) values (
      owner_profile_id,
      photo_path,
      has_room,
      next_place
    )
    returning id into saved_photo_id;
  end if;

  return jsonb_build_object('ok', true, 'id', saved_photo_id);
end;
$function$;

revoke all on function public.bluedeck_add_crew_photo(uuid, text)
  from public, anon, authenticated;
grant execute on function public.bluedeck_add_crew_photo(uuid, text)
  to service_role;

create function public.bluedeck_arrange_crew_photo(
  p_user_id uuid,
  p_photo_id uuid,
  p_change text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  owner_profile_id uuid := private.bluedeck_lock_photo_owner(p_user_id);
  shown_now boolean;
  shown_next boolean;
  next_place integer;
begin
  if p_change is null or p_change not in ('show', 'hide', 'first') then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  select photo.show_on_profile
  into shown_now
  from public.crew_portfolio_photos as photo
  where photo.id = p_photo_id
    and photo.crew_profile_id = owner_profile_id;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  shown_next := case p_change
    when 'show' then true
    when 'hide' then false
    else shown_now
  end;
  if p_change <> 'first' and shown_next = shown_now then
    return jsonb_build_object('ok', true);
  end if;
  if shown_next and not shown_now and (
    select count(*)
    from public.crew_portfolio_photos as photo
    where photo.crew_profile_id = owner_profile_id
      and photo.show_on_profile
  ) >= 4 then
    return jsonb_build_object('ok', false, 'reason', 'full');
  end if;

  -- A photo joins the profile behind the others and leaves it to the front of
  -- the remaining ones, where the member finds it again.
  select case
    when p_change = 'show' then coalesce(max(photo.sort_order), 0) + 1
    else coalesce(min(photo.sort_order), 0) - 1
  end
  into next_place
  from public.crew_portfolio_photos as photo
  where photo.crew_profile_id = owner_profile_id
    and photo.show_on_profile = shown_next;

  update public.crew_portfolio_photos
  set show_on_profile = shown_next,
      sort_order = next_place
  where id = p_photo_id;

  return jsonb_build_object('ok', true);
end;
$function$;

revoke all on function public.bluedeck_arrange_crew_photo(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.bluedeck_arrange_crew_photo(uuid, uuid, text)
  to service_role;

-- An employer sees the chosen photos in the chosen order, in the profile and
-- in the copy that belongs to an application.
create or replace function private.bluedeck_job_application_media_snapshot(p_application job_applications)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  select jsonb_build_object(
    'avatar_source', coalesce(
      (
        select private.bluedeck_snapshot_media_path(
          profile.profile_photo_url,
          profile.id,
          profile.user_id
        )
        from public.crew_profiles as profile
        where profile.id = p_application.crew_profile_id
          and profile.user_id = p_application.applicant_user_id
      ),
      ''
    ),
    'gallery', coalesce(
      (
        select jsonb_agg(
          to_jsonb(photo_row) - array['id', 'sort_order']::text[]
          order by photo_row.sort_order, photo_row.id
        )
        from (
          select
            photo.id,
            private.bluedeck_snapshot_media_path(
              photo.image_url,
              p_application.crew_profile_id,
              p_application.applicant_user_id
            ) as image_url,
            photo.sort_order
          from public.crew_portfolio_photos as photo
          where photo.crew_profile_id = p_application.crew_profile_id
            and photo.show_on_profile
            and private.bluedeck_snapshot_media_path(
              photo.image_url,
              p_application.crew_profile_id,
              p_application.applicant_user_id
            ) <> ''
          order by photo.sort_order, photo.id
          limit 4
        ) as photo_row
      ),
      '[]'::jsonb
    )
  );
$function$;

create or replace function public.bluedeck_public_crew_media_manifest(p_profile_ids uuid[], p_include_gallery boolean DEFAULT false)
 RETURNS TABLE(profile_id uuid, user_id uuid, public_crew_id text, avatar_source text, gallery jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  requested_profile_ids uuid[];
begin
  if p_profile_ids is null or cardinality(p_profile_ids) > 50 then
    raise exception using
      errcode = '22023',
      message = 'Between zero and 50 crew profile IDs are required.';
  end if;

  select coalesce(array_agg(distinct requested.profile_id), '{}'::uuid[])
  into requested_profile_ids
  from unnest(p_profile_ids) as requested(profile_id)
  where requested.profile_id is not null;

  return query
  select
    profile.id as profile_id,
    profile.user_id,
    upper(btrim(profile.public_crew_id)) as public_crew_id,
    coalesce(profile.profile_photo_url, '') as avatar_source,
    case
      when coalesce(p_include_gallery, false) then coalesce(
        (
          select jsonb_agg(
            jsonb_build_object(
              'id', selected_photo.id,
              'image_url', selected_photo.image_url
            )
            order by selected_photo.sort_order, selected_photo.id
          )
          from (
            select photo.id, photo.image_url, photo.sort_order
            from public.crew_portfolio_photos as photo
            where photo.crew_profile_id = profile.id
              and photo.show_on_profile
              and nullif(btrim(photo.image_url), '') is not null
            order by photo.sort_order, photo.id
            limit 4
          ) as selected_photo
        ),
        '[]'::jsonb
      )
      else '[]'::jsonb
    end as gallery
  from public.crew_profiles as profile
  inner join public.marketplace_entitlements as entitlement
    on entitlement.user_id = profile.user_id
   and entitlement.account_role in ('crew', 'captain')
  inner join auth.users as account
    on account.id = profile.user_id
   and account.email_confirmed_at is not null
   and account.deleted_at is null
   and (
     account.banned_until is null
     or account.banned_until <= statement_timestamp()
   )
  where profile.id = any(requested_profile_ids)
    and profile.status = 'active'
    and profile.user_id is not null
    and profile.public_crew_id is not null
    and upper(btrim(profile.public_crew_id)) ~ '^[A-Z0-9_-]{1,64}$'
    and private.bluedeck_crew_availability_status(profile.notes) <>
      'Not available'
  order by profile.id;
end;
$function$;

-- 4. One way to write where a photo is --------------------------------------

update public.crew_portfolio_photos
set image_url = regexp_replace(
  image_url,
  '^https?://[^/]+/storage/v1/object/(public|sign|authenticated)/crew-portfolio/([^?]+)(\?.*)?$',
  '\2'
)
where image_url ~ '^https?://[^/]+/storage/v1/object/(public|sign|authenticated)/crew-portfolio/[A-Za-z0-9][A-Za-z0-9._/-]*(\?.*)?$';

update public.crew_experiences
set photo_url = regexp_replace(
  photo_url,
  '^https?://[^/]+/storage/v1/object/(public|sign|authenticated)/crew-portfolio/([^?]+)(\?.*)?$',
  '\2'
)
where photo_url ~ '^https?://[^/]+/storage/v1/object/(public|sign|authenticated)/crew-portfolio/[A-Za-z0-9][A-Za-z0-9._/-]*(\?.*)?$';

-- Find Crew lists recently changed profiles first. This is no change a member
-- made, so the date stays.
alter table public.crew_profiles
  disable trigger crew_profiles_touch_updated_at;

update public.crew_profiles
set profile_photo_url = regexp_replace(
  profile_photo_url,
  '^https?://[^/]+/storage/v1/object/(public|sign|authenticated)/crew-portfolio/([^?]+)(\?.*)?$',
  '\2'
)
where profile_photo_url ~ '^https?://[^/]+/storage/v1/object/(public|sign|authenticated)/crew-portfolio/[A-Za-z0-9][A-Za-z0-9._/-]*(\?.*)?$';

alter table public.crew_profiles
  enable trigger crew_profiles_touch_updated_at;

-- 5. Invitations stay with their person -------------------------------------

-- Who an invitation reached was decided when it was sent. Only an invitation
-- that has not found anybody yet is matched by its address.
create or replace function public.bluedeck_accept_crew_invitation(p_token text, p_user_id uuid, p_full_name text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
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
  perform 1 from public.marketplace_entitlements
    where user_id = invitation_identity.invited_by for share;
  perform 1 from public.yachts
    where id = invitation_identity.yacht_id for share;
  perform 1 from public.employer_access
    where user_id = invitation_identity.invited_by
      and yacht_id = invitation_identity.yacht_id
    for share;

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

create or replace function public.bluedeck_accept_crew_invitation_core(p_token text, p_user_id uuid, p_full_name text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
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
    and not exists (
      select 1
      from public.yachts as yacht
      join public.employer_access as access
        on access.yacht_id = yacht.id
       and access.user_id = yacht.owner_id
      where yacht.id = invitation.yacht_id
        and yacht.owner_id = invitation.invited_by
        and access.status = 'verified'
        and access.can_post_jobs = true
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

create or replace function public.bluedeck_decline_crew_invitation(p_token text, p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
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
      and target.target_user_id is null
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

commit;
