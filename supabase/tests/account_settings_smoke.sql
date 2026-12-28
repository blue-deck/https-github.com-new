-- Transactional check of the account settings: sign-in address, name, account
-- type, photos on the profile, and invitations that outlive a new address.
-- Isolated accounts and rows are rolled back at the end.

begin;

create function pg_temp.expect(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then
    raise exception '%', p_message;
  end if;
end;
$$;

create function pg_temp.address(p_person uuid) returns text
language sql as $$
  select 'account-' || p_person || '@example.invalid';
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
    '', now(), '{"bluedeck_admin": false}'::jsonb,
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

create function pg_temp.yacht(p_owner uuid) returns uuid
language sql as $$
  insert into public.yachts (name, owner_id)
  values ('Settings Yacht', p_owner)
  returning id;
$$;

create function pg_temp.post(p_owner uuid) returns uuid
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
    3000, 'EUR', 'month', 'published'
  )
  returning id;
$$;

create function pg_temp.stored_photo(p_folder uuid) returns text
language plpgsql as $$
declare
  photo_path text := p_folder || '/' || gen_random_uuid() || '.jpg';
begin
  insert into storage.objects (bucket_id, name, metadata)
  values ('crew-portfolio', photo_path, '{"size": 0}'::jsonb);
  return photo_path;
end;
$$;

create function pg_temp.shown(p_profile uuid) returns uuid[]
language sql as $$
  select array_agg(id order by sort_order)
  from public.crew_portfolio_photos
  where crew_profile_id = p_profile and show_on_profile;
$$;

do $grants$
declare
  callable text;
begin
  foreach callable in array array[
    'public.bluedeck_open_account(uuid)',
    'public.bluedeck_account_settings(uuid)',
    'public.bluedeck_change_account_name(uuid,text)',
    'public.bluedeck_change_account_role(uuid,text,text)',
    'public.bluedeck_add_crew_photo(uuid,text)',
    'public.bluedeck_arrange_crew_photo(uuid,uuid,text)',
    'public.bluedeck_accept_crew_invitation(text,uuid,text)',
    'public.bluedeck_decline_crew_invitation(text,uuid)',
    'public.bluedeck_public_crew_media_manifest(uuid[],boolean)'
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
    'private.bluedeck_account_overview(uuid)',
    'private.bluedeck_account_ties(uuid)',
    'private.bluedeck_lock_photo_owner(uuid)',
    'private.bluedeck_follow_login_email()',
    'private.bluedeck_guard_profile_photos()',
    'private.bluedeck_job_application_media_snapshot(public.job_applications)',
    'public.bluedeck_accept_crew_invitation_core(text,uuid,text)'
  ]
  loop
    perform pg_temp.expect(
      not has_function_privilege('service_role', callable, 'execute')
        and not has_function_privilege('authenticated', callable, 'execute')
        and not has_function_privilege('anon', callable, 'execute'),
      callable || ' can be called directly.'
    );
  end loop;
end;
$grants$;

do $login_address$
declare
  same_id uuid := pg_temp.account('crew', 'Same Address');
  other_id uuid := pg_temp.account('crew', 'Other Address');
begin
  update public.crew_profiles
  set email = 'cv@example.invalid'
  where user_id = other_id;

  update auth.users
  set email = 'NEW-' || id || '@example.invalid'
  where id in (same_id, other_id);

  perform pg_temp.expect(
    (select email from public.profiles where id = same_id)
        = 'new-' || same_id || '@example.invalid'
      and (select email from public.crew_profiles where user_id = same_id)
        = 'new-' || same_id || '@example.invalid',
    'A new sign-in address did not reach the profile.'
  );
  perform pg_temp.expect(
    (select email from public.profiles where id = other_id)
        = 'new-' || other_id || '@example.invalid'
      and (select email from public.crew_profiles where user_id = other_id)
        = 'cv@example.invalid',
    'The contact address chosen for the CV was overwritten.'
  );

  -- Somebody else may give the same contact address.
  update public.crew_profiles
  set email = 'cv@example.invalid'
  where user_id = same_id;
end;
$login_address$;

do $records$
declare
  person_id uuid := gen_random_uuid();
  overview jsonb;
  last_change timestamptz;
begin
  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values (
    person_id, 'authenticated', 'authenticated', pg_temp.address(person_id),
    '', now(), '{"role": "captain", "position": "Relief Captain"}'::jsonb,
    '{"full_name": "  Older Account "}'::jsonb, now(), now()
  );
  delete from public.crew_profiles where user_id = person_id;
  delete from public.marketplace_entitlements where user_id = person_id;
  delete from public.profiles where id = person_id;

  overview := public.bluedeck_open_account(person_id);
  perform pg_temp.expect(
    overview = jsonb_build_object(
      'role', 'captain', 'position', 'Relief Captain',
      'canPublishJobs', true, 'complete', true,
      'profileHidden', false, 'blocksPeople', false,
      'name', 'Older Account', 'photo', ''
    ) || (
      select jsonb_build_object('crewId', public_crew_id, 'profileId', id)
      from public.crew_profiles
      where user_id = person_id
    ),
    'An older account was not completed: ' || overview::text
  );
  perform pg_temp.expect(
    (select full_name || '/' || role || '/' || email from public.profiles where id = person_id)
        = 'Older Account/captain/' || pg_temp.address(person_id)
      and (select full_name || '/' || current_positions[1] from public.crew_profiles where user_id = person_id)
        = 'Older Account/Relief Captain',
    'The records of an older account are not complete.'
  );

  update public.crew_profiles
  set current_position = 'Fleet Captain', current_positions = array['Fleet Captain']
  where user_id = person_id;
  select updated_at into last_change from public.crew_profiles where user_id = person_id;
  overview := public.bluedeck_open_account(person_id);
  perform pg_temp.expect(
    overview ->> 'position' = 'Fleet Captain'
      and (select updated_at from public.crew_profiles where user_id = person_id) = last_change,
    'Opening an account changed a finished profile.'
  );

  update public.marketplace_entitlements
  set posting_status = 'suspended', suspension_reason = 'Check'
  where user_id = person_id;
  perform pg_temp.expect(
    (public.bluedeck_open_account(person_id) ->> 'canPublishJobs')::boolean is false,
    'A paused account may publish.'
  );
  perform pg_temp.expect(
    public.bluedeck_open_account(gen_random_uuid()) is null,
    'An unknown account was opened.'
  );
end;
$records$;

do $names$
declare
  person_id uuid := pg_temp.account('crew', 'Earlier Name');
begin
  perform pg_temp.expect(
    public.bluedeck_change_account_name(person_id, '  Şule Işık '),
    'A name could not be changed.'
  );
  perform pg_temp.expect(
    (select raw_user_meta_data ->> 'full_name' from auth.users where id = person_id) = 'Şule Işık'
      and (select full_name from public.profiles where id = person_id) = 'Şule Işık'
      and (select full_name from public.crew_profiles where user_id = person_id) = 'Şule Işık'
      and public.bluedeck_account_settings(person_id) ->> 'name' = 'Şule Işık',
    'A new name did not reach every record.'
  );
  perform pg_temp.expect(
    not public.bluedeck_change_account_name(person_id, ' A ')
      and not public.bluedeck_change_account_name(person_id, repeat('a', 121))
      and not public.bluedeck_change_account_name(person_id, null)
      and not public.bluedeck_change_account_name(gen_random_uuid(), 'Nobody Here'),
    'An unusable name was accepted.'
  );
  perform pg_temp.expect(
    (select full_name from public.profiles where id = person_id) = 'Şule Işık',
    'A refused name was saved.'
  );
end;
$names$;

do $types$
declare
  person_id uuid := pg_temp.account('crew', 'Changing Member');
  captain_id uuid := pg_temp.account('captain', 'Busy Captain');
  partner_id uuid := pg_temp.account('crew', 'Partner');
  yacht_id uuid;
  post_id uuid;
  answer jsonb;
begin
  -- Crew becomes captain: everywhere at once.
  answer := public.bluedeck_change_account_role(person_id, 'captain', 'Captain');
  perform pg_temp.expect(
    answer = '{"ok": true, "role": "captain", "position": "Captain"}'::jsonb,
    'Crew could not become captain: ' || answer::text
  );
  perform pg_temp.expect(
    (select role from public.profiles where id = person_id) = 'captain'
      and (select account_role from public.marketplace_entitlements where user_id = person_id) = 'captain'
      and (select current_position || current_positions::text from public.crew_profiles where user_id = person_id)
        = 'Captain{Captain}'
      and (
        select raw_app_meta_data
        from auth.users
        where id = person_id
      ) @> '{"role": "captain", "position": "Captain", "bluedeck_account_role": "captain", "bluedeck_signup_position": "Captain", "bluedeck_admin": false}'::jsonb,
    'The new account type is not the same everywhere.'
  );
  perform pg_temp.expect(
    public.bluedeck_resolve_account_role(person_id) = 'captain'
      and (public.bluedeck_open_account(person_id) ->> 'canPublishJobs')::boolean,
    'A new captain cannot publish.'
  );

  -- A yacht or an open job post must not be left behind.
  yacht_id := pg_temp.yacht(captain_id);
  answer := public.bluedeck_change_account_role(captain_id, 'crew', 'Bosun');
  perform pg_temp.expect(
    answer ->> 'reason' = 'open_work' and (answer -> 'ties' ->> 'yachts')::integer = 1,
    'A captain with a yacht became crew: ' || answer::text
  );
  delete from public.yachts where id = yacht_id;
  post_id := pg_temp.post(captain_id);
  answer := public.bluedeck_change_account_role(captain_id, 'crew', 'Bosun');
  perform pg_temp.expect(
    answer ->> 'reason' = 'open_work' and (answer -> 'ties' ->> 'openJobPosts')::integer = 1
      and (select status from public.job_posts where id = post_id) = 'published'
      and (select role from public.profiles where id = captain_id) = 'captain',
    'A captain with an open job post became crew: ' || answer::text
  );
  -- To another account that runs yachts it is no obstacle.
  answer := public.bluedeck_change_account_role(captain_id, 'management', 'Yacht Manager');
  perform pg_temp.expect(
    (answer ->> 'ok')::boolean
      and (select status from public.job_posts where id = post_id) = 'published',
    'A captain could not become yacht management: ' || answer::text
  );
  answer := public.bluedeck_change_account_role(captain_id, 'captain', 'Captain');
  perform pg_temp.expect(
    (answer ->> 'ok')::boolean,
    'Yacht management could not become captain: ' || answer::text
  );

  -- Somebody on board, with an open application or in a team stays crew.
  yacht_id := pg_temp.yacht(captain_id);
  insert into public.yacht_crew_memberships (yacht_id, crew_profile_id, position, department, status)
  values (yacht_id, pg_temp.profile_of(person_id), 'Captain', 'Command', 'active');
  perform pg_temp.expect(
    public.bluedeck_change_account_role(person_id, 'owner', 'Owner') -> 'ties' ->> 'yachtsOnBoard' = '1',
    'Somebody on board became an owner.'
  );
  update public.yacht_crew_memberships
  set status = 'inactive'
  where crew_profile_id = pg_temp.profile_of(person_id);

  insert into public.crew_team_relationships (requester_user_id, recipient_user_id, status, accepted_at)
  values (partner_id, person_id, 'accepted', now());
  perform pg_temp.expect(
    public.bluedeck_change_account_role(person_id, 'owner', 'Owner') -> 'ties' ->> 'teamLinks' = '1',
    'Somebody in a team became an owner.'
  );
  delete from public.crew_team_relationships where recipient_user_id = person_id;
  insert into public.crew_team_relationships (requester_user_id, recipient_user_id, status)
  values (partner_id, person_id, 'pending');

  update public.marketplace_entitlements
  set posting_status = 'suspended', suspension_reason = 'Check'
  where user_id = person_id;
  answer := public.bluedeck_change_account_role(person_id, ' Owner ', ' Owner ');
  perform pg_temp.expect(
    (answer ->> 'ok')::boolean
      and (select posting_status from public.marketplace_entitlements where user_id = person_id) = 'suspended'
      and not exists (
        select 1 from public.crew_team_relationships where recipient_user_id = person_id
      ),
    'A paused member could not become an owner, or was released: ' || answer::text
  );

  -- An owner who was on board long ago can still change to management.
  update public.yacht_crew_memberships
  set status = 'active'
  where crew_profile_id = pg_temp.profile_of(person_id);
  perform pg_temp.expect(
    (public.bluedeck_change_account_role(person_id, 'management', 'Yacht Manager') ->> 'ok')::boolean,
    'An owner could not become yacht management.'
  );

  perform pg_temp.expect(
    public.bluedeck_change_account_role(person_id, 'admin', 'Captain') ->> 'reason' = 'invalid'
      and public.bluedeck_change_account_role(person_id, 'captain', ' ') ->> 'reason' = 'invalid'
      and public.bluedeck_change_account_role(person_id, null, 'Captain') ->> 'reason' = 'invalid'
      and public.bluedeck_change_account_role(gen_random_uuid(), 'captain', 'Captain') ->> 'reason' = 'not_found',
    'An impossible change was not refused.'
  );
end;
$types$;

do $photos$
declare
  person_id uuid := pg_temp.account('crew', 'Photo Crew');
  stranger_id uuid := pg_temp.account('crew', 'Other Crew');
  owner_id uuid := pg_temp.account('owner', 'Yacht Owner');
  profile_id uuid := pg_temp.profile_of(person_id);
  photo_paths text[] := '{}';
  photo_ids uuid[] := '{}';
  answer jsonb;
  gallery jsonb;
begin
  for number in 1..5 loop
    photo_paths := photo_paths || pg_temp.stored_photo(
      case when number = 2 then person_id else profile_id end
    );
    answer := public.bluedeck_add_crew_photo(person_id, photo_paths[number]);
    perform pg_temp.expect((answer ->> 'ok')::boolean, 'A photo was not added: ' || answer::text);
    photo_ids := photo_ids || (answer ->> 'id')::uuid;
  end loop;
  perform pg_temp.expect(
    pg_temp.shown(profile_id) = photo_ids[1:4],
    'The first four photos are not on the profile, in that order.'
  );
  answer := public.bluedeck_add_crew_photo(person_id, photo_paths[5]);
  perform pg_temp.expect(
    (answer ->> 'id')::uuid = photo_ids[5]
      and (select count(*) from public.crew_portfolio_photos where crew_profile_id = profile_id) = 5,
    'The same photo was added twice.'
  );
  perform pg_temp.expect(
    public.bluedeck_add_crew_photo(person_id, pg_temp.stored_photo(pg_temp.profile_of(stranger_id))) ->> 'reason' = 'invalid'
      and public.bluedeck_add_crew_photo(person_id, profile_id || '/lost.jpg') ->> 'reason' = 'invalid'
      and public.bluedeck_add_crew_photo(person_id, null) ->> 'reason' = 'invalid'
      and public.bluedeck_add_crew_photo(owner_id, pg_temp.stored_photo(owner_id)) ->> 'reason' = 'not_found',
    'A photo without a file of its own was accepted.'
  );

  perform pg_temp.expect(
    public.bluedeck_arrange_crew_photo(person_id, photo_ids[5], 'show') ->> 'reason' = 'full',
    'A fifth photo went on the profile.'
  );
  perform public.bluedeck_arrange_crew_photo(person_id, photo_ids[2], 'hide');
  answer := public.bluedeck_arrange_crew_photo(person_id, photo_ids[5], 'show');
  perform pg_temp.expect(
    (answer ->> 'ok')::boolean
      and pg_temp.shown(profile_id) = array[photo_ids[1], photo_ids[3], photo_ids[4], photo_ids[5]],
    'A photo did not join the profile behind the others.'
  );
  perform public.bluedeck_arrange_crew_photo(person_id, photo_ids[5], 'first');
  answer := public.bluedeck_arrange_crew_photo(person_id, photo_ids[5], 'show');
  perform pg_temp.expect(
    (answer ->> 'ok')::boolean
      and pg_temp.shown(profile_id) = array[photo_ids[5], photo_ids[1], photo_ids[3], photo_ids[4]],
    'A photo did not become the first one.'
  );
  perform pg_temp.expect(
    public.bluedeck_arrange_crew_photo(stranger_id, photo_ids[5], 'hide') ->> 'reason' = 'not_found'
      and public.bluedeck_arrange_crew_photo(owner_id, photo_ids[5], 'hide') ->> 'reason' = 'not_found'
      and public.bluedeck_arrange_crew_photo(person_id, photo_ids[5], 'delete') ->> 'reason' = 'invalid'
      and public.bluedeck_arrange_crew_photo(person_id, photo_ids[5], null) ->> 'reason' = 'invalid',
    'Somebody changed a photo that is not theirs.'
  );

  begin
    update public.crew_portfolio_photos set show_on_profile = true where id = photo_ids[2];
    raise exception 'The database keeps more than four photos on a profile.';
  exception
    when program_limit_exceeded then null;
  end;

  -- What an employer sees follows the same choice.
  select manifest.gallery into gallery
  from public.bluedeck_public_crew_media_manifest(array[profile_id], true) as manifest;
  perform pg_temp.expect(
    gallery = jsonb_build_array(
      jsonb_build_object('id', photo_ids[5], 'image_url', photo_paths[5]),
      jsonb_build_object('id', photo_ids[1], 'image_url', photo_paths[1]),
      jsonb_build_object('id', photo_ids[3], 'image_url', photo_paths[3]),
      jsonb_build_object('id', photo_ids[4], 'image_url', photo_paths[4])
    ),
    'The public profile shows other photos: ' || gallery::text
  );
  gallery := private.bluedeck_job_application_media_snapshot(
    jsonb_populate_record(
      null::public.job_applications,
      jsonb_build_object('crew_profile_id', profile_id, 'applicant_user_id', person_id)
    )
  ) -> 'gallery';
  perform pg_temp.expect(
    gallery = jsonb_build_array(
      jsonb_build_object('image_url', photo_paths[5]),
      jsonb_build_object('image_url', photo_paths[1]),
      jsonb_build_object('image_url', photo_paths[3]),
      jsonb_build_object('image_url', photo_paths[4])
    ),
    'The copy for an application shows other photos: ' || gallery::text
  );
end;
$photos$;

do $invitations$
declare
  captain_id uuid := pg_temp.account('captain', 'Inviting Captain');
  invited_id uuid := pg_temp.account('crew', 'Invited Crew');
  later_id uuid;
  yacht_ids uuid[] := '{}';
  tokens text[] := '{}';
  answer jsonb;
  previous_address text := pg_temp.address(invited_id);
begin
  for number in 1..2 loop
    yacht_ids := yacht_ids || pg_temp.yacht(captain_id);
    insert into public.employer_access (user_id, yacht_id, requested_role, status, request_note)
    values (captain_id, yacht_ids[number], 'captain', 'pending', '')
    on conflict (user_id, yacht_id) do nothing;
    update public.employer_access
    set status = 'verified', review_note = '', reviewed_by = captain_id
    where yacht_id = yacht_ids[number];
    tokens := tokens || gen_random_uuid()::text;
    answer := public.bluedeck_issue_crew_invitation(
      captain_id, yacht_ids[number], null, previous_address, 'Deckhand', 'Deck',
      tokens[number], 'https://www.bluedeck.app/invitations/' || tokens[number]
    );
    perform pg_temp.expect(answer ->> 'id' is not null, 'The invitation was not sent: ' || answer::text);
  end loop;

  update auth.users set email = 'moved-' || id || '@example.invalid' where id = invited_id;

  -- Somebody who takes over the old address later is not the invited person.
  later_id := pg_temp.account('crew', 'Later Member');
  update auth.users set email = previous_address where id = later_id;
  perform pg_temp.expect(
    public.bluedeck_accept_crew_invitation(tokens[1], later_id, null) ->> 'reason' = 'forbidden'
      and public.bluedeck_decline_crew_invitation(tokens[2], later_id) ->> 'reason' = 'forbidden',
    'A later owner of the address answered the invitation.'
  );

  answer := public.bluedeck_accept_crew_invitation(tokens[1], invited_id, null);
  perform pg_temp.expect(
    (answer ->> 'ok')::boolean
      and exists (
        select 1
        from public.yacht_crew_memberships
        where yacht_id = yacht_ids[1]
          and crew_profile_id = pg_temp.profile_of(invited_id)
          and status = 'active'
      ),
    'The invited person could not accept after changing the address: ' || answer::text
  );
  answer := public.bluedeck_decline_crew_invitation(tokens[2], invited_id);
  perform pg_temp.expect(
    (answer ->> 'ok')::boolean,
    'The invited person could not decline after changing the address: ' || answer::text
  );
end;
$invitations$;

rollback;
