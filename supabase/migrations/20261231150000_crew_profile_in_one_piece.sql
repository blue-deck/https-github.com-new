-- The profile page saves through the site and in one piece: an experience
-- together with its references, or nothing at all.
--
-- 1. What the first version of the site had written into other fields moves
--    to where it belongs. Nothing gets lost.
-- 2. Two functions save a profile and an experience. Only the site calls them.

begin;

-- Rather fail and try again than make members wait behind this migration.
set local lock_timeout = '5s';

-- 1. Where things belong ----------------------------------------------------

-- The yacht of an experience stood in front of its description.
update public.crew_experiences as entry
set yacht_type = coalesce(
      nullif(btrim(entry.yacht_type), ''),
      nullif(btrim(earlier.yacht ->> 'yacht_type'), '')
    ),
    yacht_program = coalesce(
      nullif(btrim(entry.yacht_program), ''),
      nullif(btrim(earlier.yacht ->> 'yacht_program'), '')
    ),
    yacht_size = coalesce(
      nullif(btrim(entry.yacht_size), ''),
      nullif(btrim(earlier.yacht ->> 'yacht_size'), '')
    ),
    location = coalesce(
      nullif(btrim(entry.location), ''),
      nullif(btrim(earlier.yacht ->> 'location'), '')
    ),
    description = earlier.description
from (
  select
    written.id,
    case
      when written.head is json object then written.head::jsonb
    end as yacht,
    written.description
  from (
    select
      raw.id,
      substr(
        split_part(raw.description, E'\n', 1),
        length('__BLUDECK_EXPERIENCE_META__') + 1
      ) as head,
      case
        when strpos(raw.description, E'\n') > 0
          then substr(raw.description, strpos(raw.description, E'\n') + 1)
        else ''
      end as description
    from public.crew_experiences as raw
    where starts_with(raw.description, '__BLUDECK_EXPERIENCE_META__')
  ) as written
) as earlier
where earlier.id = entry.id
  and earlier.yacht is not null;

-- A reference belongs to the experience on the yacht it names.
update public.crew_references as reference
set crew_experience_id = (
  select entry.id
  from public.crew_experiences as entry
  where entry.crew_profile_id = reference.crew_profile_id
    and lower(btrim(entry.yacht_name)) = lower(btrim(reference.vessel))
  order by entry.start_date desc nulls last, entry.id
  limit 1
)
where reference.crew_experience_id is null;

-- One line says who somebody is.
update public.crew_references
set name = concat_ws(', ', nullif(btrim(name), ''), btrim(company)),
    company = null
where nullif(btrim(company), '') is not null;

-- "References available on request" was a reference with a secret mark.
alter table public.crew_experiences
  add column references_on_request boolean not null default false;

update public.crew_experiences as entry
set references_on_request = true
where exists (
  select 1
  from public.crew_references as reference
  where reference.crew_experience_id = entry.id
    and reference.notes = '__BLUDECK_REFERENCE_ON_REQUEST__'
);
delete from public.crew_references
where notes = '__BLUDECK_REFERENCE_ON_REQUEST__'
  and crew_experience_id is not null;

-- For some members this only stood with their sign-in.
update public.crew_profiles as mine
set gender = account.raw_user_meta_data ->> 'gender'
from auth.users as account
where account.id = mine.user_id
  and nullif(btrim(mine.gender), '') is null
  and account.raw_user_meta_data ->> 'gender' in ('Female', 'Male');

-- Kinds of employment and regions stood among the other preferences.
update public.crew_profiles as mine
set work_preferences = array(
      select wish.name
      from unnest(mine.work_preferences) with ordinality as wish (name, place)
      where wish.name <> all (known.kinds || known.regions)
      order by wish.place
    ),
    notes = '__BLUDECK_FIND_CREW__' || (
      known.settings || jsonb_build_object(
        'employmentTypes', array(
          select kind
          from unnest(known.kinds) as kind
          where kind = any (mine.work_preferences)
            or known.settings -> 'employmentTypes' ? kind
        ),
        'preferredLocations', array(
          select region
          from unnest(known.regions) as region
          where region = any (mine.work_preferences)
            or known.settings -> 'preferredLocations' ? region
        )
      )
    )::text
from (
  select
    profile.id,
    coalesce(
      private.bluedeck_try_jsonb(
        substr(profile.notes, length('__BLUDECK_FIND_CREW__') + 1)
      ),
      '{"discoverable":true,"availabilityStatus":"Available",
        "contactVisibility":"request_only"}'
    ) as settings,
    array[
      'Permanent', 'Seasonal', 'Rotational', 'Temporary', 'Delivery'
    ] as kinds,
    array[
      'Mediterranean', 'Caribbean', 'United States', 'Middle East',
      'Northern Europe', 'Worldwide'
    ] as regions
  from public.crew_profiles as profile
  where coalesce(profile.notes, '') ~ '^(__BLUDECK_FIND_CREW__[^\n]*)?$'
) as known
where known.id = mine.id
  and mine.work_preferences && (known.kinds || known.regions);

-- The yacht program of work ashore only repeated that it is other work.
update public.crew_experiences
set yacht_program = null
where yacht_type = '__BLUDECK_OTHER_WORK__'
  and yacht_program is not null;

-- 2. Saving -----------------------------------------------------------------

-- `p_changes` holds the columns that change; the others stay as they are.
create function public.bluedeck_save_crew_profile(
  p_user_id uuid,
  p_changes jsonb
)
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
      personal_characteristics = mine.personal_characteristics,
      seeking_positions = mine.seeking_positions,
      work_preferences = mine.work_preferences,
      notes = mine.notes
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

-- Creates an experience or changes it, together with everybody who can tell
-- about it. The page chooses the id, so a form that is sent twice still makes
-- one experience. Without `photo_url` the photo stays. The answer names the
-- file of a photo that was replaced, or nothing for somebody else's record.
create function public.bluedeck_save_crew_experience(
  p_user_id uuid,
  p_experience_id uuid,
  p_experience jsonb,
  p_references jsonb
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  profile_id uuid;
  before public.crew_experiences%rowtype;
  entry public.crew_experiences%rowtype;
  known boolean;
begin
  select id into profile_id
  from public.crew_profiles
  where user_id = p_user_id
  for update;
  if not found then
    return null;
  end if;

  select * into before
  from public.crew_experiences
  where id = p_experience_id
  for update;
  known := found;
  if known and before.crew_profile_id is distinct from profile_id then
    return null;
  end if;
  entry := jsonb_populate_record(before, p_experience);

  if known then
    update public.crew_experiences
    set yacht_name = entry.yacht_name,
        position = entry.position,
        start_date = entry.start_date,
        end_date = entry.end_date,
        yacht_type = entry.yacht_type,
        yacht_program = entry.yacht_program,
        yacht_size = entry.yacht_size,
        location = entry.location,
        description = entry.description,
        photo_url = entry.photo_url,
        references_on_request = coalesce(entry.references_on_request, false)
    where id = before.id;
  else
    insert into public.crew_experiences (
      id, crew_profile_id, yacht_name, position, start_date, end_date,
      yacht_type, yacht_program, yacht_size, location, description, photo_url,
      references_on_request
    )
    values (
      p_experience_id, profile_id, entry.yacht_name, entry.position,
      entry.start_date, entry.end_date, entry.yacht_type, entry.yacht_program,
      entry.yacht_size, entry.location, entry.description, entry.photo_url,
      coalesce(entry.references_on_request, false)
    );
  end if;

  delete from public.crew_references
  where crew_experience_id = p_experience_id;
  insert into public.crew_references (
    crew_profile_id, crew_experience_id, vessel, name, role, phone, email,
    show_on_cv, created_at
  )
  select
    profile_id,
    p_experience_id,
    entry.yacht_name,
    person.details ->> 'name',
    person.details ->> 'role',
    person.details ->> 'phone',
    person.details ->> 'email',
    not coalesce(entry.references_on_request, false),
    -- In the order the member gave them.
    statement_timestamp() + person.place * interval '1 millisecond'
  from jsonb_array_elements(p_references)
    with ordinality as person (details, place);

  return jsonb_build_object(
    'replacedPhoto', case
      when known and before.photo_url is distinct from entry.photo_url
        then before.photo_url
    end
  );
end;
$function$;

revoke all on function
  public.bluedeck_save_crew_profile(uuid, jsonb),
  public.bluedeck_save_crew_experience(uuid, uuid, jsonb, jsonb)
from public, anon, authenticated;
grant execute on function
  public.bluedeck_save_crew_profile(uuid, jsonb),
  public.bluedeck_save_crew_experience(uuid, uuid, jsonb, jsonb)
to service_role;

commit;
