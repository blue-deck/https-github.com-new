-- Transactional check of the closed archive of the former job board: nobody
-- reaches it, members find their records in the copy of their data, and the
-- records go with the account or after two years.

begin;

select set_config('request.jwt.claims', '{"role":"service_role"}', true);

create function pg_temp.expect(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then
    raise exception '%', p_message;
  end if;
end;
$$;

create function pg_temp.account(p_role text, p_name text) returns uuid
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
    'archive-' || person_id || '@example.invalid', '', now(), '{}',
    jsonb_build_object('full_name', p_name), now(), now()
  );
  perform public.bluedeck_open_account(person_id);
  update public.profiles set role = p_role where id = person_id;
  return person_id;
end;
$$;

create function pg_temp.post(p_owner uuid, p_number text, p_age interval)
returns uuid
language sql as $$
  insert into job_archive.job_posts (
    created_by, updated_by, title, position, department, employment_type,
    location, status, listing_number, created_at, updated_at
  )
  values (
    p_owner, p_owner, 'Deckhand', 'Deckhand', 'Deck', 'permanent',
    'Antibes, France', 'draft', p_number, now() - p_age, now() - p_age
  )
  returning id;
$$;

create function pg_temp.application(p_post uuid, p_person uuid, p_age interval)
returns uuid
language sql as $$
  insert into job_archive.job_applications (
    job_post_id, applicant_user_id, crew_profile_id, applicant_role,
    applicant_name_snapshot, applicant_email_snapshot, cover_note, status,
    submitted_at, status_changed_at, created_at, updated_at, updated_by
  )
  select
    p_post, p_person, profile.id, 'crew', 'Cleo Crew', 'cleo@example.invalid',
    'I would like to work with you.', 'submitted', now() - p_age, now() - p_age,
    now() - p_age, now() - p_age, p_person
  from public.crew_profiles as profile
  where profile.user_id = p_person
  returning id;
$$;

do $closed$
declare
  caller text;
begin
  foreach caller in array array['anon', 'authenticated', 'service_role'] loop
    perform pg_temp.expect(
      not has_schema_privilege(caller, 'job_archive', 'usage'),
      caller || ' reaches the archive.'
    );
    perform pg_temp.expect(
      not exists (
        select 1
        from pg_class as record
        where record.relnamespace = 'job_archive'::regnamespace
          and record.relkind = 'r'
          and has_table_privilege(
            caller, record.oid, 'select, insert, update, delete'
          )
      )
        and not exists (
          select 1
          from pg_proc as callable
          where callable.pronamespace = 'job_archive'::regnamespace
            and has_function_privilege(caller, callable.oid, 'execute')
        ),
      caller || ' may use something of the archive.'
    );
  end loop;
  perform pg_temp.expect(
    (
      select count(*) = 17 and bool_and(record.relrowsecurity)
      from pg_class as record
      where record.relnamespace = 'job_archive'::regnamespace
        and record.relkind = 'r'
    ),
    'A table of the archive is missing or not guarded.'
  );
  -- The archive only keeps: nothing happens when a record is written.
  perform pg_temp.expect(
    not exists (
      select 1
      from pg_trigger as reaction
      inner join pg_class as record on record.oid = reaction.tgrelid
      where record.relnamespace = 'job_archive'::regnamespace
        and not reaction.tgisinternal
    ),
    'Something still reacts to the records of the archive.'
  );
  -- Outside of it nothing of the job board is left.
  perform pg_temp.expect(
    not exists (
      select 1
      from pg_class as record
      where record.relnamespace in ('public'::regnamespace, 'private'::regnamespace)
        and record.relkind in ('r', 'v', 'm')
        and record.relname ~ '(^|_)(job|jobs|application|applications|employer|marketplace|team|saved)(_|$)'
    )
      and not exists (
        select 1
        from pg_proc as callable
        where callable.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
          and callable.proname ~ '(^|_)(job|jobs|application|applications|employer|marketplace|team|saved)(_|$)'
      )
      and not exists (
        select 1 from cron.job as job
        where job.jobname like 'bluedeck%job-post%'
          or job.jobname like 'bluedeck%application%'
      ),
    'The job board still lives outside of the archive.'
  );
end;
$closed$;

do $records$
declare
  captain uuid := pg_temp.account('captain', 'Kay Captain');
  crew uuid := pg_temp.account('crew', 'Cleo Crew');
  partner uuid := pg_temp.account('crew', 'Pat Partner');
  own_profile uuid := (select id from public.crew_profiles where user_id = crew);
  post uuid := pg_temp.post(captain, '10001', '1 year');
  old_post uuid := pg_temp.post(captain, '10002', '25 months');
  application uuid := pg_temp.application(post, crew, '11 months');
  copied jsonb;
begin
  insert into job_archive.job_application_events (
    application_id, action, to_status, version
  )
  values (application, 'submitted', 'submitted', 1);
  insert into job_archive.saved_crew_profiles (user_id, crew_profile_id)
  values (captain, own_profile);
  insert into job_archive.job_alerts (user_id, search)
  values (crew, 'position=Deckhand');
  insert into job_archive.wishes (
    crew_profile_id, user_id, seeking_positions, work_preferences, notes,
    archived_at
  )
  values (
    own_profile, crew, array['Bosun'], array['Rotational'],
    '__BLUDECK_FIND_CREW__', now()
  );
  insert into job_archive.job_application_team_members (
    application_id, job_post_id, member_user_id, member_name_snapshot,
    member_public_crew_id_snapshot, member_role, is_primary, captured_at,
    expires_at, created_at
  )
  values (
    application, post, partner, 'Pat Partner', '', 'crew', false, now(),
    now() + interval '30 days', now()
  );

  copied := public.bluedeck_export_account(crew) -> 'olderRecords';
  perform pg_temp.expect(
    jsonb_array_length(copied) = 3
      and copied @> '[{"title": "Application: Deckhand #10001"}]'
      and copied @> '[{"title": "Search for new job posts", "description": "position=Deckhand"}]'
      and copied @> jsonb_build_array(jsonb_build_object(
        'title', 'What you were looking for',
        'description', E'Bosun\nRotational'
      )),
    'A member does not find the own records: ' || copied::text
  );
  copied := public.bluedeck_export_account(partner) -> 'olderRecords';
  perform pg_temp.expect(
    jsonb_array_length(copied) = 1
      and copied #>> '{0,title}' = 'Application: Deckhand #10001',
    'Whoever applied together does not find it: ' || copied::text
  );
  copied := public.bluedeck_export_account(captain) -> 'olderRecords';
  perform pg_temp.expect(
    jsonb_array_length(copied) = 3
      and copied @> '[{"title": "Job post: Deckhand #10001"}]'
      and not copied::text ~ 'Cleo|I would like',
    'A captain finds the wrong records: ' || copied::text
  );

  -- What is older than two years goes, and a copy of a profile on its day.
  perform job_archive.purge();
  perform pg_temp.expect(
    not exists (select 1 from job_archive.job_posts where id = old_post)
      and exists (select 1 from job_archive.job_posts where id = post)
      and exists (
        select 1 from job_archive.job_application_team_members
        where application_id = application
      ),
    'The archive keeps too much or too little.'
  );
  update job_archive.job_application_team_members
  set captured_at = now() - interval '40 days', created_at = now(),
      expires_at = now() - interval '1 day'
  where application_id = application;
  perform job_archive.purge();
  perform pg_temp.expect(
    not exists (
      select 1 from job_archive.job_application_team_members
      where application_id = application
    )
      and exists (
        select 1 from job_archive.job_applications where id = application
      ),
    'A copy of a profile outlives its day.'
  );

  -- The records go with the account they belong to.
  perform pg_temp.expect(
    (public.bluedeck_delete_account(crew) ->> 'ok')::boolean,
    'A member of the former job board cannot leave.'
  );
  perform pg_temp.expect(
    not exists (
        select 1 from job_archive.job_applications where applicant_user_id = crew
      )
      and not exists (
        select 1 from job_archive.job_application_events as event
        where event.application_id = application
      )
      and not exists (select 1 from job_archive.wishes where user_id = crew)
      and not exists (select 1 from job_archive.job_alerts where user_id = crew)
      and not exists (
        select 1 from job_archive.saved_crew_profiles where user_id = captain
      )
      and exists (select 1 from job_archive.job_posts where id = post),
    'Records of a deleted member stay in the archive.'
  );
  perform pg_temp.expect(
    (public.bluedeck_delete_account(captain) ->> 'ok')::boolean,
    'A member of the former job board cannot leave.'
  );
  perform pg_temp.expect(
    not exists (
        select 1 from job_archive.job_posts where created_by = captain
      ),
    'Records of a deleted captain stay in the archive.'
  );
end;
$records$;

rollback;
