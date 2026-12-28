-- Transactional check of the job post and application workflows.
-- Isolated accounts and rows are rolled back at the end.

begin;

set local timezone = 'UTC';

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
    'jobs-' || person_id || '@example.invalid', '', now(), '{}'::jsonb,
    jsonb_build_object('role', p_role, 'full_name', p_name), now(), now()
  );
  insert into public.profiles (id, email, full_name, role)
  values (person_id, 'jobs-' || person_id || '@example.invalid', p_name, p_role)
  on conflict (id) do update set role = excluded.role;
  insert into public.marketplace_entitlements (
    user_id, account_role, entitlement_source, posting_status
  )
  values (person_id, p_role, 'self_service', 'enabled')
  on conflict (user_id) do update
  set account_role = excluded.account_role,
      posting_status = excluded.posting_status;
  if p_role = 'crew' then
    insert into public.crew_profiles (
      user_id, public_crew_id, full_name, email, current_position, status
    )
    values (
      person_id, upper(left(replace(gen_random_uuid()::text, '-', ''), 8)),
      p_name, 'jobs-' || person_id || '@example.invalid', 'Deckhand', 'active'
    )
    on conflict do nothing;
  end if;
  return person_id;
end;
$$;

create function pg_temp.post(p_owner uuid, p_status text) returns uuid
language sql as $$
  insert into public.job_posts (
    created_by, updated_by, title, position, department, employment_type,
    location, start_date, yacht_type, yacht_length, yacht_length_unit,
    description, salary_min, salary_currency, salary_period, status
  )
  values (
    p_owner, p_owner, 'Deckhand', 'Deckhand', 'Deck', 'permanent',
    'Antibes, France', current_date + 30, 'motor_yacht', 40, 'm',
    'A role that exists only inside this transaction, to check the rules of the job board.',
    3000, 'EUR', 'month', p_status
  )
  returning id;
$$;

create function pg_temp.refused(p_statement text) returns text
language plpgsql as $$
begin
  execute p_statement;
  return 'accepted';
exception
  when others then
    return sqlstate;
end;
$$;

do $grants$
declare
  callable text;
begin
  foreach callable in array array[
    'public.bluedeck_extend_job_post(uuid,uuid,integer)',
    'public.bluedeck_close_job_post(uuid,uuid,integer,text)',
    'public.bluedeck_delete_job_post(uuid,uuid,integer)',
    'public.bluedeck_job_application_counts(uuid)',
    'public.bluedeck_job_applications_page(uuid,uuid,timestamptz,uuid,integer,text)'
  ]
  loop
    perform pg_temp.expect(
      has_function_privilege('service_role', callable, 'execute')
        and not has_function_privilege('authenticated', callable, 'execute')
        and not has_function_privilege('anon', callable, 'execute'),
      callable || ' has the wrong callers.'
    );
  end loop;

  perform pg_temp.expect(
    not has_table_privilege('authenticated', 'public.saved_job_posts', 'select')
      and not has_table_privilege(
        'authenticated', 'public.saved_crew_profiles', 'select'
      )
      and not has_table_privilege('anon', 'public.saved_job_posts', 'select')
      and not has_table_privilege('anon', 'public.saved_crew_profiles', 'select'),
    'A browser can read somebody''s saved list.'
  );
end;
$grants$;

do $posts$
declare
  owner_id uuid := pg_temp.account('captain', 'Posting Captain');
  other_id uuid := pg_temp.account('captain', 'Other Captain');
  crew_id uuid := pg_temp.account('crew', 'Applying Crew');
  post_id uuid;
  draft_id uuid;
  current_post public.job_posts%rowtype;
  earlier timestamptz;
begin
  post_id := pg_temp.post(owner_id, 'published');
  select * into current_post from public.job_posts where id = post_id;
  earlier := current_post.closes_at;
  perform pg_temp.expect(
    current_post.extended_at is null, 'A new post looks extended.'
  );

  -- The month counts from the moment of the extension.
  set constraints all immediate;
  alter table public.job_posts disable trigger user;
  update public.job_posts
  set created_at = created_at - interval '20 days',
      published_at = published_at - interval '20 days',
      closes_at = (
        ((published_at - interval '20 days') at time zone 'UTC'
          + interval '1 month') at time zone 'UTC'
      )
  where id = post_id;
  alter table public.job_posts enable trigger user;

  perform pg_temp.expect(
    pg_temp.refused(format(
      'select * from public.bluedeck_extend_job_post(%L, %L, 1)',
      other_id, post_id
    )) = '42501',
    'Somebody else extended the post.'
  );
  perform pg_temp.expect(
    pg_temp.refused(format(
      'select * from public.bluedeck_extend_job_post(%L, %L, 7)',
      owner_id, post_id
    )) = '40001',
    'A stale screen extended the post.'
  );
  select * into current_post
  from public.bluedeck_extend_job_post(owner_id, post_id, 1);
  perform pg_temp.expect(
    current_post.status = 'published'
      and current_post.extended_at = statement_timestamp()
      and current_post.closes_at = (
        (statement_timestamp() at time zone 'UTC' + interval '1 month')
          at time zone 'UTC'
      )
      and current_post.version = 2,
    'The post did not get another month.'
  );

  -- A normal edit afterwards keeps the new date.
  update public.job_posts
  set location = 'Göcek, Türkiye', updated_by = owner_id
  where id = post_id
  returning * into current_post;
  perform pg_temp.expect(
    current_post.extended_at is not null
      and current_post.closes_at > now() + interval '27 days'
      and current_post.version = 3,
    'An edit changed the last day of the post.'
  );

  perform public.bluedeck_submit_job_application_v2(post_id, crew_id, 'Hello');
  perform pg_temp.expect(
    pg_temp.refused(format(
      'select public.bluedeck_delete_job_post(%L, %L, 3)', owner_id, post_id
    )) = '23514',
    'A published post was deleted.'
  );
  perform pg_temp.expect(
    pg_temp.refused(format(
      'select * from public.bluedeck_close_job_post(%L, %L, 3, %L)',
      owner_id, post_id, 'expired'
    )) = '22023',
    'A publisher pretended that the post expired.'
  );
  select * into current_post
  from public.bluedeck_close_job_post(owner_id, post_id, 3, 'filled');
  perform pg_temp.expect(
    current_post.status = 'closed'
      and current_post.closure_reason = 'filled'
      and current_post.closed_by = owner_id,
    'The post was not closed as filled.'
  );
  perform pg_temp.expect(
    pg_temp.refused(format(
      'select * from public.bluedeck_extend_job_post(%L, %L, 4)',
      owner_id, post_id
    )) = '23514',
    'A closed post was extended.'
  );
  perform pg_temp.expect(
    pg_temp.refused(format(
      'select public.bluedeck_delete_job_post(%L, %L, 4)', owner_id, post_id
    )) = '23514',
    'A post with applications was deleted.'
  );

  draft_id := pg_temp.post(owner_id, 'draft');
  perform pg_temp.expect(
    pg_temp.refused(format(
      'select * from public.bluedeck_extend_job_post(%L, %L, 1)',
      owner_id, draft_id
    )) = '23514',
    'A draft was extended.'
  );
  perform pg_temp.expect(
    pg_temp.refused(format(
      'select public.bluedeck_delete_job_post(%L, %L, 1)', other_id, draft_id
    )) = '42501',
    'Somebody else deleted a draft.'
  );
  perform pg_temp.expect(
    public.bluedeck_delete_job_post(owner_id, draft_id, 1),
    'The draft was not deleted.'
  );
  perform pg_temp.expect(
    not exists (select 1 from public.job_posts where id = draft_id)
      and not exists (
        select 1 from public.job_post_events where job_post_id = draft_id
      ),
    'Something of the draft is left.'
  );

  -- A closed post nobody applied to can go as well.
  draft_id := pg_temp.post(owner_id, 'published');
  perform public.bluedeck_close_job_post(owner_id, draft_id, 1, 'cancelled');
  perform pg_temp.expect(
    public.bluedeck_delete_job_post(owner_id, draft_id, 2),
    'A closed post without applications was not deleted.'
  );
  perform pg_temp.expect(earlier is not null, 'The post had no last day.');
end;
$posts$;

do $applications$
declare
  owner_id uuid := pg_temp.account('management', 'Hiring Manager');
  crew_id uuid := pg_temp.account('crew', 'Hired Crew');
  second_id uuid := pg_temp.account('crew', 'Second Crew');
  post_id uuid := pg_temp.post(owner_id, 'published');
  application public.job_applications%rowtype;
  counted record;
  page jsonb;
  new_status text;
begin
  select * into application
  from public.bluedeck_submit_job_application_v2(post_id, crew_id, 'Hello');
  perform public.bluedeck_submit_job_application_v2(post_id, second_id, '');

  select * into counted
  from public.bluedeck_job_application_counts(owner_id)
  where job_post_id = post_id;
  perform pg_temp.expect(
    counted.application_count = 2 and counted.new_application_count = 2,
    'New applications are not counted.'
  );

  -- The employer moves freely, "hired" included.
  foreach new_status in array array[
    'hired', 'shortlisted', 'rejected', 'shortlisted', 'hired', 'rejected',
    'hired', 'reviewing'
  ]
  loop
    select * into application
    from public.bluedeck_update_job_application_status(
      application.id, owner_id, new_status, application.version
    );
    perform pg_temp.expect(
      application.status = new_status,
      'The application did not move to ' || new_status || '.'
    );
  end loop;
  select * into counted
  from public.bluedeck_job_application_counts(owner_id)
  where job_post_id = post_id;
  perform pg_temp.expect(
    counted.application_count = 2 and counted.new_application_count = 1,
    'An opened application still counts as new.'
  );
  page := public.bluedeck_job_applications_page(owner_id, post_id);
  perform pg_temp.expect(
    page -> 'counts' = '{"submitted": 1, "reviewing": 1}'::jsonb
      and (page ->> 'total')::integer = 2
      and jsonb_array_length(page -> 'rows') = 2,
    'The list of a job post has the wrong numbers.'
  );
  page := public.bluedeck_job_applications_page(
    p_actor_user_id => owner_id,
    p_job_post_id => post_id,
    p_status => 'submitted'
  );
  perform pg_temp.expect(
    page #>> '{rows,0,applicant_user_id}' = second_id::text
      and jsonb_array_length(page -> 'rows') = 1
      and (page ->> 'total')::integer = 2,
    'The list of a job post is not narrowed by status.'
  );
  perform pg_temp.expect(
    (
      select expires_at > now() + interval '170 days'
      from public.job_application_snapshots
      where application_id = application.id
    ),
    'A reopened application keeps the short retention of a rejected one.'
  );

  -- Nobody else may move it, and an applicant cannot hire themselves.
  perform pg_temp.expect(
    pg_temp.refused(format(
      'select * from public.bluedeck_update_job_application_status(%L, %L, %L, %s)',
      application.id, crew_id, 'hired', application.version
    )) = '42501',
    'An applicant changed the decision.'
  );

  -- Turned down, then withdrawn by the applicant.
  select * into application
  from public.bluedeck_update_job_application_status(
    application.id, owner_id, 'rejected', application.version
  );
  select * into application
  from public.bluedeck_withdraw_job_application(
    application.id, crew_id, application.version
  );
  perform pg_temp.expect(
    application.status = 'withdrawn' and application.withdrawn_at is not null,
    'A rejected application was not withdrawn.'
  );
  perform pg_temp.expect(
    pg_temp.refused(format(
      'select * from public.bluedeck_update_job_application_status(%L, %L, %L, %s)',
      application.id, owner_id, 'hired', application.version
    )) = '23514',
    'A withdrawn application was opened again.'
  );

  -- A rejected application whose details are gone stays closed.
  select * into application
  from public.job_applications
  where job_post_id = post_id and applicant_user_id = second_id;
  select * into application
  from public.bluedeck_update_job_application_status(
    application.id, owner_id, 'rejected', application.version
  );
  update public.job_application_snapshots
  set captured_at = now() - interval '2 seconds',
      expires_at = now() - interval '1 second'
  where application_id = application.id;
  perform pg_temp.expect(
    pg_temp.refused(format(
      'select * from public.bluedeck_update_job_application_status(%L, %L, %L, %s)',
      application.id, owner_id, 'shortlisted', application.version
    )) = '23514',
    'An application without details was opened again.'
  );
end;
$applications$;

do $saved$
declare
  employer_id uuid := pg_temp.account('owner', 'Saving Owner');
  crew_id uuid := pg_temp.account('crew', 'Saved Crew');
  post_id uuid := pg_temp.post(employer_id, 'published');
  profile_id uuid;
begin
  select id into profile_id from public.crew_profiles where user_id = crew_id;

  insert into public.saved_job_posts (user_id, job_post_id)
  values (crew_id, post_id);
  insert into public.saved_crew_profiles (user_id, crew_profile_id)
  values (employer_id, profile_id);
  perform pg_temp.expect(
    pg_temp.refused(format(
      'insert into public.saved_job_posts (user_id, job_post_id) values (%L, %L)',
      crew_id, post_id
    )) = '23505',
    'A post was saved twice.'
  );

  alter table public.crew_profiles disable trigger user;
  insert into public.crew_profiles (id, public_crew_id, full_name, status)
  select
    gen_random_uuid(),
    'F' || upper(lpad(to_hex(entry), 7, '0')),
    'Filler ' || entry,
    'archived'
  from generate_series(1, 200) as entry;
  alter table public.crew_profiles enable trigger user;
  insert into public.saved_crew_profiles (user_id, crew_profile_id)
  select employer_id, profile.id
  from public.crew_profiles as profile
  where profile.full_name like 'Filler %'
    and profile.full_name <> 'Filler 200';
  perform pg_temp.expect(
    pg_temp.refused(format(
      'insert into public.saved_crew_profiles (user_id, crew_profile_id) select %L, id from public.crew_profiles where full_name = %L',
      employer_id, 'Filler 200'
    )) = '54000',
    'A saved list has no limit.'
  );
  perform pg_temp.expect(
    (select count(*) from public.saved_crew_profiles where user_id = employer_id)
      = 200,
    'A saved list has the wrong size.'
  );

  -- Saved entries go with the post and with the profile.
  perform public.bluedeck_close_job_post(employer_id, post_id, 1, 'cancelled');
  perform public.bluedeck_delete_job_post(employer_id, post_id, 2);
  perform pg_temp.expect(
    not exists (
      select 1 from public.saved_job_posts where user_id = crew_id
    ),
    'A deleted post is still saved.'
  );
end;
$saved$;

rollback;
