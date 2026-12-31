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
    'public.bluedeck_account_is_suspended(text,text)',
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

  for callable in
    select procedure.oid::regprocedure::text
    from pg_proc as procedure
    where procedure.pronamespace = 'private'::regnamespace
      and procedure.proname in (
        'bluedeck_is_objectionable', 'bluedeck_refuse_objectionable_text',
        'bluedeck_person_name', 'bluedeck_are_apart',
        'bluedeck_lock_two_people',
        'bluedeck_person_behind', 'bluedeck_refuse_blocked_pair',
        'bluedeck_guard_invitation_blocks',
        'bluedeck_conversation_state', 'bluedeck_current_opening',
        'bluedeck_conversation_occasion',
        'bluedeck_reported_content',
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
    'private.bluedeck_conversation_openings', 'private.bluedeck_reports'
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
      select count(*) = 17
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

-- A captain with a yacht, two crew, another captain, an administrator.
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
  code uuid;
  place uuid;
  kind text;
begin
  foreach kind in array array['account', 'crew', 'job', 'application', 'team']
  loop
    perform pg_temp.expect(
      pg_temp.refusal(format(
        'select private.bluedeck_person_behind(%L, %L, %L)', crew, kind, captain
      )) = '22023',
      'Something the site does not show has somebody behind it: ' || kind
    );
  end loop;
  perform pg_temp.expect(
    pg_temp.refusal(format(
      'select private.bluedeck_person_behind(%L, ''captain'', ''x'')', crew
    )) = '22P02',
    'A yacht without a number has a captain.'
  );

  code := pg_temp.invite(captain, yacht_id, pg_temp.crew_id_of(crew));
  perform pg_temp.expect(
    (
      select behind.person_id = captain and behind.name = 'Kay Captain'
      from private.bluedeck_person_behind(crew, 'invitation', code::text) as behind
    )
      and not exists (
        select 1
        from private.bluedeck_person_behind(partner, 'invitation', code::text)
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
      from private.bluedeck_person_behind(crew, 'invitation', code::text)
    ),
    'A declined invitation still opens a way to the captain.'
  );

  place := pg_temp.keep('partner_place', pg_temp.board(yacht_id, partner));
  perform pg_temp.expect(
    (
      select behind.person_id = captain
      from private.bluedeck_person_behind(partner, 'captain', yacht_id::text) as behind
    )
      and (
        select behind.person_id = partner and behind.name = 'Pat Partner'
        from private.bluedeck_person_behind(captain, 'crew_member', place::text) as behind
      )
      and not exists (
        select 1
        from private.bluedeck_person_behind(crew, 'captain', yacht_id::text)
      )
      and not exists (
        select 1
        from private.bluedeck_person_behind(stranger, 'crew_member', place::text)
      ),
    'A place on board leads to the wrong person.'
  );
end;
$behind$;

-- A block ends what waits between two people, for both of them.
do $blocks$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  partner uuid := pg_temp.kept('partner');
  other_yacht uuid := pg_temp.keep('other_yacht', pg_temp.yacht(captain, 'M/Y Second'));
  code uuid := pg_temp.invite(captain, other_yacht, pg_temp.crew_id_of(crew));
  own_yacht uuid := pg_temp.yacht(captain, 'M/Y Third');
  own_code uuid;
  answer jsonb;
  block_id uuid;
begin
  perform pg_temp.expect(
    public.bluedeck_open_account(captain) -> 'blocksPeople' = 'false'
      and public.bluedeck_find_block(crew, 'invitation', code::text) is null,
    'The people are apart before anybody blocked.'
  );
  -- The invited person blocks the captain.
  answer := public.bluedeck_block_member(crew, 'invitation', code::text);
  block_id := (answer ->> 'blockId')::uuid;
  perform pg_temp.expect(
    (answer ->> 'ok')::boolean
      and (
        select status = 'declined' and declined_at is not null
        from public.crew_invitations where token = code::text
      )
      and pg_temp.on_board(other_yacht, crew) is null
      and public.bluedeck_list_blocks(crew) #>> '{0,knownAs,name}' = 'Kay Captain'
      and jsonb_array_length(public.bluedeck_list_blocks(crew)) = 1
      and public.bluedeck_list_blocks(captain) = '[]'::jsonb,
    'An invitation survives a block.'
  );
  perform pg_temp.expect(
    -- The captain hears that it does not work, and nothing about the block.
    pg_temp.refusal(format(
      'select pg_temp.invite(%L, %L, %L)',
      captain, own_yacht, pg_temp.crew_id_of(crew)
    )) = '22023'
      and pg_temp.refusal(format(
        'select pg_temp.invite(%L, %L, '''', %L)',
        captain, own_yacht, pg_temp.address(crew)
      )) = '22023'
      and public.bluedeck_open_account(crew) -> 'blocksPeople' = 'true'
      and public.bluedeck_open_account(captain) -> 'blocksPeople' = 'false',
    'Two people still reach each other across a block.'
  );
  perform pg_temp.expect(
    not public.bluedeck_unblock_member(captain, block_id)
      and public.bluedeck_unblock_member(crew, block_id)
      and not public.bluedeck_unblock_member(crew, block_id)
      and public.bluedeck_open_account(crew) -> 'blocksPeople' = 'false',
    'A block is ended by the wrong person, or more than once.'
  );

  -- The captain blocks somebody who is on board and invited to another yacht.
  own_code := pg_temp.invite(captain, own_yacht, pg_temp.crew_id_of(partner));
  answer := public.bluedeck_block_member(
    captain, 'crew_member', pg_temp.kept('partner_place')::text, null
  );
  block_id := (answer ->> 'blockId')::uuid;
  perform pg_temp.expect(
    (
      select status = 'revoked' and revoked_by = captain
      from public.crew_invitations where token = own_code::text
    )
      and pg_temp.on_board(own_yacht, partner) is null
      and pg_temp.on_board(pg_temp.kept('yacht'), partner) = 'active',
    'An own invitation survives a block, or a place on board does not.'
  );
  perform pg_temp.expect(
    pg_temp.refusal(format(
      'select pg_temp.invite(%L, %L, %L)',
      captain, own_yacht, pg_temp.crew_id_of(partner)
    )) = 'BD002'
      and public.bluedeck_block_member(
        captain, 'crew_member', pg_temp.kept('partner_place')::text
      ) ->> 'blockId' = block_id::text
      and jsonb_array_length(public.bluedeck_list_blocks(captain)) = 1
      and public.bluedeck_find_block(
        captain, 'crew_member', pg_temp.kept('partner_place')::text
      ) = block_id
      and public.bluedeck_find_block(
        partner, 'captain', pg_temp.kept('yacht')::text
      ) is null,
    'Whoever blocks is not told so, or somebody else is.'
  );
  perform public.bluedeck_unblock_member(captain, block_id);
  perform pg_temp.expect(
    public.bluedeck_block_member(
      captain, 'captain', pg_temp.kept('yacht')::text
    ) ->> 'ok' = 'false'
      and public.bluedeck_block_member(
        captain, 'crew_member', gen_random_uuid()::text
      ) ->> 'reason' = 'not_found',
    'Somebody can block nobody or themselves.'
  );
end;
$blocks$;

do $messages$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  partner uuid := pg_temp.kept('partner');
  stranger uuid := pg_temp.kept('stranger');
  yacht_id uuid := pg_temp.yacht(captain, 'M/Y Fourth');
  place text := pg_temp.board(yacht_id, crew)::text;
  code uuid;
  answer jsonb;
  chat uuid;
  first_id bigint;
  key uuid := gen_random_uuid();
begin
  perform pg_temp.expect(
    pg_temp.refusal(format(
      'select public.bluedeck_open_conversation(%L, ''crew'', %L)',
      captain, pg_temp.crew_id_of(crew)
    )) = '22023'
      and pg_temp.refusal(format(
        'select public.bluedeck_open_conversation(%L, ''conversation'', %L)',
        crew, yacht_id
      )) = '22023'
      and pg_temp.refusal(format(
        'select public.bluedeck_open_conversation(%L, null, %L)', crew, yacht_id
      )) = '22023'
      and public.bluedeck_open_conversation(
        stranger, 'crew_member', place
      ) ->> 'reason' = 'not_found',
    'Somebody can write out of the blue.'
  );

  answer := public.bluedeck_open_conversation(captain, 'crew_member', place);
  chat := (answer ->> 'conversationId')::uuid;
  perform pg_temp.expect(
    public.bluedeck_open_conversation(
      captain, 'crew_member', place, null
    ) ->> 'conversationId' = chat::text
      and public.bluedeck_list_conversations(captain) = '[]'::jsonb
      and public.bluedeck_read_conversation(captain, chat) ->> 'name' = 'Cleo Crew'
      and public.bluedeck_read_conversation(captain, chat) -> 'messages' = '[]'::jsonb
      and public.bluedeck_read_conversation(captain, chat) ->> 'state' = 'open'
      and public.bluedeck_read_conversation(captain, chat) #>> '{about,name}'
        = 'M/Y Fourth'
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
      and answer #>> '{0,about,kind}' = 'yacht'
      and answer #> '{0,about,own}' = 'false'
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
    captain, 'crew_member',
    pg_temp.board(pg_temp.yacht(captain, 'M/Y Fifth'), crew)::text
  );
  perform pg_temp.expect(
    public.bluedeck_read_conversation(captain, chat) #>> '{about,name}'
        = 'M/Y Fifth'
      and public.bluedeck_read_conversation(crew, chat) #>> '{about,name}'
        = 'M/Y Fourth'
      and pg_temp.say(crew, chat, 'One more thing about the first yacht.')
        = 'sent',
    'A conversation does not show what it was opened from.'
  );
  perform pg_temp.expect(
    public.bluedeck_read_conversation(captain, chat) #>> '{about,name}'
      = 'M/Y Fourth',
    'The heading changes although the other person wrote in between.'
  );
  delete from private.bluedeck_messages
  where conversation_id = chat
    and body = 'One more thing about the first yacht.';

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
  -- Somebody who is invited to another yacht asks the captain in the same place.
  code := pg_temp.invite(
    captain, pg_temp.yacht(captain, 'M/Y Sixth'), pg_temp.crew_id_of(crew)
  );
  chat := (public.bluedeck_open_conversation(
    crew, 'invitation', code::text
  ) ->> 'conversationId')::uuid;
  perform pg_temp.expect(
    public.bluedeck_open_conversation(captain, 'crew_member', place)
      ->> 'conversationId' = chat::text,
    'An invited person and the captain do not meet in one conversation.'
  );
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
  perform set_config('safety.code', code::text, true);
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
    (
      select status = 'declined' from public.crew_invitations
      where token = pg_temp.kept('code')::text
    )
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
  place text := pg_temp.kept('partner_place')::text;
  yacht text := pg_temp.kept('yacht')::text;
  listed jsonb;
  report jsonb;
  opened integer := public.bluedeck_count_open_reports();
begin
  -- Another season on the same yacht.
  update public.yacht_crew_memberships set status = 'active'
  where id = place::uuid;
  perform pg_temp.expect(
    public.bluedeck_report_member(
      partner, 'captain', yacht, null, 'fraud', '  Asks for money  '
    ) = '{"ok": true}'
      and public.bluedeck_report_member(
        partner, 'captain', yacht, null, 'spam', 'Again'
      ) = '{"ok": true}'
      -- The answer was lost, so the same is sent once more.
      and public.bluedeck_report_member(
        partner, 'captain', yacht, null, 'spam', ' Again '
      ) = '{"ok": true}'
      and public.bluedeck_report_member(
        crew, 'conversation', chat::text, null, 'harassment', ''
      ) = '{"ok": true}'
      and public.bluedeck_report_member(
        captain, 'crew_member', place, null, 'false_information', ''
      ) = '{"ok": true}',
    'A report is refused.'
  );
  perform pg_temp.expect(
    public.bluedeck_count_open_reports() = opened + 4,
    'A report is lost, replaced or counted twice.'
  );
  perform pg_temp.expect(
    public.bluedeck_report_member(
      stranger, 'conversation', chat::text, null, 'spam', ''
    ) ->> 'reason' = 'not_found'
      and pg_temp.refusal(format(
        'select public.bluedeck_report_member(%L, ''job'', %L, null, ''spam'', '''')',
        partner, yacht
      )) = '22023'
      and pg_temp.refusal(format(
        'select public.bluedeck_report_member(%L, ''captain'', %L, null, ''boring'', '''')',
        partner, yacht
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
  where entry ->> 'kind' = 'captain' and entry ->> 'reporter' = 'Pat Partner'
    and entry ->> 'reason' = 'fraud';
  perform pg_temp.expect(
    report ->> 'note' = 'Asks for money'
      and report #>> '{person,name}' = 'Kay Captain'
      and report #>> '{person,email}' = pg_temp.address(captain)
      and report #>> '{person,role}' = 'captain'
      and report #> '{person,reports}' = '3'
      and report #> '{person,suspended}' = 'false',
    'A report does not say what happened: ' || report::text
  );
  perform set_config('safety.captain_report', report ->> 'id', true);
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

-- Nothing happened: this answers only what was asked, and only once.
do $no_problem$
declare
  report_id uuid := pg_temp.kept('captain_report');
begin
  perform pg_temp.expect(
    pg_temp.decide(report_id, 'no_problem', 'Looked at it') = 'done'
      and pg_temp.decide(report_id, 'no_problem') = 'already_decided'
      and pg_temp.decide(report_id, 'lift') = 'not_possible',
    'A report cannot be closed, or more than once.'
  );
  perform pg_temp.expect(
    (
        select status = 'closed' and outcome = 'no_problem'
          and decided_by = pg_temp.kept('admin')
          and decision_note = 'Looked at it'
        from private.bluedeck_reports where id = report_id
      )
      and (
        select count(*) = 3 from private.bluedeck_reports
        where status = 'open' and reporter_user_id in (
          pg_temp.kept('crew'), pg_temp.kept('partner'), pg_temp.kept('captain')
        )
      ),
    'A decision about one report closes others with it.'
  );
  -- Taking down belonged to the job board.
  perform pg_temp.expect(
    pg_temp.refusal(format(
      'select pg_temp.decide(%L, ''content_removed'')', pg_temp.kept('chat_report')
    )) = '22023',
    'Something can still be taken down.'
  );
end;
$no_problem$;

-- An account can be stopped, and comes back as it was.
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
    public.bluedeck_bearer_session_is_live(captain, session_id)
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
      -- One suspension answers everybody who reported this person.
      and not exists (
        select 1 from private.bluedeck_reports
        where reported_user_id = captain and status = 'open'
      ),
    'A suspended account goes on.'
  );
  closed := public.bluedeck_list_reports_for_admin(
    pg_temp.kept('admin'), 'closed', 200
  );
  perform pg_temp.expect(
    closed #>> '{0,outcome}' = 'account_suspended'
      and closed #>> '{2,id}' = pg_temp.kept('captain_report')::text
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
  yacht_id uuid;
begin
  yacht_id := pg_temp.yacht(admin, 'M/Y Watch');
  perform pg_temp.board(yacht_id, pg_temp.kept('crew'));
  perform public.bluedeck_report_member(
    pg_temp.kept('crew'), 'captain', yacht_id::text, null, 'other', ''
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
  place uuid := pg_temp.board(pg_temp.yacht(stranger, 'M/Y Ninth'), captain);
begin
  insert into private.bluedeck_reports (
    reporter_user_id, reported_user_id, kind, subject_id, reason, content
  )
  select stranger, captain, 'crew_member', gen_random_uuid(), 'spam', '{}'
  from generate_series(1, 20);
  perform pg_temp.expect(
    public.bluedeck_report_member(
      stranger, 'crew_member', place::text, null, 'spam', ''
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
    crew, 'invitation', pg_temp.invite(
      pg_temp.kept('stranger'),
      pg_temp.yacht(pg_temp.kept('stranger'), 'M/Y Tenth'),
      pg_temp.crew_id_of(crew)
    )::text
  );
  copy := public.bluedeck_export_account(crew);
  perform pg_temp.expect(
    copy #>> '{account,name}' = 'Cleo Crew'
      and jsonb_array_length(copy -> 'conversations') = 1
      and copy #>> '{conversations,0,with}' = 'Kay Captain'
      and jsonb_array_length(copy #> '{conversations,0,messages}') = 23
      and copy #>> '{conversations,0,messages,22,text}' = 'Hello!'
      and jsonb_array_length(copy -> 'blockedPeople') = 1
      and jsonb_array_length(copy -> 'reports') = 2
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
    (captain, 'crew_member', gen_random_uuid(), 'spam', '{}', 'closed', 'no_problem', now() - interval '13 months', null, 'old'),
    (captain, 'crew_member', gen_random_uuid(), 'spam', '{}', 'closed', 'account_suspended', now() - interval '3 years', now() - interval '13 months', 'old'),
    (captain, 'captain', gen_random_uuid(), 'spam', '{}', 'closed', 'account_suspended', now() - interval '13 months', null, 'in force'),
    (captain, 'crew_member', gen_random_uuid(), 'spam', '{}', 'closed', 'account_suspended', now() - interval '3 years', now() - interval '1 month', 'lately lifted'),
    (captain, 'crew_member', gen_random_uuid(), 'spam', '{}', 'closed', 'no_problem', now() - interval '11 months', null, 'recent');
  insert into private.bluedeck_reports (
    reported_user_id, kind, subject_id, reason, content, created_at, note
  )
  values (captain, 'crew_member', gen_random_uuid(), 'spam', '{}', now() - interval '3 years', 'open');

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
