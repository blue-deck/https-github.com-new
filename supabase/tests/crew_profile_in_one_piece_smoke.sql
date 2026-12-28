-- Transactional check of saving a profile and its experiences. Isolated rows
-- are rolled back at the end.

begin;

create function pg_temp.expect(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then
    raise exception '%', p_message;
  end if;
end;
$$;

create function pg_temp.refusal(p_statement text) returns text
language plpgsql as $$
begin
  execute p_statement;
  return '';
exception when others then
  return sqlstate;
end;
$$;

create function pg_temp.account(p_name text, p_more jsonb default '{}')
returns uuid
language plpgsql as $$
declare
  person_id uuid := gen_random_uuid();
begin
  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values (
    person_id, 'authenticated', 'authenticated',
    'profile-' || person_id || '@example.invalid', '', now(), '{}',
    jsonb_build_object('full_name', p_name) || p_more, now(), now()
  );
  insert into public.marketplace_entitlements (
    user_id, account_role, entitlement_source, posting_status
  )
  values (person_id, 'crew', 'self_service', 'enabled')
  on conflict (user_id) do update
  set account_role = excluded.account_role;
  perform public.bluedeck_open_account(person_id);
  return person_id;
end;
$$;

create function pg_temp.profile_of(p_person uuid) returns public.crew_profiles
language sql as $$
  select mine from public.crew_profiles as mine where user_id = p_person;
$$;

create function pg_temp.names_of(p_experience uuid) returns text
language sql as $$
  select string_agg(
    name || case when show_on_cv then '' else ' (hidden)' end,
    ', ' order by created_at
  )
  from public.crew_references
  where crew_experience_id = p_experience;
$$;

do $$
declare
  elif uuid := pg_temp.account(
    'Elif Sahin', '{"phone":"+90 1","gender":"Male","language":"tr"}'
  );
  mert uuid := pg_temp.account('Mert Isik');
  mine public.crew_profiles;
  entry public.crew_experiences;
  first_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  answer jsonb;
begin
  update public.profiles set phone = '+90 1' where id = elif;

  -- Only what changes is written.
  perform pg_temp.expect(
    public.bluedeck_save_crew_profile(elif, jsonb_build_object(
      'bio', 'Eight seasons on sailing yachts.',
      'height_cm', 171,
      'date_of_birth', '1994-05-12',
      'current_positions', jsonb_build_array('Bosun'),
      'current_position', 'Bosun',
      'languages', jsonb_build_array(
        jsonb_build_object('name', 'Turkish', 'level', 'Native')
      )
    )),
    'a profile is saved'
  );
  mine := pg_temp.profile_of(elif);
  perform pg_temp.expect(
    mine.bio = 'Eight seasons on sailing yachts.'
      and mine.height_cm = 171
      and mine.date_of_birth = '1994-05-12'
      and mine.current_positions = array['Bosun']
      and mine.languages -> 0 ->> 'level' = 'Native'
      and mine.full_name = 'Elif Sahin',
    'the given fields change and the others stay'
  );
  perform pg_temp.expect(
    (select phone from public.profiles where id = elif) = '+90 1',
    'old copies stay while nothing about them changes'
  );

  -- An empty answer takes something away, and its old copies as well.
  perform public.bluedeck_save_crew_profile(
    elif, '{"phone":null,"gender":null,"height_cm":null}'
  );
  mine := pg_temp.profile_of(elif);
  perform pg_temp.expect(
    mine.phone is null and mine.gender is null and mine.height_cm is null
      and mine.bio is not null,
    'details can be taken away'
  );
  perform pg_temp.expect(
    (select phone from public.profiles where id = elif) is null
      and (
        select raw_user_meta_data ->> 'language' = 'tr'
          and not raw_user_meta_data ?| array['phone', 'gender']
        from auth.users
        where id = elif
      ),
    'no copy outlives them'
  );

  -- A new name goes everywhere.
  perform public.bluedeck_save_crew_profile(elif, '{"full_name":"Elif Kaya"}');
  perform pg_temp.expect(
    (pg_temp.profile_of(elif)).full_name = 'Elif Kaya'
      and (select full_name from public.profiles where id = elif) = 'Elif Kaya'
      and (
        select raw_user_meta_data ->> 'full_name'
        from auth.users
        where id = elif
      ) = 'Elif Kaya',
    'the name is the same everywhere'
  );
  perform pg_temp.expect(
    (pg_temp.profile_of(mert)).full_name = 'Mert Isik',
    'nobody else changes'
  );
  perform pg_temp.expect(
    not public.bluedeck_save_crew_profile(gen_random_uuid(), '{"bio":"x"}'),
    'an unknown account has no profile'
  );
  -- Fields that are not the member's to change are left alone.
  perform public.bluedeck_save_crew_profile(elif, jsonb_build_object(
    'user_id', mert, 'status', 'gone', 'public_crew_id', 'AAAAAAAA',
    'profile_photo_url', 'x/y.jpg'
  ));
  perform pg_temp.expect(
    (pg_temp.profile_of(elif)).status = 'active'
      and (pg_temp.profile_of(elif)).profile_photo_url is null
      and (pg_temp.profile_of(elif)).public_crew_id <> 'AAAAAAAA',
    'other fields cannot be written'
  );
  perform pg_temp.expect(
    pg_temp.refusal(format(
      'select public.bluedeck_save_crew_profile(%L, %L)',
      elif, '{"height_cm":20}'
    )) = '23514',
    'impossible details are refused'
  );

  -- An experience with two people who can tell about it.
  answer := public.bluedeck_save_crew_experience(
    elif,
    first_id,
    '{"yacht_name":"S/Y Wind","position":"Deckhand","start_date":"2020-04-01",
      "end_date":null,"yacht_type":"Sailing yacht","photo_url":"a/one.webp"}',
    '[{"name":"Can","role":"Captain","phone":"+90 2"},
      {"name":"Ada","role":"Mate","email":"ada@example.invalid"}]'
  );
  select * into entry from public.crew_experiences where id = first_id;
  perform pg_temp.expect(
    answer = '{"replacedPhoto":null}'
      and entry.yacht_name = 'S/Y Wind'
      and entry.end_date is null
      and entry.crew_profile_id = (pg_temp.profile_of(elif)).id
      and not entry.references_on_request,
    'an experience is created with the id of the page'
  );
  perform pg_temp.expect(
    pg_temp.names_of(first_id) = 'Can, Ada', 'its references come along'
  );
  perform pg_temp.expect(
    (
      select bool_and(
        vessel = 'S/Y Wind'
          and crew_profile_id = (pg_temp.profile_of(elif)).id
      )
      from public.crew_references
      where crew_experience_id = first_id
    ),
    'they know the yacht and whose they are'
  );

  -- The same form once more, with other people; the photo is not mentioned.
  answer := public.bluedeck_save_crew_experience(
    elif,
    first_id,
    '{"yacht_name":"S/Y Winds","end_date":"2021-10-01",
      "references_on_request":true}',
    '[{"name":"Ada"}]'
  );
  select * into entry from public.crew_experiences where id = first_id;
  perform pg_temp.expect(
    answer = '{"replacedPhoto":null}'
      and entry.yacht_name = 'S/Y Winds'
      and entry.position = 'Deckhand'
      and entry.end_date = '2021-10-01'
      and entry.photo_url = 'a/one.webp',
    'it is changed, not doubled'
  );
  perform pg_temp.expect(
    pg_temp.names_of(first_id) = 'Ada (hidden)',
    'on request nobody is named on the CV'
  );
  perform pg_temp.expect(
    public.bluedeck_save_crew_experience(
      elif, first_id, '{"photo_url":"a/two.webp"}', '[]'
    ) = '{"replacedPhoto":"a/one.webp"}',
    'the file of an earlier photo is named'
  );
  perform pg_temp.expect(
    public.bluedeck_save_crew_experience(
      elif, first_id, '{"photo_url":null}', '[]'
    ) = '{"replacedPhoto":"a/two.webp"}'
      and pg_temp.names_of(first_id) is null,
    'a photo and people can be taken away'
  );

  -- Somebody else's record.
  perform pg_temp.expect(
    public.bluedeck_save_crew_experience(
      mert, first_id, '{"yacht_name":"Mine"}', '[]'
    ) is null
      and (
        select yacht_name from public.crew_experiences where id = first_id
      ) = 'S/Y Winds',
    'nobody writes into the profile of somebody else'
  );

  -- All or nothing.
  perform pg_temp.expect(
    pg_temp.refusal(format(
      'select public.bluedeck_save_crew_experience(%L, %L, %L, %L)',
      elif, other_id,
      '{"yacht_name":"M/Y Half","position":"Mate","start_date":"2024-04-01"}',
      '[{"name":"Orospu"}]'
    )) = 'BD010'
      and not exists (
        select 1 from public.crew_experiences where id = other_id
      ),
    'a refused reference leaves no experience behind'
  );
end;
$$;

-- Only the site may call them.
select pg_temp.expect(
  not has_function_privilege(role, name, 'execute'),
  name || ' is closed for ' || role
)
from unnest(array['anon', 'authenticated']) as role,
  unnest(array[
    'public.bluedeck_save_crew_profile(uuid, jsonb)',
    'public.bluedeck_save_crew_experience(uuid, uuid, jsonb, jsonb)'
  ]) as name;

rollback;
