-- Transactional check of messages, blocks, reports and the administrator's
-- decisions. Isolated accounts and rows are rolled back at the end.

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

-- The error of a command, or 'accepted'.
create function pg_temp.refusal(p_command text) returns text
language plpgsql as $$
begin
  execute p_command;
  return 'accepted';
exception when others then
  return sqlstate;
end;
$$;

create function pg_temp.keep(p_name text, p_value uuid) returns uuid
language sql as $$
  select set_config('safety.' || p_name, p_value::text, true)::uuid;
$$;

create function pg_temp.kept(p_name text) returns uuid
language sql as $$
  select current_setting('safety.' || p_name)::uuid;
$$;

create function pg_temp.address(p_person uuid) returns text
language sql as $$
  select 'safety-' || p_person || '@example.invalid';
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

create function pg_temp.post(
  p_owner uuid,
  p_status text default 'published',
  p_text text default 'A role that exists only inside this transaction, to check who can reach whom.'
)
returns uuid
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
    p_text, 3000, 'EUR', 'month', p_status, 'any'
  )
  returning id;
$$;

create function pg_temp.apply(p_person uuid, p_post uuid) returns uuid
language sql as $$
  select id
  from public.bluedeck_submit_job_application_v2(p_post, p_person, 'Hello', false);
$$;

create function pg_temp.invite(
  p_captain uuid, p_yacht uuid, p_crew_id text, p_email text default ''
)
returns uuid
language plpgsql as $$
declare
  code uuid := gen_random_uuid();
begin
  perform public.bluedeck_issue_crew_invitation(
    p_captain, p_yacht, p_crew_id, p_email, 'Deckhand', 'Deck', code::text,
    'https://www.bluedeck.app/invitations/' || code
  );
  return code;
end;
$$;

create function pg_temp.board(p_yacht uuid, p_person uuid) returns uuid
language sql as $$
  insert into public.yacht_crew_memberships (
    yacht_id, crew_profile_id, position, department, status
  )
  values (p_yacht, pg_temp.profile_of(p_person), 'Deckhand', 'Deck', 'active')
  returning id;
$$;

-- What a member hears when sending a text: the reason, or 'sent'.
create function pg_temp.say(
  p_person uuid, p_conversation uuid, p_text text, p_key uuid default null
)
returns text
language sql as $$
  select coalesce(answer ->> 'reason', 'sent')
  from public.bluedeck_send_message(
    p_person, p_conversation, p_text, coalesce(p_key, gen_random_uuid())
  ) as answer;
$$;

create function pg_temp.status_of(p_application uuid) returns text
language sql as $$
  select status from public.job_applications where id = p_application;
$$;

create function pg_temp.on_board(p_yacht uuid, p_person uuid) returns text
language sql as $$
  select status from public.yacht_crew_memberships
  where yacht_id = p_yacht and crew_profile_id = pg_temp.profile_of(p_person);
$$;

do $rights$
declare
  callable text;
  hidden text;
begin
  foreach callable in array array[
    'public.bluedeck_is_name_refused(text)',
    'public.bluedeck_block_member(uuid,text,text,uuid)',
    'public.bluedeck_unblock_member(uuid,uuid)',
    'public.bluedeck_list_blocks(uuid)',
    'public.bluedeck_find_block(uuid,text,text,uuid)',
    'public.bluedeck_member_is_out_of_reach(uuid,uuid)',
    'public.bluedeck_people_to_hide(uuid)',
    'public.bluedeck_open_conversation(uuid,text,text,uuid)',
    'public.bluedeck_send_message(uuid,uuid,text,uuid)',
    'public.bluedeck_list_conversations(uuid,integer)',
    'public.bluedeck_read_conversation(uuid,uuid,bigint,integer)',
    'public.bluedeck_mark_conversation_read(uuid,uuid,bigint)',
    'public.bluedeck_clear_conversation(uuid,uuid)',
    'public.bluedeck_count_unread_conversations(uuid)',
    'public.bluedeck_report_member(uuid,text,text,uuid,text,text)',
    'public.bluedeck_count_open_reports()',
    'public.bluedeck_list_reports_for_admin(uuid,text,integer)',
    'public.bluedeck_decide_report(uuid,uuid,text,text)',
    'public.bluedeck_profile_is_hidden(uuid)',
    'public.bluedeck_account_is_suspended(text,text)',
    'public.bluedeck_export_account(uuid)',
    'public.bluedeck_can_apply_to_job(uuid,uuid)',
    'public.bluedeck_public_crew_page(timestamptz,uuid,integer)'
  ]
  loop
    perform pg_temp.expect(
      has_function_privilege('service_role', callable, 'execute')
        and not has_function_privilege('authenticated', callable, 'execute')
        and not has_function_privilege('anon', callable, 'execute'),
      callable || ' has the wrong callers.'
    );
  end loop;

  for callable in
    select procedure.oid::regprocedure::text
    from pg_proc as procedure
    where procedure.pronamespace = 'private'::regnamespace
      and procedure.proname in (
        'bluedeck_is_objectionable', 'bluedeck_refuse_objectionable_text',
        'bluedeck_person_name', 'bluedeck_are_apart',
        'bluedeck_is_out_of_reach', 'bluedeck_is_behind_block',
        'bluedeck_person_behind', 'bluedeck_refuse_blocked_pair',
        'bluedeck_guard_application_blocks',
        'bluedeck_guard_invitation_blocks', 'bluedeck_guard_team_blocks',
        'bluedeck_conversation_state', 'bluedeck_current_opening',
        'bluedeck_conversation_occasion',
        'bluedeck_reported_content', 'bluedeck_mark_removed_job_post',
        'bluedeck_forget_conversations_of_account',
        'bluedeck_export_account_records',
        'bluedeck_purge_conversations_and_reports',
        'bluedeck_purge_yacht_and_account_records',
        'bluedeck_run_retention_database_phase'
      )
  loop
    perform pg_temp.expect(
      not has_function_privilege('service_role', callable, 'execute')
        and not has_function_privilege('authenticated', callable, 'execute')
        and not has_function_privilege('anon', callable, 'execute'),
      callable || ' can be called directly.'
    );
  end loop;

  foreach hidden in array array[
    'private.bluedeck_member_blocks', 'private.bluedeck_conversations',
    'private.bluedeck_conversation_members', 'private.bluedeck_messages',
    'private.bluedeck_conversation_openings', 'private.bluedeck_known_employers',
    'private.bluedeck_reports', 'private.bluedeck_hidden_profiles'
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
  -- A misspelt column would leave a text unchecked without a word.
  perform pg_temp.expect(
    (
      select count(*) = 10
        and bool_and(not exists (
          select 1
          from unnest(string_to_array(
            rtrim(encode(trigger.tgargs, 'escape'), '\000'), '\000'
          )) as field
          where not exists (
            select 1
            from pg_attribute as attribute
            where attribute.attrelid = trigger.tgrelid
              and attribute.attname = field
              and not attribute.attisdropped
          )
        ))
      from pg_trigger as trigger
      where trigger.tgfoid =
        'private.bluedeck_refuse_objectionable_text()'::regprocedure
    ),
    'A check for refused words looks at a column that does not exist.'
  );
end;
$rights$;

do $words$
declare
  phrase text;
begin
  foreach phrase in array array[
    'Orospu çocuğu', 'SİKTİR GİT', 'siktirgit!', 'amına koyayım',
    'AMINA KOYAYIM', 'amina koyim', 'amk', 'Pezevenkler', 'götverenler',
    'Fahişe', 'PİÇLER', 'puştluk', 'yarrağım', 'no fucking way', 'Motherfucker',
    'you bitch.', 'PORNOGRAPHY', 'porno film', 'nigger', '["ok", "whore"]',
    'S' || 'i' || chr(775) || 'ktir', 'ibne', 'İbne', 'İBNELER', 'kaltak',
    'NE DİYORSUN AMK', 'SEN KALTAK', 'Ibne Karim, seni kaltak'
  ]
  loop
    perform pg_temp.expect(
      private.bluedeck_is_objectionable(phrase), 'Not refused: ' || phrase
    );
  end loop;
  -- Harmless words, places and names that look alike.
  foreach phrase in array array[
    '', 'Halat sıkıştırma', 'HALAT SIKIŞTIRMA', 'Bakım aralığı sıktır',
    'Program sıkışık', 'Amina Kodjo', 'Amina Koné', 'Pornchai Srisai',
    'Siriporn', 'Marko Fuckar', 'Marko Fučkar', 'Yük götürmek', 'Göteborg',
    'Yarra Valley', 'Gavathas, Lesvos', 'Scunthorpe', 'Penistone', 'cockpit',
    'Dick Shitwell', 'Essex', 'Classic', 'Cuntis', 'Amkor', 'Whorey',
    'escort vessel', 'AM shift', 'top deck', 'Kontraktet är slut',
    'Ibne Karim', 'Damir Kaltak', 'Damir KALTAK', 'Merikapteeni (AMK)',
    'Insinööri AMK, 2019'
  ]
  loop
    perform pg_temp.expect(
      not private.bluedeck_is_objectionable(phrase), 'Refused: ' || phrase
    );
  end loop;
  -- Many people write their name in capital letters.
  foreach phrase in array array['DAMIR KALTAK', 'IBNE KARIM', 'AMK']
  loop
    perform pg_temp.expect(
      private.bluedeck_is_objectionable(phrase)
        and not private.bluedeck_is_objectionable(phrase, true),
      'A name is not read as a name: ' || phrase
    );
  end loop;
  perform pg_temp.expect(
    private.bluedeck_is_objectionable(null) is false,
    'An empty field is refused.'
  );
end;
$words$;

-- A captain who hires, two crew, another captain, a stranger, an administrator.
do $people$
declare
  captain uuid := pg_temp.keep('captain', pg_temp.account('captain', 'Kay Captain'));
  crew uuid := pg_temp.keep('crew', pg_temp.account('crew', 'Cleo Crew'));
  partner uuid := pg_temp.keep('partner', pg_temp.account('crew', 'Pat Partner'));
  stranger uuid := pg_temp.keep('stranger', pg_temp.account('captain', 'Sam Stranger'));
  admin uuid := pg_temp.keep('admin', pg_temp.account('captain', 'Ada Admin'));
begin
  update auth.users
  set raw_app_meta_data = '{"bluedeck_admin": true}'::jsonb
  where id = admin;
  update public.crew_profiles
  set current_position = 'Deckhand', current_positions = array['Deckhand']
  where user_id in (crew, partner);
  perform pg_temp.keep('yacht', pg_temp.yacht(captain, 'M/Y Quiet'));
  perform pg_temp.keep('post', pg_temp.post(captain));
  perform pg_temp.keep('second_post', pg_temp.post(captain));
  perform pg_temp.keep('third_post', pg_temp.post(captain));
end;
$people$;

do $refused_texts$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  own_profile uuid := pg_temp.profile_of(crew);
begin
  perform pg_temp.expect(
    pg_temp.refusal(format(
      'select pg_temp.post(%L, %L, %L)', captain, 'draft',
      'Looking for a deckhand, no fucking beginners please, and nothing else to say.'
    )) = 'BD010',
    'A job post may contain anything.'
  );
  perform pg_temp.expect(
    pg_temp.refusal(format(
      'update public.job_posts set requirements = array[''STCW'', ''no whores''], updated_by = %L where id = %L',
      captain, pg_temp.kept('post')
    )) = 'BD010',
    'A list in a job post is not checked.'
  );
  perform pg_temp.expect(
    pg_temp.refusal(format(
      'select public.bluedeck_submit_job_application_v2(%L, %L, %L, false)',
      pg_temp.kept('post'), crew, 'amk'
    )) = 'BD010',
    'A cover note may contain anything.'
  );
  perform pg_temp.expect(
    pg_temp.refusal(format(
      'update public.crew_profiles set bio = ''Pezevenk'' where id = %L',
      own_profile
    )) = 'BD010'
      and pg_temp.refusal(format(
        'insert into public.crew_experiences (crew_profile_id, yacht_name) values (%L, ''M/Y Bitch'')',
        own_profile
      )) = 'BD010'
      and pg_temp.refusal(format(
        'insert into public.yachts (name, owner_id) values (''Orospu'', %L)',
        captain
      )) = 'BD010',
    'A profile, a CV or a yacht may contain anything.'
  );
  perform pg_temp.expect(
    public.bluedeck_is_name_refused('Orospu')
      and public.bluedeck_is_name_refused('kaltak')
      and not public.bluedeck_is_name_refused('Cleo Crew')
      and not public.bluedeck_is_name_refused('DAMIR KALTAK'),
    'The server cannot check a name.'
  );
  update public.crew_profiles set full_name = 'DAMIR KALTAK'
  where id = own_profile;
  update public.crew_profiles set full_name = 'Cleo Crew'
  where id = own_profile;

  -- A text from earlier does not stop another change.
  set local session_replication_role = replica;
  update public.crew_profiles set bio = 'Old bitch' where id = own_profile;
  set local session_replication_role = origin;
  update public.crew_profiles set location = 'Bodrum' where id = own_profile;
  update public.crew_profiles set bio = '' where id = own_profile;
end;
$refused_texts$;

-- Who stands behind what somebody has in front of them.
do $behind$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  partner uuid := pg_temp.kept('partner');
  stranger uuid := pg_temp.kept('stranger');
  yacht_id uuid := pg_temp.kept('yacht');
  post uuid := pg_temp.kept('post');
  draft uuid := pg_temp.post(captain, 'draft');
  link_id uuid;
  application uuid;
  joint uuid;
  code uuid;
  place uuid;
  person record;
begin
  select * into person from private.bluedeck_person_behind(
    stranger, 'crew', lower(pg_temp.crew_id_of(crew)), null
  );
  perform pg_temp.expect(
    person.person_id = crew
      and person.known_as = jsonb_build_object(
        'kind', 'crew', 'crewId', pg_temp.crew_id_of(crew),
        'position', 'Deckhand'
      ),
    'A Crew ID leads nowhere, or tells the name.'
  );
  update public.crew_profiles
  set notes = '__BLUDECK_FIND_CREW__{"availabilityStatus":"Not available"}'
  where user_id = crew;
  select * into person from private.bluedeck_person_behind(
    stranger, 'crew', pg_temp.crew_id_of(crew), null
  );
  perform pg_temp.expect(
    person.person_id = crew and person.known_as -> 'position' = 'null'::jsonb,
    'Somebody who left Find Crew is described.'
  );
  update public.crew_profiles set notes = null where user_id = crew;

  select * into person
  from private.bluedeck_person_behind(crew, 'job', post::text, null);
  perform pg_temp.expect(
    person.person_id = captain
      and person.known_from = 'job:' || post
      and not person.known_as::text ~ 'Kay',
    'A job post leads nowhere, or names the employer.'
  );
  perform pg_temp.expect(
    not exists (
      select 1 from private.bluedeck_person_behind(crew, 'job', draft::text, null)
    )
      and not exists (
        select 1
        from private.bluedeck_person_behind(crew, 'crew', 'NOBODY01', null)
      )
      and pg_temp.refusal(format(
        'select private.bluedeck_person_behind(%L, ''account'', %L, null)',
        crew, captain
      )) = '22023'
      and pg_temp.refusal(format(
        'select private.bluedeck_person_behind(%L, ''job'', ''x'', null)', crew
      )) = '22P02',
    'Something invisible has somebody behind it.'
  );

  link_id := public.bluedeck_invite_team_couple(crew, pg_temp.crew_id_of(partner));
  perform pg_temp.expect(
    (
      select behind.person_id = partner
        and behind.known_as =
          jsonb_build_object('kind', 'crew', 'crewId', pg_temp.crew_id_of(partner))
      from private.bluedeck_person_behind(crew, 'team', link_id::text, null) as behind
    )
      and (
        select behind.person_id = crew and behind.known_as ->> 'name' = 'Cleo Crew'
        from private.bluedeck_person_behind(partner, 'team', link_id::text, null) as behind
      )
      and not exists (
        select 1
        from private.bluedeck_person_behind(stranger, 'team', link_id::text, null)
      ),
    'A team request names the wrong things.'
  );
  perform public.bluedeck_respond_team_couple(partner, link_id, 1);
  application := (
    select id from public.bluedeck_submit_job_application_v2(post, crew, 'We two', true)
  );
  joint := (
    select id from public.job_application_team_members
    where application_id = application and not is_primary
  );
  perform pg_temp.expect(
    (
      select behind.person_id = crew and behind.known_as ->> 'name' = 'Cleo Crew'
      from private.bluedeck_person_behind(captain, 'application', application::text, null) as behind
    )
      and (
        select behind.person_id = partner
        from private.bluedeck_person_behind(captain, 'application', application::text, joint) as behind
      )
      and not exists (
        select 1
        from private.bluedeck_person_behind(captain, 'application', application::text, gen_random_uuid())
      )
      and not exists (
        select 1
        from private.bluedeck_person_behind(stranger, 'application', application::text, null)
      )
      and not exists (
        select 1
        from private.bluedeck_person_behind(crew, 'application', application::text, null)
      ),
    'An application leads to the wrong person.'
  );

  code := pg_temp.invite(captain, yacht_id, pg_temp.crew_id_of(crew));
  perform pg_temp.expect(
    (
      select behind.person_id = captain and behind.known_as ->> 'name' = 'Kay Captain'
      from private.bluedeck_person_behind(crew, 'invitation', code::text, null) as behind
    )
      and not exists (
        select 1
        from private.bluedeck_person_behind(partner, 'invitation', code::text, null)
      ),
    'An invitation leads to the wrong person.'
  );
  -- Otherwise an invitation would be a way to write to anybody.
  perform pg_temp.expect(
    pg_temp.on_board(yacht_id, crew) = 'invited'
      and (
        select count(*) = 1
          and bool_and(public.bluedeck_open_conversation(
            captain, 'crew_member', membership.id::text, null
          ) ->> 'reason' = 'not_found')
        from public.yacht_crew_memberships as membership
        where membership.crew_profile_id = pg_temp.profile_of(crew)
      ),
    'A captain writes to somebody who was only invited.'
  );
  perform public.bluedeck_decline_crew_invitation(code::text, crew);
  perform pg_temp.expect(
    not exists (
      select 1
      from private.bluedeck_person_behind(crew, 'invitation', code::text, null)
    ),
    'A declined invitation still opens a way to the captain.'
  );

  place := pg_temp.keep('partner_place', pg_temp.board(yacht_id, partner));
  perform pg_temp.expect(
    (
      select behind.person_id = captain
      from private.bluedeck_person_behind(partner, 'captain', yacht_id::text, null) as behind
    )
      and (
        select behind.person_id = partner
        from private.bluedeck_person_behind(captain, 'crew_member', place::text, null) as behind
      )
      and not exists (
        select 1
        from private.bluedeck_person_behind(crew, 'captain', yacht_id::text, null)
      )
      and not exists (
        select 1
        from private.bluedeck_person_behind(stranger, 'crew_member', place::text, null)
      ),
    'Captain and crew of a yacht do not find each other.'
  );
  perform pg_temp.keep('team_application', application);
  perform pg_temp.keep('joint_member', joint);
  perform pg_temp.keep('link', link_id);
end;
$behind$;

-- The employer blocks an applicant.
do $employer_blocks$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  partner uuid := pg_temp.kept('partner');
  stranger uuid := pg_temp.kept('stranger');
  second_post uuid := pg_temp.kept('second_post');
  third_post uuid := pg_temp.kept('third_post');
  -- A yacht to which this person has not declined an invitation before.
  other_yacht uuid := pg_temp.keep('other_yacht', pg_temp.yacht(captain, 'M/Y Second'));
  waiting uuid := pg_temp.apply(crew, second_post);
  hired uuid := pg_temp.apply(crew, pg_temp.post(captain));
  together uuid;
  answer jsonb;
  block_id uuid;
begin
  update public.job_applications set status = 'hired', updated_by = captain
  where id = hired;
  insert into public.saved_crew_profiles (user_id, crew_profile_id)
  values (captain, pg_temp.profile_of(crew)), (stranger, pg_temp.profile_of(crew));
  insert into public.saved_job_posts (user_id, job_post_id)
  values (crew, third_post), (partner, third_post);
  perform pg_temp.expect(
    public.bluedeck_can_apply_to_job(crew, third_post)
      and public.bluedeck_open_account(captain) -> 'blocksPeople' = 'false',
    'The people are apart before anybody blocked.'
  );

  answer := public.bluedeck_block_member(
    captain, 'application', waiting::text, null
  );
  block_id := (answer ->> 'blockId')::uuid;
  perform pg_temp.expect(
    (answer ->> 'ok')::boolean
      and public.bluedeck_block_member(captain, 'application', hired::text, null)
        ->> 'blockId' = block_id::text
      and public.bluedeck_list_blocks(captain) #>> '{0,knownAs,name}' = 'Cleo Crew'
      and jsonb_array_length(public.bluedeck_list_blocks(captain)) = 1
      and public.bluedeck_list_blocks(crew) = '[]'::jsonb,
    'The list of blocked people is wrong: ' || answer::text
  );
  perform pg_temp.expect(
    pg_temp.status_of(waiting) = 'rejected'
      and pg_temp.status_of(pg_temp.kept('team_application')) = 'rejected'
      and pg_temp.status_of(hired) = 'hired',
    'The applications of a blocked person are not closed as they should be.'
  );
  perform pg_temp.expect(
    not exists (
      select 1 from public.saved_crew_profiles where user_id = captain
    )
      and exists (
        select 1 from public.saved_crew_profiles where user_id = stranger
      )
      and not exists (
        select 1 from public.saved_job_posts where user_id = crew
      )
      and exists (
        select 1 from public.saved_job_posts where user_id = partner
      ),
    'The saved lists are not cleaned, or too much is.'
  );
  perform pg_temp.expect(
    not public.bluedeck_can_apply_to_job(crew, third_post)
      and public.bluedeck_can_apply_to_job(partner, third_post)
      and pg_temp.refusal(format('select pg_temp.apply(%L, %L)', crew, third_post))
        = '42501'
      and pg_temp.refusal(format(
        'select pg_temp.invite(%L, %L, %L)',
        captain, other_yacht, pg_temp.crew_id_of(crew)
      )) = 'BD002'
      and pg_temp.refusal(format(
        'select pg_temp.invite(%L, %L, '''', %L)',
        captain, other_yacht, pg_temp.address(crew)
      )) = 'BD002'
      and pg_temp.refusal(format(
        'select public.bluedeck_invite_team_couple(%L, %L)',
        captain, pg_temp.crew_id_of(crew)
      )) = 'BD002'
      and pg_temp.refusal(format(
        'select public.bluedeck_invite_team_couple(%L, %L)',
        crew, pg_temp.crew_id_of(captain)
      )) = '22023',
    'Two people still reach each other across a block.'
  );
  perform pg_temp.expect(
    public.bluedeck_people_to_hide(captain) = jsonb_build_object(
        'crew', jsonb_build_array(crew),
        'employers', jsonb_build_array(crew),
        'exceptJobs', '[]'::jsonb
      )
      and public.bluedeck_people_to_hide(crew) = jsonb_build_object(
        'crew', jsonb_build_array(captain),
        'employers', jsonb_build_array(captain),
        'exceptJobs', '[]'::jsonb
      )
      and public.bluedeck_people_to_hide(stranger) =
        '{"crew": [], "employers": [], "exceptJobs": []}'
      and public.bluedeck_open_account(captain) -> 'blocksPeople' = 'true'
      -- Whoever was blocked does not find out.
      and public.bluedeck_open_account(crew) -> 'blocksPeople' = 'false'
      and public.bluedeck_member_is_out_of_reach(crew, captain)
      and public.bluedeck_member_is_out_of_reach(captain, crew)
      and not public.bluedeck_member_is_out_of_reach(captain, stranger),
    'The lists do not hide the two from each other.'
  );
  perform pg_temp.expect(
    public.bluedeck_find_block(captain, 'crew', pg_temp.crew_id_of(crew), null)
        = block_id
      and public.bluedeck_find_block(crew, 'job', third_post::text, null) is null,
    'A block is shown to the wrong person.'
  );
  perform pg_temp.expect(
    not public.bluedeck_unblock_member(crew, block_id)
      and public.bluedeck_unblock_member(captain, block_id)
      and not public.bluedeck_unblock_member(captain, block_id),
    'A block is ended by the wrong person, or more than once.'
  );
  perform pg_temp.expect(
    public.bluedeck_can_apply_to_job(crew, third_post)
      and public.bluedeck_people_to_hide(crew) -> 'employers' = '[]'
      and public.bluedeck_open_account(captain) -> 'blocksPeople' = 'false',
    'A block does not end.'
  );
  -- Two people applied together: blocking one of them answers both.
  together := (
    select id
    from public.bluedeck_submit_job_application_v2(
      pg_temp.post(captain), crew, 'We two', true
    )
  );
  perform public.bluedeck_block_member(
    captain, 'crew', pg_temp.crew_id_of(partner), null
  );
  perform pg_temp.expect(
    pg_temp.status_of(together) = 'rejected',
    'A joint application survives a block of the second person.'
  );
  delete from private.bluedeck_member_blocks where blocker_user_id = captain;
  perform pg_temp.expect(
    public.bluedeck_block_member(
      captain, 'crew', pg_temp.crew_id_of(captain), null
    ) ->> 'reason' = 'yourself'
      and public.bluedeck_block_member(captain, 'crew', 'NOBODY01', null)
        ->> 'reason' = 'not_found',
    'Somebody can block nobody or themselves.'
  );
end;
$employer_blocks$;

-- An applicant blocks the unnamed employer behind a job post. Nothing the
-- applicant can see may tell that it is a captain known from elsewhere.
do $applicant_blocks$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  stranger uuid := pg_temp.kept('stranger');
  third_post uuid := pg_temp.kept('third_post');
  other_yacht uuid := pg_temp.kept('other_yacht');
  -- The employer turned the first down, hired for the second and is going to
  -- write about the third.
  decided uuid := pg_temp.apply(crew, pg_temp.post(captain));
  hired uuid := pg_temp.apply(crew, pg_temp.post(captain));
  known_post uuid := pg_temp.keep('known_post', pg_temp.post(captain));
  known uuid := pg_temp.keep('known_application', pg_temp.apply(crew, known_post));
  own uuid := pg_temp.apply(crew, third_post);
  code uuid := pg_temp.invite(captain, other_yacht, pg_temp.crew_id_of(crew));
  link_id uuid := public.bluedeck_invite_team_couple(
    captain, pg_temp.crew_id_of(crew)
  );
  chat uuid;
  answer jsonb;
begin
  update public.job_applications set status = 'rejected', updated_by = captain
  where id = decided;
  update public.job_applications set status = 'hired', updated_by = captain
  where id = hired;
  insert into public.saved_crew_profiles (user_id, crew_profile_id)
  values (crew, pg_temp.profile_of(captain)), (captain, pg_temp.profile_of(crew));
  insert into public.saved_job_posts (user_id, job_post_id)
  values (crew, third_post), (crew, known_post);
  chat := (public.bluedeck_open_conversation(
    crew, 'invitation', code::text, null
  ) ->> 'conversationId')::uuid;
  perform pg_temp.expect(
    pg_temp.on_board(other_yacht, crew) = 'invited'
      and pg_temp.say(crew, chat, 'Where is the yacht?') = 'sent'
      and pg_temp.say(captain, chat, 'In Antibes.') = 'sent',
    'An invited person cannot ask the captain.'
  );
  -- Opening the conversation from an application tells nothing. Writing does.
  perform public.bluedeck_open_conversation(
    captain, 'application', known::text, null
  );
  perform pg_temp.expect(
    public.bluedeck_read_conversation(crew, chat) #>> '{about,kind}' = 'yacht'
      and public.bluedeck_read_conversation(captain, chat)
        #>> '{about,applicationId}' = known::text
      and (
        select known_from = 'job:' || known_post
        from private.bluedeck_person_behind(crew, 'job', known_post::text, null)
      )
      and pg_temp.say(captain, chat, 'You applied to me as well.') = 'sent',
    'An employer is named before writing about the job post.'
  );
  perform pg_temp.expect(
    public.bluedeck_read_conversation(crew, chat) #>> '{about,kind}' = 'job'
      and (
        select known_from = 'person' and known_as ->> 'name' = 'Kay Captain'
        from private.bluedeck_person_behind(crew, 'job', known_post::text, null)
      )
      and not exists (
        select 1 from private.bluedeck_known_employers
        where job_post_id <> known_post or user_id <> crew
      ),
    'An employer who wrote about a job post is still unnamed.'
  );

  answer := public.bluedeck_block_member(crew, 'job', third_post::text, null);
  perform pg_temp.expect(
    (answer ->> 'ok')::boolean
      and pg_temp.status_of(own) = 'withdrawn'
      and pg_temp.status_of(decided) = 'withdrawn'
      and pg_temp.status_of(hired) = 'hired'
      and not exists (
        select 1 from private.bluedeck_job_application_member_reservations
        where application_id = own
      )
      and not exists (
        select 1 from public.saved_job_posts
        where user_id = crew and job_post_id <> known_post
      )
      and not exists (
        select 1 from public.saved_crew_profiles where user_id = captain
      )
      and not public.bluedeck_can_apply_to_job(crew, third_post)
      and not public.bluedeck_can_apply_to_job(crew, pg_temp.kept('post')),
    'Blocking an employer leaves something open.'
  );
  -- What the captain wrote about must not change: it would tell that the
  -- captain is also the unnamed employer.
  perform pg_temp.expect(
    pg_temp.status_of(known) = 'submitted'
      and exists (
        select 1 from public.saved_job_posts
        where user_id = crew and job_post_id = known_post
      )
      and public.bluedeck_can_apply_to_job(crew, known_post)
      and public.bluedeck_find_block(crew, 'job', known_post::text, null) is null,
    'A job post that is known to be the captain''s gives the block away.'
  );
  perform pg_temp.expect(
    not public.bluedeck_list_blocks(crew)::text ~ 'Kay'
      and (select status = 'pending' from public.crew_invitations where token = code::text)
      and exists (select 1 from public.crew_team_relationships where id = link_id)
      and exists (select 1 from public.saved_crew_profiles where user_id = crew)
      and pg_temp.say(crew, chat, 'Thank you.') = 'sent'
      and pg_temp.say(captain, chat, 'You are welcome.') = 'sent'
      and public.bluedeck_people_to_hide(crew) = jsonb_build_object(
        'crew', '[]'::jsonb,
        'employers', jsonb_build_array(captain),
        'exceptJobs', jsonb_build_array(known_post)
      )
      and not public.bluedeck_member_is_out_of_reach(crew, captain)
      and public.bluedeck_find_block(crew, 'crew', pg_temp.crew_id_of(captain), null)
        is null
      and public.bluedeck_find_block(crew, 'job', third_post::text, null)::text
        = answer ->> 'blockId',
    'The block gives the employer away.'
  );
  -- The employer does not get through any more, and does not hear why.
  perform public.bluedeck_decline_crew_invitation(code::text, crew);
  delete from public.crew_team_relationships where id = link_id;
  perform pg_temp.expect(
    public.bluedeck_people_to_hide(captain) -> 'crew' = jsonb_build_array(crew)
      and public.bluedeck_member_is_out_of_reach(captain, crew)
      and pg_temp.refusal(format(
        'select pg_temp.invite(%L, %L, %L)',
        captain, pg_temp.yacht(captain, 'M/Y Third'), pg_temp.crew_id_of(crew)
      )) = '22023'
      and pg_temp.refusal(format(
        'select public.bluedeck_invite_team_couple(%L, %L)',
        captain, pg_temp.crew_id_of(crew)
      )) = '22023',
    'A blocked employer still gets through.'
  );
  -- An invitation by another captain is nobody else's business.
  perform pg_temp.invite(
    stranger, pg_temp.yacht(stranger, 'M/Y Fourth'), pg_temp.crew_id_of(crew)
  );
  -- What was begun goes on, or it would tell who was blocked. A new one is
  -- refused, also from an application that the block left as it was.
  perform pg_temp.expect(
    public.bluedeck_open_conversation(
      captain, 'application', decided::text, null
    ) ->> 'reason' = 'not_found'
      and public.bluedeck_open_conversation(
        captain, 'application', hired::text, null
      ) ->> 'conversationId' = chat::text,
    'A conversation ends with a block behind a job post.'
  );
  perform public.bluedeck_clear_conversation(crew, chat);
  perform public.bluedeck_clear_conversation(captain, chat);
  perform pg_temp.expect(
    public.bluedeck_open_conversation(
      captain, 'application', hired::text, null
    ) = '{"ok": false, "reason": "unavailable"}',
    'A blocked employer begins a new conversation.'
  );

  -- From the known post it is a block by name, and that ends everything.
  perform pg_temp.expect(
    public.bluedeck_block_member(crew, 'job', known_post::text, null)
      ->> 'blockId' <> answer ->> 'blockId',
    'A block of a known employer is not one by name.'
  );
  perform pg_temp.expect(
    pg_temp.status_of(known) = 'withdrawn'
      and public.bluedeck_list_blocks(crew)::text ~ 'Kay Captain'
      and not public.bluedeck_can_apply_to_job(crew, known_post)
      and public.bluedeck_people_to_hide(crew) -> 'exceptJobs' = '[]'
      and public.bluedeck_member_is_out_of_reach(crew, captain),
    'A block by name leaves something open.'
  );
  delete from private.bluedeck_member_blocks where blocker_user_id = crew;
end;
$applicant_blocks$;

-- Whoever joined somebody else's application takes both out of it.
do $partner_blocks$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  partner uuid := pg_temp.kept('partner');
  post uuid := pg_temp.post(captain);
  together uuid := (
    select id
    from public.bluedeck_submit_job_application_v2(post, crew, 'We two', true)
  );
begin
  perform public.bluedeck_block_member(partner, 'job', post::text, null);
  perform pg_temp.expect(
    (
      select status = 'withdrawn' and updated_by = crew
      from public.job_applications where id = together
    )
      and not exists (
        select 1 from private.bluedeck_job_application_member_reservations
        where application_id = together
      )
      and public.bluedeck_can_apply_to_job(crew, post)
      and not public.bluedeck_can_apply_to_job(partner, post),
    'A blocked employer still has the application of two people.'
  );
  -- The lock comes with a second look, right where the person is entered.
  perform pg_temp.expect(
    (
      select count(*) = 1
      from pg_trigger
      where tgrelid = 'public.job_application_team_members'::regclass
        and tgfoid = 'private.bluedeck_guard_application_blocks()'::regprocedure
        and tgenabled = 'O'
    ),
    'Nobody looks again when an application is stored.'
  );
  delete from private.bluedeck_member_blocks where blocker_user_id = partner;
end;
$partner_blocks$;

-- By name everything ends: here the invited person blocks the captain.
do $named_block$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  other_yacht uuid := pg_temp.yacht(captain, 'M/Y Fifth');
  code uuid := pg_temp.invite(captain, other_yacht, pg_temp.crew_id_of(crew));
  own_yacht uuid := pg_temp.yacht(captain, 'M/Y Sixth');
  own_code uuid;
  answer jsonb;
begin
  answer := public.bluedeck_block_member(crew, 'invitation', code::text, null);
  perform pg_temp.expect(
    (
      select status = 'declined' and declined_at is not null
      from public.crew_invitations where token = code::text
    )
      and pg_temp.on_board(other_yacht, crew) is null
      and public.bluedeck_list_blocks(crew) #>> '{0,knownAs,name}' = 'Kay Captain',
    'An invitation survives a block.'
  );
  perform public.bluedeck_unblock_member(crew, (answer ->> 'blockId')::uuid);

  own_code := pg_temp.invite(captain, own_yacht, pg_temp.crew_id_of(crew));
  answer := public.bluedeck_block_member(
    captain, 'crew', pg_temp.crew_id_of(crew), null
  );
  perform pg_temp.expect(
    (
      select status = 'revoked' and revoked_by = captain
      from public.crew_invitations where token = own_code::text
    )
      and pg_temp.on_board(own_yacht, crew) is null,
    'An own invitation survives a block.'
  );
  perform public.bluedeck_unblock_member(captain, (answer ->> 'blockId')::uuid);
end;
$named_block$;

do $team_block$
declare
  crew uuid := pg_temp.kept('crew');
  partner uuid := pg_temp.kept('partner');
  answer jsonb;
begin
  answer := public.bluedeck_block_member(
    crew, 'team', pg_temp.kept('link')::text, null
  );
  perform pg_temp.expect(
    (answer ->> 'ok')::boolean
      and not exists (
        select 1 from public.crew_team_relationships
        where id = pg_temp.kept('link')
      )
      and pg_temp.refusal(format(
        'select public.bluedeck_invite_team_couple(%L, %L)',
        partner, pg_temp.crew_id_of(crew)
      )) = '22023',
    'A team survives a block.'
  );
  perform public.bluedeck_unblock_member(crew, (answer ->> 'blockId')::uuid);
end;
$team_block$;

do $messages$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  partner uuid := pg_temp.kept('partner');
  stranger uuid := pg_temp.kept('stranger');
  post uuid := pg_temp.post(captain);
  application uuid := pg_temp.apply(crew, post);
  answer jsonb;
  chat uuid;
  first_id bigint;
  key uuid := gen_random_uuid();
begin
  perform pg_temp.expect(
    pg_temp.refusal(format(
      'select public.bluedeck_open_conversation(%L, ''crew'', %L, null)',
      captain, pg_temp.crew_id_of(crew)
    )) = '22023'
      and pg_temp.refusal(format(
        'select public.bluedeck_open_conversation(%L, ''job'', %L, null)', crew, post
      )) = '22023'
      and pg_temp.refusal(format(
        'select public.bluedeck_open_conversation(%L, null, %L, null)', crew, post
      )) = '22023'
      and public.bluedeck_open_conversation(
        stranger, 'application', application::text, null
      ) ->> 'reason' = 'not_found',
    'Somebody can write out of the blue.'
  );

  answer := public.bluedeck_open_conversation(
    captain, 'application', application::text, null
  );
  chat := (answer ->> 'conversationId')::uuid;
  perform pg_temp.expect(
    public.bluedeck_open_conversation(
      captain, 'application', application::text, null
    ) ->> 'conversationId' = chat::text
      and public.bluedeck_list_conversations(captain) = '[]'::jsonb
      and public.bluedeck_read_conversation(captain, chat) ->> 'name' = 'Cleo Crew'
      and public.bluedeck_read_conversation(captain, chat) -> 'messages' = '[]'::jsonb
      and public.bluedeck_read_conversation(captain, chat) ->> 'state' = 'open'
      and public.bluedeck_read_conversation(captain, chat) #>> '{about,applicationId}'
        = application::text
      and public.bluedeck_list_conversations(crew) = '[]'::jsonb,
    'An empty conversation is not what it should be.'
  );

  perform pg_temp.expect(
    pg_temp.say(captain, chat, E'  Hello Cleo,\r\nare you free in May?  \n', key) = 'sent'
      and pg_temp.say(captain, chat, 'Hello once more', key) = 'sent',
    'A message is not sent.'
  );
  select id into first_id from private.bluedeck_messages where conversation_id = chat;
  perform pg_temp.expect(
    (select count(*) = 1 from private.bluedeck_messages where conversation_id = chat)
      and (
        select body = E'Hello Cleo,\nare you free in May?'
        from private.bluedeck_messages where id = first_id
      ),
    'A repeated message arrived twice, or the text was changed.'
  );
  perform pg_temp.expect(
    public.bluedeck_read_conversation(captain, chat) #>> '{messages,0,key}'
        = key::text
      and public.bluedeck_read_conversation(crew, chat) #> '{messages,0,key}'
        = 'null',
    'The sender does not recognise the own message, or somebody else does.'
  );
  answer := public.bluedeck_list_conversations(crew);
  perform pg_temp.expect(
    jsonb_array_length(answer) = 1
      and answer #>> '{0,name}' = 'Kay Captain'
      and answer #> '{0,unread}' = '1'
      and answer #> '{0,mine}' = 'false'
      and answer #>> '{0,about,kind}' = 'job'
      and answer #> '{0,about,applicationId}' = 'null'
      and public.bluedeck_count_unread_conversations(crew) = 1
      and public.bluedeck_count_unread_conversations(captain) = 0
      and public.bluedeck_list_conversations(captain) #> '{0,unread}' = '0',
    'The list of conversations is wrong: ' || answer::text
  );
  perform public.bluedeck_mark_conversation_read(crew, chat, first_id + 1000000);
  perform pg_temp.expect(
    public.bluedeck_count_unread_conversations(crew) = 0
      and (
        select last_read_message_id = first_id
        from private.bluedeck_conversation_members
        where conversation_id = chat and user_id = crew
      ),
    'Reading is not remembered.'
  );

  perform pg_temp.expect(
    pg_temp.say(crew, chat, 'Yes, from the 2nd.') = 'sent'
      and pg_temp.say(crew, chat, repeat('x', 2000)) = 'sent'
      and pg_temp.refusal(format(
        'select pg_temp.say(%L, %L, %L)', crew, chat, repeat('x', 2001)
      )) = '22023'
      and pg_temp.refusal(format(
        'select pg_temp.say(%L, %L, E'' \n '')', crew, chat
      )) = '22023'
      and pg_temp.refusal(format(
        'select pg_temp.say(%L, %L, ''fuck you'')', crew, chat
      )) = 'BD010',
    'A message has no limits.'
  );
  perform pg_temp.expect(
    pg_temp.say(captain, chat, 'We begin on the 1st.') = 'sent'
      and public.bluedeck_count_unread_conversations(captain) = 1
      and public.bluedeck_list_conversations(captain) #> '{0,unread}' = '2',
    'Whoever writes misses what the other one just wrote.'
  );
  delete from private.bluedeck_messages
  where conversation_id = chat and body = 'We begin on the 1st.';
  answer := public.bluedeck_read_conversation(captain, chat, null, 2);
  perform pg_temp.expect(
    jsonb_array_length(answer -> 'messages') = 2
      and (answer -> 'more')::boolean
      and answer #>> '{messages,0,text}' = 'Yes, from the 2nd.'
      and (
        select older -> 'more' = 'false'
          and older #> '{messages,0,mine}' = 'true'
          and jsonb_array_length(older -> 'messages') = 1
        from public.bluedeck_read_conversation(
          captain, chat, (answer #>> '{messages,0,id}')::bigint, 2
        ) as older
      ),
    'The messages do not come in pages.'
  );

  perform pg_temp.expect(
    public.bluedeck_read_conversation(stranger, chat) ->> 'reason' = 'not_found'
      and pg_temp.say(stranger, chat, 'Hi') = 'not_found'
      and not public.bluedeck_clear_conversation(stranger, chat)
      and public.bluedeck_list_conversations(stranger) = '[]'::jsonb,
    'A stranger takes part in a conversation.'
  );

  -- An opening from somewhere else counts until somebody writes.
  perform public.bluedeck_open_conversation(
    captain, 'application', pg_temp.keep(
      'other_application', pg_temp.apply(crew, pg_temp.post(captain))
    )::text, null
  );
  perform pg_temp.expect(
    public.bluedeck_read_conversation(captain, chat) #>> '{about,applicationId}'
        = pg_temp.kept('other_application')::text
      and pg_temp.say(crew, chat, 'One question about the first job.') = 'sent',
    'A conversation does not show what it was opened from.'
  );
  perform pg_temp.expect(
    public.bluedeck_read_conversation(captain, chat) #>> '{about,applicationId}'
      = application::text,
    'The heading changes although the other person wrote in between.'
  );
  delete from private.bluedeck_messages
  where conversation_id = chat and body = 'One question about the first job.';

  -- Deleting a conversation is one person's own affair until both did.
  perform pg_temp.expect(
    public.bluedeck_clear_conversation(crew, chat),
    'A conversation cannot be deleted.'
  );
  perform pg_temp.expect(
    public.bluedeck_list_conversations(crew) = '[]'::jsonb
      and public.bluedeck_read_conversation(crew, chat) -> 'messages' = '[]'::jsonb
      and jsonb_array_length(public.bluedeck_read_conversation(captain, chat) -> 'messages') = 3
      and pg_temp.say(captain, chat, 'Good, I will call you.') = 'sent',
    'A deleted conversation is not deleted, or for both.'
  );
  perform pg_temp.expect(
    jsonb_array_length(public.bluedeck_read_conversation(crew, chat) -> 'messages') = 1
      and public.bluedeck_list_conversations(crew) #> '{0,unread}' = '1',
    'A deleted conversation does not go on with the next message.'
  );
  perform public.bluedeck_clear_conversation(crew, chat);
  perform public.bluedeck_clear_conversation(captain, chat);
  perform pg_temp.expect(
    not exists (
        select 1 from private.bluedeck_conversations where id = chat
      )
      and not exists (
        select 1 from private.bluedeck_messages where conversation_id = chat
      ),
    'A conversation nobody wants any more stays.'
  );

  -- At most 20 messages a minute.
  chat := (public.bluedeck_open_conversation(
    captain, 'application', application::text, null
  ) ->> 'conversationId')::uuid;
  update private.bluedeck_messages set created_at = now() - interval '5 minutes'
  where sender_user_id = captain;
  for turn in 1..20 loop
    perform pg_temp.expect(
      pg_temp.say(captain, chat, 'Message ' || turn) = 'sent',
      'Message ' || turn || ' was refused.'
    );
  end loop;
  perform pg_temp.expect(
    pg_temp.say(captain, chat, 'One more') = 'too_many',
    'Somebody can write without a limit.'
  );
  update private.bluedeck_messages set created_at = now() - interval '5 minutes'
  where conversation_id = chat;
  perform pg_temp.keep('chat', chat);
  perform pg_temp.keep('application', application);
end;
$messages$;

-- Captain and crew of one yacht write in the same place, whoever begins.
do $on_board$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  partner uuid := pg_temp.kept('partner');
  yacht_id uuid := pg_temp.kept('yacht');
  chat uuid;
begin
  chat := (public.bluedeck_open_conversation(
    partner, 'captain', yacht_id::text, null
  ) ->> 'conversationId')::uuid;
  perform pg_temp.expect(
    pg_temp.say(partner, chat, 'Where do we meet?') = 'sent'
      and public.bluedeck_open_conversation(
        captain, 'crew_member', pg_temp.kept('partner_place')::text, null
      ) ->> 'conversationId' = chat::text,
    'Captain and crew do not meet in one conversation.'
  );
  perform pg_temp.expect(
    public.bluedeck_read_conversation(partner, chat) #>> '{about,name}' = 'M/Y Quiet'
      and public.bluedeck_read_conversation(partner, chat) #> '{about,own}' = 'false'
      and public.bluedeck_read_conversation(captain, chat) #> '{about,own}' = 'true'
      and pg_temp.say(captain, chat, 'At the pier.') = 'sent',
    'Captain and crew cannot write to each other.'
  );
  -- Both still write after the crew member has left.
  update public.yacht_crew_memberships set status = 'inactive'
  where id = pg_temp.kept('partner_place');
  perform pg_temp.expect(
    pg_temp.say(partner, chat, 'Thank you for the season!') = 'sent'
      and public.bluedeck_open_conversation(crew, 'captain', yacht_id::text, null)
        ->> 'reason' = 'not_found',
    'A conversation ends with the place on board.'
  );
  perform pg_temp.keep('deck_chat', chat);
end;
$on_board$;

do $block_in_conversation$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  chat uuid := pg_temp.kept('chat');
  answer jsonb;
  place uuid;
begin
  answer := public.bluedeck_block_member(crew, 'conversation', chat::text, null);
  perform pg_temp.expect(
    pg_temp.status_of(pg_temp.kept('application')) = 'withdrawn'
      and pg_temp.say(crew, chat, 'Hi') = 'blocked'
      and pg_temp.say(captain, chat, 'Hi') = 'unavailable'
      and public.bluedeck_read_conversation(crew, chat) ->> 'state' = 'blocked'
      and public.bluedeck_read_conversation(crew, chat) ->> 'blockId' = answer ->> 'blockId'
      and public.bluedeck_read_conversation(captain, chat) -> 'blockId' = 'null'
      and public.bluedeck_read_conversation(captain, chat) ->> 'state' = 'unavailable'
      and public.bluedeck_find_block(crew, 'conversation', chat::text, null)::text
        = answer ->> 'blockId',
    'Blocked people still write to each other.'
  );
  -- A place on board stays; only writing ends.
  place := pg_temp.board(pg_temp.kept('yacht'), crew);
  perform pg_temp.expect(
    pg_temp.on_board(pg_temp.kept('yacht'), crew) = 'active'
      and public.bluedeck_open_conversation(
        captain, 'crew_member', place::text, null
      ) ->> 'conversationId' = chat::text,
    'A block takes somebody off the yacht.'
  );
  perform public.bluedeck_unblock_member(crew, (answer ->> 'blockId')::uuid);
  perform pg_temp.expect(
    pg_temp.say(crew, chat, 'Hello again') = 'sent'
      and pg_temp.say(captain, chat, 'Welcome back') = 'sent',
    'A block outlives its end.'
  );
  update public.yacht_crew_memberships set status = 'inactive' where id = place;
end;
$block_in_conversation$;

do $reports$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  partner uuid := pg_temp.kept('partner');
  stranger uuid := pg_temp.kept('stranger');
  admin uuid := pg_temp.kept('admin');
  chat uuid := pg_temp.kept('chat');
  third_post uuid := pg_temp.kept('third_post');
  listed jsonb;
  report jsonb;
  opened integer := public.bluedeck_count_open_reports();
begin
  perform pg_temp.expect(
    public.bluedeck_report_member(
      crew, 'job', third_post::text, null, 'fraud', '  Asks for money  '
    ) = '{"ok": true}'
      and public.bluedeck_report_member(
        crew, 'job', third_post::text, null, 'spam', 'Again'
      ) = '{"ok": true}'
      -- The answer was lost, so the same is sent once more.
      and public.bluedeck_report_member(
        crew, 'job', third_post::text, null, 'spam', ' Again '
      ) = '{"ok": true}'
      and public.bluedeck_report_member(
        partner, 'job', third_post::text, null, 'fraud', ''
      ) = '{"ok": true}'
      and public.bluedeck_report_member(
        crew, 'conversation', chat::text, null, 'harassment', ''
      ) = '{"ok": true}'
      and public.bluedeck_report_member(
        captain, 'crew', pg_temp.crew_id_of(crew), null, 'false_information', ''
      ) = '{"ok": true}',
    'A report is refused.'
  );
  perform pg_temp.expect(
    public.bluedeck_count_open_reports() = opened + 5,
    'A report is lost, replaced or counted twice.'
  );
  perform pg_temp.expect(
    public.bluedeck_report_member(
      stranger, 'conversation', chat::text, null, 'spam', ''
    ) ->> 'reason' = 'not_found'
      and public.bluedeck_report_member(
        crew, 'crew', pg_temp.crew_id_of(crew), null, 'spam', ''
      ) ->> 'reason' = 'yourself'
      and pg_temp.refusal(format(
        'select public.bluedeck_report_member(%L, ''job'', %L, null, ''boring'', '''')',
        crew, third_post
      )) = '23514',
    'A report may be about anything.'
  );
  perform pg_temp.expect(
    pg_temp.refusal(format(
      'select public.bluedeck_list_reports_for_admin(%L, ''open'', 10)', captain
    )) = '42501'
      and pg_temp.refusal(format(
        'select public.bluedeck_decide_report(%L, %L, ''no_problem'', '''')',
        captain, gen_random_uuid()
      )) = '42501',
    'Somebody else decides about reports.'
  );

  listed := public.bluedeck_list_reports_for_admin(admin, 'open', 200);
  select entry into report from jsonb_array_elements(listed) as entry
  where entry ->> 'kind' = 'job' and entry ->> 'reporter' = 'Cleo Crew'
    and entry ->> 'reason' = 'fraud';
  perform pg_temp.expect(
    report ->> 'note' = 'Asks for money'
      and report #>> '{content,title}' = 'Deckhand'
      and regexp_count(report #>> '{content,text}', 'who can reach whom') = 1
      and report #>> '{person,name}' = 'Kay Captain'
      and report #>> '{person,email}' = pg_temp.address(captain)
      and report #> '{person,reports}' = '4'
      and report #> '{person,suspended}' = 'false',
    'A report does not say what happened: ' || report::text
  );
  perform set_config('safety.job_report', report ->> 'id', true);
  select entry into report from jsonb_array_elements(listed) as entry
  where entry ->> 'kind' = 'conversation';
  perform pg_temp.expect(
    jsonb_array_length(report #> '{content,messages}') = 22
      and report #>> '{content,messages,21,from}' = 'reported'
      and report #>> '{content,messages,20,from}' = 'reporter'
      and report #>> '{content,messages,20,text}' = 'Hello again',
    'A reported conversation is not kept: ' || report::text
  );
  perform set_config('safety.chat_report', report ->> 'id', true);
  select entry into report from jsonb_array_elements(listed) as entry
  where entry ->> 'kind' = 'crew';
  perform set_config('safety.crew_report', report ->> 'id', true);
end;
$reports$;

-- What the administrator hears about a decision: the reason, or 'done'.
create function pg_temp.decide(
  p_report uuid, p_decision text, p_note text default ''
)
returns text
language sql as $$
  select coalesce(answer ->> 'reason', 'done')
  from public.bluedeck_decide_report(
    pg_temp.kept('admin'), p_report, p_decision, p_note
  ) as answer;
$$;

-- A job post is taken down, for everybody who reported it.
do $job_decision$
declare
  captain uuid := pg_temp.kept('captain');
  third_post uuid := pg_temp.kept('third_post');
  second_post uuid := pg_temp.kept('second_post');
  report_id uuid := pg_temp.kept('job_report');
begin
  perform pg_temp.expect(
    pg_temp.decide(report_id, 'content_removed', 'Asks for money') = 'done',
    'A job post cannot be taken down.'
  );
  perform pg_temp.expect(
    (
      select status = 'closed' and closure_reason = 'removed'
      from public.job_posts where id = third_post
    )
      and (
        select actor_user_id is null and action = 'closed'
        from public.job_post_events where job_post_id = third_post
        order by version desc limit 1
      )
      and (
        select count(*) = 3 from private.bluedeck_reports
        where subject_id = third_post and status = 'closed'
          and outcome = 'content_removed'
          and decided_by = pg_temp.kept('admin')
          and decision_note = 'Asks for money'
      ),
    'A job post is not taken down as it should be.'
  );
  perform pg_temp.expect(
    pg_temp.decide(report_id, 'no_problem') = 'already_decided'
      and pg_temp.decide(report_id, 'lift') = 'not_possible',
    'A decision can be made twice.'
  );
  -- An ordinary closing is still an ordinary closing.
  update public.job_posts
  set status = 'closed', closure_reason = 'filled', updated_by = captain
  where id = second_post;
  perform pg_temp.expect(
    (select closure_reason = 'filled' from public.job_posts where id = second_post),
    'Every closed post counts as taken down.'
  );
end;
$job_decision$;

-- A profile leaves Find Crew and comes back.
do $profile_decision$
declare
  crew uuid := pg_temp.kept('crew');
  report_id uuid := pg_temp.kept('crew_report');
  own_profile text := pg_temp.profile_of(crew)::text;
begin
  perform pg_temp.expect(
    public.bluedeck_public_crew_page()::text ~ own_profile
      and pg_temp.decide(report_id, 'content_removed') = 'done',
    'A profile cannot be hidden.'
  );
  perform pg_temp.expect(
    not public.bluedeck_public_crew_page()::text ~ own_profile
      and public.bluedeck_profile_is_hidden(own_profile::uuid)
      and public.bluedeck_open_account(crew) -> 'profileHidden' = 'true'
      and pg_temp.decide(report_id, 'lift') = 'done',
    'A hidden profile is still shown.'
  );
  perform pg_temp.expect(
    public.bluedeck_public_crew_page()::text ~ own_profile
      and not public.bluedeck_profile_is_hidden(own_profile::uuid)
      and public.bluedeck_open_account(crew) -> 'profileHidden' = 'false'
      and pg_temp.decide(report_id, 'lift') = 'not_possible',
    'A profile does not come back.'
  );
end;
$profile_decision$;

-- A conversation has no content to take down; the account can be stopped.
do $account_decision$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  report_id uuid := pg_temp.kept('chat_report');
  session_id uuid := gen_random_uuid();
  -- The captain also works on somebody else's yacht, and left another one.
  place uuid := pg_temp.board(
    pg_temp.yacht(pg_temp.kept('stranger'), 'M/Y Seventh'), captain
  );
  left_place uuid := pg_temp.board(
    pg_temp.yacht(pg_temp.kept('stranger'), 'M/Y Eighth'), captain
  );
  closed jsonb;
begin
  update public.yacht_crew_memberships
  set start_date = current_date - 40
  where id in (place, left_place);
  update public.yacht_crew_memberships set status = 'inactive'
  where id = left_place;
  -- Left over from an earlier time without an account.
  insert into private.membership_authority_quarantine (
    membership_id, yacht_id, crew_profile_id, prior_status, reason,
    quarantined_at
  )
  select membership.id, membership.yacht_id, membership.crew_profile_id,
    'active', 'active_membership_account_disabled', now() - interval '1 year'
  from public.yacht_crew_memberships as membership
  where membership.id in (place, left_place);
  insert into auth.sessions (id, user_id, created_at, updated_at)
  values (session_id, captain, now(), now());
  -- This whole check runs at one moment; the earlier decisions were earlier.
  update private.bluedeck_reports set decided_at = now() - interval '1 hour'
  where status = 'closed';
  perform pg_temp.expect(
    pg_temp.decide(report_id, 'content_removed') = 'not_possible'
      and public.bluedeck_bearer_session_is_live(captain, session_id)
      and public.bluedeck_public_crew_page()::text
        ~ pg_temp.profile_of(captain)::text
      and pg_temp.decide(report_id, 'account_suspended', repeat('x', 600)) = 'done',
    'An account cannot be suspended.'
  );
  update auth.users
  set encrypted_password = extensions.crypt(
    'Right-Password-1', extensions.gen_salt('bf', 4)
  )
  where id in (captain, crew);
  perform pg_temp.expect(
    public.bluedeck_account_is_suspended(
      upper(pg_temp.address(captain)) || ' ', 'Right-Password-1'
    )
      and not public.bluedeck_account_is_suspended(
        pg_temp.address(captain), 'Wrong-Password-1'
      )
      and not public.bluedeck_account_is_suspended(
        pg_temp.address(crew), 'Right-Password-1'
      )
      and not public.bluedeck_account_is_suspended(
        'nobody@example.invalid', 'Right-Password-1'
      )
      and not public.bluedeck_account_is_suspended(null, null),
    'A suspension is told to the wrong person, or not to the right one.'
  );
  perform pg_temp.expect(
    not public.bluedeck_bearer_session_is_live(captain, session_id)
      and not public.bluedeck_account_is_ready(captain)
      and not exists (select 1 from auth.sessions where user_id = captain)
      and (
        select status = 'inactive' and end_date = current_date
        from public.yacht_crew_memberships where id = place
      )
      and pg_temp.say(crew, pg_temp.kept('chat'), 'Hello?') = 'unavailable'
      and not public.bluedeck_public_crew_page()::text
        ~ pg_temp.profile_of(captain)::text
      and not exists (
        select 1 from public.bluedeck_current_public_job_post_ids(
          (select array_agg(id) from public.job_posts where created_by = captain)
        )
      ),
    'A suspended account goes on.'
  );
  closed := public.bluedeck_list_reports_for_admin(
    pg_temp.kept('admin'), 'closed', 200
  );
  perform pg_temp.expect(
    closed #>> '{0,id}' = report_id::text
      and closed #> '{0,person,suspended}' = 'true'
      and char_length(closed #>> '{0,decisionNote}') = 500,
    'The closed reports are not listed with the latest first.'
  );
  perform pg_temp.expect(
    pg_temp.decide(report_id, 'lift') = 'done', 'A suspension is for ever.'
  );
  perform pg_temp.expect(
    public.bluedeck_account_is_ready(captain)
      and pg_temp.say(crew, pg_temp.kept('chat'), 'Hello!') = 'sent'
      and (
        select lifted_at is not null and outcome = 'account_suspended'
        from private.bluedeck_reports where id = report_id
      ),
    'A suspended account cannot come back.'
  );
  perform pg_temp.expect(
    (
      select status = 'active'
        and start_date = current_date - 40
        and end_date is null
      from public.yacht_crew_memberships where id = place
    )
      and (
        select status = 'inactive'
        from public.yacht_crew_memberships where id = left_place
      )
      and not exists (
        select 1 from private.membership_authority_quarantine
        where membership_id = place
      ),
    'The places on board do not come back with the account, or too many do.'
  );
end;
$account_decision$;

-- Nobody locks the administrator out.
do $administrator$
declare
  admin uuid := pg_temp.kept('admin');
begin
  perform public.bluedeck_report_member(
    pg_temp.kept('crew'), 'crew', pg_temp.crew_id_of(admin), null, 'other', ''
  );
  perform pg_temp.expect(
    pg_temp.decide(
      (select id from private.bluedeck_reports where reported_user_id = admin),
      'account_suspended'
    ) = 'administrator'
      and pg_temp.decide(gen_random_uuid(), 'no_problem') = 'not_found'
      and pg_temp.refusal(format(
        'select pg_temp.decide(%L, ''delete'')', pg_temp.kept('chat_report')
      )) = '22023',
    'A decision is possible that should not be.'
  );
  perform pg_temp.expect(
    public.bluedeck_account_is_ready(admin), 'The administrator is suspended.'
  );
end;
$administrator$;

-- At most 20 reports a day.
do $report_limit$
declare
  stranger uuid := pg_temp.kept('stranger');
  captain uuid := pg_temp.kept('captain');
begin
  insert into private.bluedeck_reports (
    reporter_user_id, reported_user_id, kind, subject_id, reason, content
  )
  select stranger, captain, 'crew', gen_random_uuid(), 'spam', '{}'
  from generate_series(1, 20);
  perform pg_temp.expect(
    public.bluedeck_report_member(
      stranger, 'crew', pg_temp.crew_id_of(captain), null, 'spam', ''
    ) ->> 'reason' = 'too_many',
    'Somebody can report without a limit.'
  );
  delete from private.bluedeck_reports where reporter_user_id = stranger;
end;
$report_limit$;

do $own_data$
declare
  crew uuid := pg_temp.kept('crew');
  captain uuid := pg_temp.kept('captain');
  copy jsonb;
begin
  perform public.bluedeck_block_member(
    crew, 'crew', pg_temp.crew_id_of(pg_temp.kept('stranger')), null
  );
  copy := public.bluedeck_export_account(crew);
  perform pg_temp.expect(
    copy #>> '{account,name}' = 'Cleo Crew'
      and jsonb_array_length(copy -> 'conversations') = 1
      and copy #>> '{conversations,0,with}' = 'Kay Captain'
      and jsonb_array_length(copy #> '{conversations,0,messages}') = 23
      and copy #>> '{conversations,0,messages,22,text}' = 'Hello!'
      and jsonb_array_length(copy -> 'blockedPeople') = 1
      and jsonb_array_length(copy -> 'reports') = 4
      and public.bluedeck_export_account(gen_random_uuid()) is null,
    'The copy of the own data is not complete: ' || copy::text
  );
  perform pg_temp.expect(
    not (public.bluedeck_export_account(captain) -> 'reports')::text ~ 'harassment'
      and public.bluedeck_export_account(pg_temp.kept('stranger')) -> 'blockedPeople'
        = '[]'::jsonb,
    'The copy tells what other people reported or blocked.'
  );
end;
$own_data$;

-- Whoever leaves takes the conversations along, however the account ends.
do $leaving$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  partner uuid := pg_temp.kept('partner');
  chat_report uuid := pg_temp.kept('chat_report');
begin
  delete from public.job_application_events as event
  using public.job_applications as application
  where application.id = event.application_id
    and application.applicant_user_id = crew;
  perform public.bluedeck_delete_account(crew);
  perform pg_temp.expect(
    not exists (
      select 1 from private.bluedeck_conversations where id = pg_temp.kept('chat')
    )
      and exists (
        select 1 from private.bluedeck_conversations
        where id = pg_temp.kept('deck_chat')
      )
      and not exists (
        select 1 from private.bluedeck_member_blocks
        where crew in (blocker_user_id, blocked_user_id)
      )
      and not exists (
        select 1 from private.bluedeck_reports where reported_user_id = crew
      ),
    'Something of a deleted account is left.'
  );
  perform pg_temp.expect(
    (
      select reporter_user_id is null
        and jsonb_array_length(content -> 'messages') = 21
        and not content::text ~ 'reporter|Hello again'
      from private.bluedeck_reports where id = chat_report
    ),
    'A report still shows what a deleted person wrote.'
  );
  delete from auth.users where id = partner;
  perform pg_temp.expect(
    not exists (
      select 1 from private.bluedeck_conversations
      where id = pg_temp.kept('deck_chat')
    )
      and not exists (
        select 1 from private.bluedeck_messages where sender_user_id = captain
      ),
    'A conversation has only one person left.'
  );
end;
$leaving$;

do $nightly$
declare
  captain uuid := pg_temp.kept('captain');
  stranger uuid := pg_temp.kept('stranger');
  admin uuid := pg_temp.kept('admin');
begin
  insert into private.bluedeck_conversations (
    id, started_by, last_message_id, last_message_at, created_at
  )
  values
    ('00000000-0000-4000-8000-0000000000a1', captain, 1, now() - interval '25 months', now() - interval '3 years'),
    ('00000000-0000-4000-8000-0000000000a2', captain, 1, now() - interval '23 months', now() - interval '3 years'),
    ('00000000-0000-4000-8000-0000000000a3', captain, null, null, now() - interval '3 days'),
    ('00000000-0000-4000-8000-0000000000a4', captain, null, null, now()),
    ('00000000-0000-4000-8000-0000000000a5', captain, 1, now(), now());
  insert into private.bluedeck_conversation_members (
    conversation_id, user_id, other_user_id
  )
  values
    ('00000000-0000-4000-8000-0000000000a1', captain, stranger),
    ('00000000-0000-4000-8000-0000000000a2', stranger, captain),
    ('00000000-0000-4000-8000-0000000000a3', captain, admin),
    ('00000000-0000-4000-8000-0000000000a4', admin, captain);
  insert into private.bluedeck_conversation_openings (
    conversation_id, user_id, after_message_id, opened_at
  )
  values
    ('00000000-0000-4000-8000-0000000000a2', stranger, 1, now() - interval '3 days'),
    ('00000000-0000-4000-8000-0000000000a4', admin, 0, now());
  delete from private.bluedeck_reports;
  insert into private.bluedeck_reports (
    reported_user_id, kind, subject_id, reason, content, status, outcome,
    decided_at, lifted_at, note
  )
  values
    (captain, 'crew', gen_random_uuid(), 'spam', '{}', 'closed', 'no_problem', now() - interval '13 months', null, 'old'),
    (captain, 'job', gen_random_uuid(), 'spam', '{}', 'closed', 'content_removed', now() - interval '13 months', null, 'old'),
    (captain, 'crew', gen_random_uuid(), 'spam', '{}', 'closed', 'account_suspended', now() - interval '3 years', now() - interval '13 months', 'old'),
    (captain, 'crew', gen_random_uuid(), 'spam', '{}', 'closed', 'content_removed', now() - interval '13 months', null, 'in force'),
    (captain, 'crew', gen_random_uuid(), 'spam', '{}', 'closed', 'account_suspended', now() - interval '3 years', now() - interval '1 month', 'lately lifted'),
    (captain, 'crew', gen_random_uuid(), 'spam', '{}', 'closed', 'no_problem', now() - interval '11 months', null, 'recent');
  insert into private.bluedeck_reports (
    reported_user_id, kind, subject_id, reason, content, created_at, note
  )
  values (captain, 'crew', gen_random_uuid(), 'spam', '{}', now() - interval '3 years', 'open');

  perform pg_temp.expect(
    private.bluedeck_run_retention_database_phase() -> 'purgedConversations' = '3',
    'The nightly job does not delete the old conversations.'
  );
  perform pg_temp.expect(
    (
      select array_agg(right(id::text, 2) order by id) = array['a2', 'a4']
      from private.bluedeck_conversations where started_by = captain
    )
      and (
        select array_agg(user_id) = array[admin]
        from private.bluedeck_conversation_openings
      )
      and (
        select array_agg(note order by note) =
          array['in force', 'lately lifted', 'open', 'recent']
        from private.bluedeck_reports
      )
      and public.bluedeck_run_retention_database_phase() ? 'purgedChecklists',
    'The nightly job does not end what has to end.'
  );
end;
$nightly$;

rollback;
