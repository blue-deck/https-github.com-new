-- Transactional check of leaving BlueDeck: deleting an account, checking the
-- password before it, the copy of one's own data, and files nobody uses.
-- Isolated accounts and rows are rolled back at the end.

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

create function pg_temp.keep(p_name text, p_value uuid) returns uuid
language sql as $$
  select set_config('leaving.' || p_name, p_value::text, true)::uuid;
$$;

create function pg_temp.kept(p_name text) returns uuid
language sql as $$
  select current_setting('leaving.' || p_name)::uuid;
$$;

create function pg_temp.address(p_person uuid) returns text
language sql as $$
  select 'leaving-' || p_person || '@example.invalid';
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
    person_id, 'authenticated', 'authenticated', pg_temp.address(person_id),
    extensions.crypt('Right-Password-1', extensions.gen_salt('bf', 4)), now(),
    '{"bluedeck_admin": false}'::jsonb,
    jsonb_build_object('full_name', p_name), now(), now()
  );
  insert into public.marketplace_entitlements (
    user_id, account_role, entitlement_source, posting_status
  )
  values (person_id, p_role, 'self_service', 'enabled')
  on conflict (user_id) do update
  set account_role = excluded.account_role;
  perform public.bluedeck_open_account(person_id);
  update public.profiles set role = p_role where id = person_id;
  return person_id;
end;
$$;

create function pg_temp.profile_of(p_person uuid) returns uuid
language sql as $$
  select id from public.crew_profiles where user_id = p_person;
$$;

create function pg_temp.crew_id_of(p_person uuid) returns text
language sql as $$
  select public_crew_id from public.crew_profiles where user_id = p_person;
$$;

create function pg_temp.yacht(p_owner uuid, p_name text) returns uuid
language sql as $$
  insert into public.yachts (name, owner_id)
  values (p_name, p_owner)
  returning id;
$$;

create function pg_temp.post(p_owner uuid) returns uuid
language sql as $$
  insert into public.job_posts (
    created_by, updated_by, title, position, department, employment_type,
    location, start_date, yacht_type, yacht_length, yacht_length_unit,
    description, salary_min, salary_currency, salary_period, status,
    candidate_type
  )
  values (
    p_owner, p_owner, 'Deckhand', 'Deckhand', 'Deck', 'permanent',
    'Antibes, France', current_date + 30, 'motor_yacht', 40, 'm',
    'A role that exists only inside this transaction, to check the rules of the job board.',
    3000, 'EUR', 'month', 'published', 'any'
  )
  returning id;
$$;

create function pg_temp.file(p_bucket text, p_name text, p_age interval)
returns uuid
language sql as $$
  insert into storage.objects (bucket_id, name, metadata, created_at)
  values (p_bucket, p_name, '{"size": 0}'::jsonb, now() - p_age)
  returning id;
$$;

-- Every table of the site that still holds one of these texts. The two lists
-- of what is leaving may name the account and its files.
create function pg_temp.traces(p_texts text[]) returns text
language plpgsql as $$
declare
  place record;
  found_rows bigint;
  report text := '';
begin
  for place in
    select format('%I.%I', namespace.nspname, relation.relname) as name
    from pg_class as relation
    inner join pg_namespace as namespace
      on namespace.oid = relation.relnamespace
    where relation.relkind in ('r', 'p')
      and namespace.nspname in ('public', 'private', 'auth')
      and relation.relname not in (
        'bluedeck_deleted_accounts', 'bluedeck_storage_deletion_queue'
      )
    order by 1
  loop
    execute format(
      'select count(*) from %s as entry where entry::text ilike any ($1)',
      place.name
    )
    into found_rows
    using (select array_agg('%' || value || '%') from unnest(p_texts) as value);
    if found_rows > 0 then
      report := report || place.name || ' (' || found_rows || ') ';
    end if;
  end loop;
  return report;
end;
$$;

do $grants$
declare
  callable text;
  hidden text;
begin
  foreach callable in array array[
    'public.bluedeck_delete_account(uuid)',
    'public.bluedeck_delete_yacht(uuid,uuid,text)',
    'public.bluedeck_check_account_password(uuid,text)',
    'public.bluedeck_export_account(uuid)'
  ]
  loop
    perform pg_temp.expect(
      has_function_privilege('service_role', callable, 'execute')
        and not has_function_privilege('authenticated', callable, 'execute')
        and not has_function_privilege('anon', callable, 'execute'),
      callable || ' has the wrong callers.'
    );
  end loop;

  foreach callable in array array[
    'private.bluedeck_remove_yacht(uuid)',
    'private.bluedeck_stored_file(text[],text,text)',
    'private.bluedeck_portfolio_file_is_used(text)',
    'private.bluedeck_stored_file_is_used(text,text)',
    'private.bluedeck_queue_unused_files(integer)'
  ]
  loop
    perform pg_temp.expect(
      not has_function_privilege('service_role', callable, 'execute')
        and not has_function_privilege('authenticated', callable, 'execute')
        and not has_function_privilege('anon', callable, 'execute'),
      callable || ' can be called directly.'
    );
  end loop;

  foreach hidden in array array[
    'private.bluedeck_deleted_accounts',
    'private.bluedeck_password_checks',
    'private.bluedeck_files_kept_for_review'
  ]
  loop
    perform pg_temp.expect(
      (select relrowsecurity from pg_class where oid = hidden::regclass)
        and not has_table_privilege('service_role', hidden, 'select')
        and not has_table_privilege('authenticated', hidden, 'select')
        and not has_table_privilege('anon', hidden, 'select'),
      hidden || ' can be read.'
    );
  end loop;
end;
$grants$;

-- Somebody who does everything the site offers, and the people around.
do $people$
declare
  leaving uuid := pg_temp.keep('leaving', pg_temp.account('captain', 'Zoltan Weggang'));
  partner uuid := pg_temp.keep('partner', pg_temp.account('crew', 'Partner Crew'));
  captain uuid := pg_temp.keep('captain', pg_temp.account('captain', 'Other Captain'));
  own_profile uuid := pg_temp.keep('profile', pg_temp.profile_of(leaving));
  own_yacht uuid := pg_temp.keep('own_yacht', pg_temp.yacht(leaving, 'Leaving Yacht'));
  other_yacht uuid := pg_temp.keep('other_yacht', pg_temp.yacht(captain, 'Staying Yacht'));
  own_post uuid := pg_temp.keep('own_post', pg_temp.post(leaving));
  other_post uuid := pg_temp.keep('other_post', pg_temp.post(captain));
  second_post uuid := pg_temp.keep('second_post', pg_temp.post(captain));
  photo_path text := own_profile || '/portrait.jpg';
  gallery_path text := own_profile || '/upload-1-deck.jpg';
  paper_path text := own_profile || '/certificate.pdf';
  yacht_paper_path text := own_yacht || '/insurance.pdf';
  yacht_photo_path text := leaving || '/' || own_yacht || '/' || gen_random_uuid() || '.jpg';
  link_id uuid;
  checklist_id uuid;
  placeholder_id uuid;
begin
  perform set_config('leaving.crew_id', pg_temp.crew_id_of(leaving), true);
  perform pg_temp.file('crew-portfolio', photo_path, '1 day');
  perform pg_temp.file('crew-portfolio', gallery_path, '1 day');
  perform pg_temp.file('crew-portfolio', leaving || '/dashboard-1.jpg', '1 day');
  perform pg_temp.file('crew-documents', paper_path, '1 day');
  perform pg_temp.file('documents', yacht_paper_path, '1 day');
  perform pg_temp.file('yacht-photos', yacht_photo_path, '1 day');

  update public.crew_profiles
  set profile_photo_url = photo_path,
      current_positions = array['Captain'],
      phone = '+90 555 000 00 01'
  where id = own_profile;
  update public.yachts set photo_path = yacht_photo_path where id = own_yacht;
  insert into public.crew_portfolio_photos (crew_profile_id, title, image_url)
  values (own_profile, 'On deck', gallery_path);
  insert into public.crew_experiences (crew_profile_id, yacht_name, position)
  values (own_profile, 'M/Y Before', 'Mate');
  insert into public.crew_references (crew_profile_id, name, phone)
  values (own_profile, 'A Referee', '+90 555 000 00 02');
  insert into public.crew_documents (
    crew_profile_id, document_type, category, no_expiry, file_url
  )
  values (own_profile, 'STCW Basic Safety Training', 'STCW', true, paper_path);
  insert into public.yacht_documents (yacht_id, title, category, file_url)
  values (own_yacht, 'Insurance', 'Insurance', yacht_paper_path);
  insert into public.saved_crew_profiles (user_id, crew_profile_id)
  values (leaving, pg_temp.profile_of(partner)), (captain, own_profile);
  insert into public.saved_job_posts (user_id, job_post_id)
  values (leaving, other_post), (partner, own_post);
  insert into public.contact_messages (name, email, topic, message, language)
  values ('Zoltan Weggang', pg_temp.address(leaving), 'account', 'Hello', 'en');
  insert into private.bluedeck_signup_intents (
    token, email, full_name, account_role, position, created_at, expires_at
  )
  values (
    gen_random_uuid(), pg_temp.address(leaving), 'Zoltan Weggang', 'captain',
    'Captain', now(), now() + interval '5 minutes'
  );
  insert into public.crew_members (yacht_id, name, email, user_id)
  values (other_yacht, 'Zoltan Weggang', pg_temp.address(leaving), leaving);
  insert into public.checklists (yacht_id, title, assigned_to_email)
  values (other_yacht, 'Old list', pg_temp.address(leaving));

  -- A place on somebody else's yacht, with tasks and a line in the crew list.
  insert into public.yacht_crew_memberships (
    yacht_id, crew_profile_id, position, department, status, invited_email
  )
  values (
    other_yacht, own_profile, 'Mate', 'Deck', 'active', pg_temp.address(leaving)
  ), (
    own_yacht, pg_temp.profile_of(partner), 'Deckhand', 'Deck', 'active', null
  );
  insert into public.yacht_checklists (
    yacht_id, title, department, assigned_to, status
  )
  values (other_yacht, 'Safety round', 'Deck', own_profile, 'open')
  returning id into checklist_id;
  perform pg_temp.keep('checklist', checklist_id);
  insert into public.yacht_checklist_items (
    checklist_id, task_text, completed, completed_at, completed_by
  )
  values (checklist_id, 'Check the rafts', true, now(), leaving::text);
  insert into public.yacht_checklists (yacht_id, title, department, status)
  values (own_yacht, 'Own round', 'Deck', 'open')
  returning id into checklist_id;
  insert into public.yacht_checklist_items (checklist_id, task_text)
  values (checklist_id, 'Check the bilge');
  insert into public.yacht_imo_crew_lists (yacht_id, draft, updated_by)
  values (
    other_yacht,
    jsonb_build_object('crew', jsonb_build_array(jsonb_build_object(
      'id', 'crew-' || own_profile,
      'familyName', 'Weggang',
      'documentNumber', 'P-1234567'
    ))),
    captain
  );

  -- Invitations in both directions and to an address without an account.
  insert into public.crew_invitations (
    yacht_id, crew_profile_id, public_crew_id, position, department, status,
    token, invited_by, expires_at, identity_mode
  )
  values (
    pg_temp.yacht(captain, 'Inviting Yacht'), own_profile,
    current_setting('leaving.crew_id'), 'Mate', 'Deck', 'pending',
    encode(extensions.gen_random_bytes(32), 'hex'), captain,
    now() + interval '7 days', 'crew_id'
  );
  insert into public.crew_profiles (full_name, email)
  values ('Invited by mail', pg_temp.address(leaving))
  returning id into placeholder_id;
  insert into private.crew_invitation_placeholders (
    yacht_id, normalized_email, crew_profile_id
  )
  values (other_yacht, pg_temp.address(leaving), placeholder_id);

  -- The couple applies twice: each of them sends one application.
  link_id := public.bluedeck_invite_team_couple(
    leaving, pg_temp.crew_id_of(partner)
  );
  perform public.bluedeck_respond_team_couple(partner, link_id, 1);
  perform public.bluedeck_submit_job_application_v2(
    other_post, leaving, 'My cover note', true
  );
  perform public.bluedeck_submit_job_application_v2(
    second_post, partner, 'Our cover note', true
  );
  perform public.bluedeck_submit_job_application_v2(
    own_post, partner, 'To the leaving captain', false
  );
end;
$people$;

do $password$
declare
  person uuid := pg_temp.kept('leaving');
begin
  perform pg_temp.expect(
    public.bluedeck_check_account_password(person, 'Right-Password-1')
        = 'correct'
      and public.bluedeck_check_account_password(person, null) = 'wrong'
      and public.bluedeck_check_account_password(gen_random_uuid(), 'x')
        = 'unavailable',
    'The password is not checked as it should be.'
  );
  for attempt in 2..5 loop
    perform pg_temp.expect(
      public.bluedeck_check_account_password(person, 'Wrong-Password')
        = 'wrong',
      'A wrong password was not refused.'
    );
  end loop;
  perform pg_temp.expect(
    public.bluedeck_check_account_password(person, 'Right-Password-1')
      = 'too_many',
    'Passwords can be tried without a limit.'
  );
  update private.bluedeck_password_checks
  set first_wrong_at = now() - interval '16 minutes'
  where user_id = person;
  perform pg_temp.expect(
    public.bluedeck_check_account_password(person, 'Right-Password-1')
      = 'correct',
    'The limit does not end.'
  );
  perform pg_temp.expect(
    not exists (
      select 1 from private.bluedeck_password_checks where user_id = person
    ),
    'The right password does not clear the wrong attempts.'
  );
  update auth.users
  set encrypted_password = '$2b$' || substr(encrypted_password, 5)
  where id = person;
  perform pg_temp.expect(
    public.bluedeck_check_account_password(person, 'Right-Password-1')
      = 'correct',
    'The other spelling of the same kind of password is not known.'
  );
  update auth.users set encrypted_password = '' where id = person;
  perform pg_temp.expect(
    public.bluedeck_check_account_password(person, '') = 'unavailable',
    'An account without a password accepts an empty one.'
  );
  update auth.users set encrypted_password = '$argon2id$other' where id = person;
  perform pg_temp.expect(
    public.bluedeck_check_account_password(person, 'x') = 'unavailable',
    'An unknown kind of password is an error.'
  );
end;
$password$;

do $export$
declare
  copy jsonb := public.bluedeck_export_account(pg_temp.kept('leaving'));
  strangers_photo text := pg_temp.kept('captain') || '/dashboard.jpg';
  part text;
begin
  perform pg_temp.expect(
    copy -> 'account' ->> 'name' = 'Zoltan Weggang'
      and copy -> 'account' ->> 'type' = 'captain'
      and copy -> 'profile' ->> 'crewId' = current_setting('leaving.crew_id')
      and copy #>> '{profile,photo,path}' =
        pg_temp.kept('profile') || '/portrait.jpg'
      and copy #>> '{photos,0,file,bucket}' = 'crew-portfolio'
      and copy #>> '{documents,0,file,path}' =
        pg_temp.kept('profile') || '/certificate.pdf'
      and copy #>> '{documents,0,name}' = 'STCW Basic Safety Training'
      and copy #>> '{documents,0,noExpiry}' = 'true'
      and copy #>> '{yachts,0,documents,0,file,bucket}' = 'documents'
      and copy #>> '{yachts,0,photo,bucket}' = 'yacht-photos'
      and copy #>> '{yachts,0,crew,0,name}' = 'Partner Crew'
      and copy #>> '{finishedTasks,0,yacht}' = 'Staying Yacht'
      and copy #>> '{applications,0,coverNote}' = 'My cover note'
      and copy #>> '{applications,0,sentWith,0}' = 'Partner Crew'
      and copy #>> '{jobPosts,0,applications,0,name}' = 'Partner Crew'
      and copy #>> '{messagesToBlueDeck,0,message}' = 'Hello',
    'The copy of the own data is not complete: ' || copy::text
  );
  foreach part in array array[
    'experiences', 'references', 'savedJobs', 'savedCrew', 'teamLinks',
    'placesOnBoard', 'invitations'
  ]
  loop
    perform pg_temp.expect(
      jsonb_array_length(copy -> part) = 1,
      'The copy of the own data lacks ' || part
    );
  end loop;
  -- The picture on the dashboard counts, but only one of the own folder.
  perform pg_temp.expect(
    copy #> '{account,photo}' = 'null'::jsonb,
    'A picture is reported that nobody chose.'
  );
  update auth.users
  set raw_user_meta_data = raw_user_meta_data
    || jsonb_build_object('avatar_path', id || '/dashboard-1.jpg')
  where id = pg_temp.kept('leaving');
  perform pg_temp.expect(
    public.bluedeck_export_account(pg_temp.kept('leaving'))
      #>> '{account,photo,path}'
        = pg_temp.kept('leaving') || '/dashboard-1.jpg',
    'The copy lacks the picture on the dashboard.'
  );
  perform pg_temp.file('crew-portfolio', strangers_photo, '1 day');
  update auth.users
  set raw_user_meta_data = raw_user_meta_data
    || jsonb_build_object('avatar_path', strangers_photo)
  where id = pg_temp.kept('leaving');
  perform pg_temp.expect(
    public.bluedeck_export_account(pg_temp.kept('leaving'))
      #> '{account,photo}' = 'null'::jsonb,
    'A copy holds a picture of somebody else.'
  );
  update auth.users
  set raw_user_meta_data = raw_user_meta_data - 'avatar_path'
  where id = pg_temp.kept('leaving');
  -- What a captain copied from the passports of the crew stays out.
  perform pg_temp.expect(
    public.bluedeck_export_account(pg_temp.kept('captain'))::text
        not like '%P-1234567%'
      and public.bluedeck_export_account(gen_random_uuid()) is null,
    'A copy holds what belongs to somebody else.'
  );
end;
$export$;

do $deletion$
declare
  person uuid := pg_temp.kept('leaving');
  result jsonb;
  remaining text;
begin
  perform pg_temp.expect(
    public.bluedeck_delete_account(gen_random_uuid())
      = '{"ok": false, "reason": "not_found"}'::jsonb,
    'Deleting an unknown account does not say so.'
  );
  update auth.users
  set raw_app_meta_data = '{"bluedeck_admin": true}'::jsonb
  where id = person;
  perform pg_temp.expect(
    public.bluedeck_delete_account(person)
      = '{"ok": false, "reason": "administrator"}'::jsonb,
    'The administrator can delete the own account.'
  );
  update auth.users
  set raw_app_meta_data = '{"bluedeck_admin": false}'::jsonb
  where id = person;

  result := public.bluedeck_delete_account(person);
  perform pg_temp.expect(
    result = '{"ok": true, "files": 6}'::jsonb,
    'Deleting an account answers ' || result::text
  );

  remaining := pg_temp.traces(array[
    person::text,
    pg_temp.kept('profile')::text,
    pg_temp.kept('own_yacht')::text,
    pg_temp.kept('own_post')::text,
    pg_temp.address(person),
    current_setting('leaving.crew_id'),
    'Weggang',
    'P-1234567'
  ]);
  -- What may stay are numbers that lead nowhere: of the yacht in the list of
  -- used task numbers, of the job post behind its listing number, and of the
  -- member in the application somebody else sent for both.
  perform pg_temp.expect(
    remaining = 'private.bluedeck_checklist_item_tombstones (1) '
      || 'private.job_listing_number_slots (1) '
      || 'public.job_application_team_members (1) ',
    'A deleted account is still named in: ' || remaining
  );
  perform pg_temp.expect(
    (
      select member_name_snapshot = 'Deleted account'
        and member_public_crew_id_snapshot = ''
        and candidate_snapshot = '{}'::jsonb
        and media_snapshot = '{}'::jsonb
        and purged_at is not null
        and crew_profile_id is null
      from public.job_application_team_members
      where member_user_id = person
    ),
    'A shared application still describes the deleted member.'
  );
  perform pg_temp.expect(
    exists (
      select 1 from public.job_applications
      where job_post_id = pg_temp.kept('second_post')
        and applicant_user_id = pg_temp.kept('partner')
    )
      and not exists (
        select 1 from public.job_applications
        where job_post_id in (
          pg_temp.kept('own_post'), pg_temp.kept('other_post')
        )
      )
      and exists (
        select 1
        from public.yacht_checklist_items as item
        where item.checklist_id = pg_temp.kept('checklist')
          and item.completed
          and item.completed_at is not null
          and item.completed_by is null
      )
      and (
        select assigned_to is null from public.yacht_checklists
        where id = pg_temp.kept('checklist')
      )
      and (
        select draft -> 'crew' = '[]'::jsonb from public.yacht_imo_crew_lists
        where yacht_id = pg_temp.kept('other_yacht')
      ),
    'What belongs to other people did not stay as it should.'
  );
  perform pg_temp.expect(
    (
      select count(*) = 6
      from private.bluedeck_storage_deletion_queue as entry
      where entry.object_name like person || '/%'
        or entry.object_name like pg_temp.kept('profile') || '/%'
        or entry.object_name like pg_temp.kept('own_yacht') || '/%'
    )
      and exists (
        select 1 from private.bluedeck_deleted_accounts where user_id = person
      )
      and public.bluedeck_delete_account(person) ->> 'reason' = 'not_found',
    'The files of a deleted account are not on their way out.'
  );
  -- The partner can apply again and leave as well.
  result := public.bluedeck_delete_account(pg_temp.kept('partner'));
  perform pg_temp.expect(
    result ->> 'ok' = 'true'
      and not exists (
        select 1 from public.job_applications
        where applicant_user_id = pg_temp.kept('partner')
      ),
    'The partner of a deleted member cannot leave.'
  );
end;
$deletion$;

do $unused_files$
declare
  person uuid := pg_temp.account('crew', 'Tidy Crew');
  profile uuid := pg_temp.profile_of(person);
  removed uuid := pg_temp.account('crew', 'Removed By Hand');
  captain uuid := pg_temp.kept('captain');
  yacht uuid := pg_temp.kept('other_yacht');
  sent_application uuid;
  yacht_photo_path text := captain || '/' || yacht || '/' || gen_random_uuid() || '.jpg';
  used uuid[];
  left_over uuid[];
  queued uuid[];
  kept uuid;
begin
  used := array[
    pg_temp.file('crew-portfolio', profile || '/portrait.jpg', '90 days'),
    pg_temp.file('crew-portfolio', profile || '/gallery.jpg', '90 days'),
    pg_temp.file('crew-portfolio', profile || '/work.jpg', '90 days'),
    pg_temp.file('crew-portfolio', person || '/dashboard-2.jpg', '90 days'),
    pg_temp.file('crew-documents', profile || '/stcw.pdf', '5 days'),
    pg_temp.file('documents', yacht || '/register.pdf', '5 days'),
    pg_temp.file('yacht-photos', yacht_photo_path, '90 days'),
    -- Not unused for long enough, or older than what a form can leave behind.
    pg_temp.file('crew-portfolio', profile || '/just-now.jpg', '1 hour'),
    pg_temp.file('crew-documents', profile || '/early.pdf', '200 days')
  ];
  left_over := array[
    pg_temp.file('crew-portfolio', profile || '/replaced.jpg', '90 days'),
    pg_temp.file('crew-portfolio', person || '/dashboard-1.jpg', '3 days'),
    pg_temp.file('crew-portfolio', removed || '/gone.jpg', '3 days'),
    pg_temp.file('crew-documents', profile || '/unsaved.pdf', '3 days'),
    pg_temp.file('documents', yacht || '/unsaved.pdf', '3 days'),
    pg_temp.file('yacht-photos', captain || '/' || yacht || '/b.jpg', '3 days')
  ];
  delete from auth.users where id = removed;
  kept := pg_temp.file('crew-portfolio', profile || '/old.jpg', '90 days');
  insert into private.bluedeck_files_kept_for_review (storage_object_id)
  values (kept);

  update public.crew_profiles
  set profile_photo_url = profile || '/portrait.jpg'
  where id = profile;
  insert into public.crew_portfolio_photos (crew_profile_id, title, image_url)
  values (profile, 'Gallery', profile || '/gallery.jpg');
  insert into public.crew_experiences (crew_profile_id, yacht_name, photo_url)
  values (profile, 'M/Y Work', profile || '/work.jpg');
  insert into public.crew_documents (crew_profile_id, document_name, file_url)
  values (profile, 'STCW', profile || '/stcw.pdf');
  insert into public.yacht_documents (yacht_id, title, category, file_url)
  values (yacht, 'Register', 'Registration', yacht || '/register.pdf');
  update public.yachts
  set photo_path = yacht_photo_path
  where id = yacht;
  update auth.users
  set raw_user_meta_data = raw_user_meta_data || jsonb_build_object(
    'avatar_path', person || '/dashboard-2.jpg',
    'avatar_cleanup_paths', person || '/dashboard-1.jpg'
  )
  where id = person;

  perform private.bluedeck_queue_unused_files(1000);
  select array_agg(storage_object_id)
  into queued
  from private.bluedeck_storage_deletion_queue
  where reason = 'unused_file'
    and storage_object_id = any (used || left_over || kept);
  perform pg_temp.expect(
    queued @> left_over and left_over @> queued,
    'The wrong files are taken for unused: ' || (
      select string_agg(name, ', ') from storage.objects where id = any (queued)
    )
  );

  -- An employer still sees the photo that came with an application.
  delete from private.bluedeck_storage_deletion_queue
  where storage_object_id = any (left_over);
  select id
  into sent_application
  from public.bluedeck_submit_job_application_v2(
    pg_temp.kept('other_post'), person, '', false
  );
  delete from public.crew_portfolio_photos where crew_profile_id = profile;
  update public.crew_profiles set profile_photo_url = null where id = profile;
  perform pg_temp.expect(
    private.bluedeck_portfolio_file_is_used(profile || '/portrait.jpg'),
    'A photo in an open application counts as unused.'
  );
  update public.job_application_snapshots
  set candidate_snapshot = '{}'::jsonb,
      media_snapshot = '{}'::jsonb,
      purged_at = now()
  where application_id = sent_application;
  update public.job_application_team_members
  set candidate_snapshot = '{}'::jsonb,
      media_snapshot = '{}'::jsonb,
      purged_at = now()
  where application_id = sent_application;
  perform pg_temp.expect(
    not private.bluedeck_portfolio_file_is_used(profile || '/portrait.jpg')
      and not private.bluedeck_portfolio_file_is_used('not-a-folder/x.jpg'),
    'A photo that nothing shows any more counts as used.'
  );
end;
$unused_files$;

do $retention$
declare
  checklist uuid := pg_temp.kept('checklist');
  refused boolean := false;
begin
  insert into public.contact_messages (
    name, email, topic, message, language, created_at, updated_at
  )
  values
    ('Old', 'old@example.invalid', 'general', 'Old', 'en',
      now() - interval '25 months', now() - interval '25 months'),
    ('New', 'new@example.invalid', 'general', 'New', 'en', now(), now());
  update private.bluedeck_deleted_accounts
  set deleted_at = now() - interval '91 days'
  where user_id = pg_temp.kept('leaving');
  perform private.bluedeck_run_retention_database_phase();
  perform pg_temp.expect(
    (
      select array_agg(name) = array['New'] from public.contact_messages
      where email in ('old@example.invalid', 'new@example.invalid')
    )
      and not exists (
        select 1 from private.bluedeck_deleted_accounts
        where user_id = pg_temp.kept('leaving')
      )
      and exists (
        select 1 from private.bluedeck_deleted_accounts
        where user_id = pg_temp.kept('partner')
      ),
    'The nightly job does not end what has to end.'
  );

  begin
    update public.yacht_checklist_items
    set completed_by = 'someone@example.invalid'
    where checklist_id = checklist;
  exception when check_violation then
    refused := true;
  end;
  perform pg_temp.expect(
    refused, 'A task can name the person by e-mail address again.'
  );
end;
$retention$;

rollback;
