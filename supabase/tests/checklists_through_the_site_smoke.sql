-- Transactional check of what the crew and the captain do with a checklist,
-- as the site does it for them. Isolated rows are rolled back at the end.

begin;

create function pg_temp.expect(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then
    raise exception '%', p_message;
  end if;
end;
$$;

create function pg_temp.as_site() returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('role', 'service_role', true);
end;
$$;

create function pg_temp.as_database() returns void
language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end;
$$;

create function pg_temp.account(p_name text, p_role text) returns uuid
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
    'checklist-' || person_id || '@example.invalid', '', now(), '{}',
    jsonb_build_object('full_name', p_name), now(), now()
  );
  insert into public.marketplace_entitlements (
    user_id, account_role, entitlement_source, posting_status
  )
  values (person_id, p_role, 'self_service', 'enabled')
  on conflict (user_id) do update
  set account_role = excluded.account_role;
  perform public.bluedeck_open_account(person_id);
  return person_id;
end;
$$;

create function pg_temp.profile_of(p_person uuid) returns uuid
language sql as $$
  select id from public.crew_profiles where user_id = p_person;
$$;

create function pg_temp.yacht_of(p_captain uuid, p_name text) returns uuid
language sql as $$
  insert into public.yachts (name, owner_id)
  values (p_name, p_captain)
  returning id;
$$;

create function pg_temp.on_board(p_yacht uuid, p_person uuid) returns uuid
language sql as $$
  insert into public.yacht_crew_memberships (
    yacht_id, crew_profile_id, position, department, status
  )
  values (p_yacht, pg_temp.profile_of(p_person), 'Deckhand', 'Deck', 'active')
  returning id;
$$;

create function pg_temp.photo(p_path text, p_person uuid) returns text
language sql as $$
  insert into storage.objects (id, bucket_id, name, owner_id, metadata)
  values (
    gen_random_uuid(), 'task-photos', p_path, p_person::text,
    '{"size": 1000, "mimetype": "image/webp"}'
  )
  returning name;
$$;

create function pg_temp.note_of(p_task uuid) returns jsonb
language sql as $$
  select note::jsonb from public.yacht_checklist_items where id = p_task;
$$;

create function pg_temp.waiting_to_go() returns text[]
language sql as $$
  select coalesce(array_agg(object_name order by object_name), '{}')
  from private.bluedeck_storage_deletion_queue
  where bucket_id = 'task-photos' and reason = 'unused_file';
$$;

-- What the captain sends, or the code of the refusal.
create function pg_temp.send(
  p_captain uuid,
  p_yacht uuid,
  p_person uuid,
  p_tasks jsonb,
  p_frequency text default 'one-time'
)
returns text
language plpgsql as $$
declare
  created uuid;
  person_id uuid := pg_temp.profile_of(p_person);
begin
  perform pg_temp.as_site();
  created := public.bluedeck_create_checklist(
    p_captain,
    jsonb_build_object(
      'yacht_id', p_yacht,
      'title', '  Morning round  ',
      'department', 'Deck',
      'checklist_type', 'Deck Operations',
      'assigned_to', person_id,
      'due_date', null,
      'recurrence_enabled', p_frequency <> 'one-time',
      'recurrence_time_zone', 'Europe/Istanbul',
      'items', jsonb_build_object(
        'frequency', p_frequency,
        'tasks', (
          select coalesce(jsonb_agg(task ->> 'text'), '[]')
          from jsonb_array_elements(p_tasks) as task
        )
      )
    ),
    p_tasks
  );
  perform pg_temp.as_database();
  return created::text;
exception when others then
  perform pg_temp.as_database();
  return sqlstate;
end;
$$;

grant execute on all functions in schema pg_temp to service_role;

do $$
declare
  kaan uuid := pg_temp.account('Kaan Demir', 'captain');
  olivia uuid := pg_temp.account('Olivia Stone', 'captain');
  elif uuid := pg_temp.account('Elif Sahin', 'crew');
  mert uuid := pg_temp.account('Mert Isik', 'crew');
  yacht uuid := pg_temp.yacht_of(kaan, 'Deniz');
  other_yacht uuid := pg_temp.yacht_of(olivia, 'Boreas');
  stay uuid := pg_temp.on_board(yacht, elif);
  first_task uuid := gen_random_uuid();
  second_task uuid := gen_random_uuid();
  before_path text := yacht || '/manual-checklist/' || gen_random_uuid()
    || '/before.webp';
  list uuid;
  other_list uuid;
  answer jsonb;
  done_at timestamptz;
  template jsonb;
  bad_path text;
begin
  perform pg_temp.on_board(other_yacht, mert);
  perform pg_temp.photo(before_path, kaan);

  -- 1. What the captain sends -----------------------------------------------

  list := pg_temp.send(kaan, yacht, elif, jsonb_build_array(
    jsonb_build_object(
      'id', first_task, 'text', ' Rinse the deck ', 'before_photo', before_path
    ),
    jsonb_build_object('id', second_task, 'text', 'Check the tender'),
    jsonb_build_object('text', 'Close the hatches')
  ));
  perform pg_temp.expect(
    (
      select title = 'Morning round' and status = 'open'
        and completed_at is null and yacht_id = yacht
        and assigned_to = pg_temp.profile_of(elif)
      from public.yacht_checklists
      where id = list
    ),
    'a list is stored as it was sent'
  );
  perform pg_temp.expect(
    (
      select array_agg(task_text order by created_at) = array[
        'Rinse the deck', 'Check the tender', 'Close the hatches'
      ] and not bool_or(completed)
      from public.yacht_checklist_items
      where checklist_id = list
    ),
    'its tasks keep their order'
  );
  perform pg_temp.expect(
    pg_temp.note_of(first_task)
      = jsonb_build_object('before_photo_url', before_path)
      and exists (
        select 1 from private.bluedeck_task_photo_bindings
        where object_name = before_path and item_id = first_task
      ),
    'a task holds on to the photo of its captain'
  );

  perform pg_temp.expect(
    pg_temp.send(olivia, yacht, elif, '[{"text":"Wash"}]') = '42501',
    'another captain sends nothing to this yacht'
  );
  perform pg_temp.expect(
    pg_temp.send(kaan, yacht, mert, '[{"text":"Wash"}]') = '42501',
    'nothing goes to somebody who is not on board'
  );
  perform pg_temp.expect(
    pg_temp.send(kaan, yacht, elif, '[]') = '22023'
      and pg_temp.send(kaan, yacht, elif, (
        select jsonb_agg(jsonb_build_object('text', 'Task ' || number))
        from generate_series(1, 201) as number
      )) = '22023',
    'a list has between 1 and 200 tasks'
  );
  foreach bad_path in array array[
    -- A task shows this photo already.
    before_path,
    -- Nobody stored this one.
    yacht || '/manual-checklist/' || gen_random_uuid() || '/missing.webp',
    pg_temp.photo(
      yacht || '/manual-checklist/' || gen_random_uuid() || '/hers.webp', elif
    ),
    pg_temp.photo(
      other_yacht || '/manual-checklist/' || gen_random_uuid() || '/x.webp',
      kaan
    ),
    pg_temp.photo(yacht || '/' || first_task || '/before.webp', kaan)
  ]
  loop
    perform pg_temp.expect(
      pg_temp.send(kaan, yacht, elif, jsonb_build_array(
        jsonb_build_object('text', 'Wash', 'before_photo', bad_path)
      )) = '42501',
      'a task takes only a new photo of its captain: ' || bad_path
    );
  end loop;
  perform pg_temp.expect(
    (select count(*) from public.yacht_checklists where yacht_id = yacht) = 1,
    'a refused list leaves nothing behind'
  );

  -- 2. What the crew member does --------------------------------------------

  other_list := pg_temp.send(
    kaan, yacht, elif, '[{"text":"Count the fenders"}]'
  );

  perform pg_temp.as_site();
  answer := public.bluedeck_tick_checklist_task(elif, list, first_task, true);
  perform pg_temp.as_database();
  select completed_at into done_at
  from public.yacht_checklist_items where id = first_task;
  perform pg_temp.expect(
    answer ->> 'ok' = 'true'
      and (answer ->> 'completedAt')::timestamptz = done_at
      and (
        select completed and completed_by = elif::text
        from public.yacht_checklist_items where id = first_task
      ),
    'a tick says who did a task and when'
  );
  update public.yacht_checklist_items
  set completed_at = now() - interval '1 hour'
  where id = first_task;
  answer := public.bluedeck_tick_checklist_task(elif, list, first_task, true);
  perform pg_temp.expect(
    (answer ->> 'completedAt')::timestamptz = now() - interval '1 hour',
    'the first tick counts'
  );
  answer := public.bluedeck_tick_checklist_task(elif, list, first_task, false);
  perform pg_temp.expect(
    answer = '{"ok":true,"completedAt":null}'::jsonb
      and (
        select not completed and completed_at is null and completed_by is null
        from public.yacht_checklist_items where id = first_task
      ),
    'a tick can be taken back'
  );

  perform pg_temp.expect(
    public.bluedeck_tick_checklist_task(mert, list, first_task, true)
        ->> 'reason' = 'not_found'
      and public.bluedeck_tick_checklist_task(kaan, list, first_task, true)
        ->> 'reason' = 'not_found'
      and public.bluedeck_tick_checklist_task(null, list, first_task, true)
        ->> 'reason' = 'not_found'
      and public.bluedeck_tick_checklist_task(
        elif, other_list, first_task, true
      ) ->> 'reason' = 'not_found'
      and public.bluedeck_tick_checklist_task(
        elif, list, gen_random_uuid(), true
      ) ->> 'reason' = 'not_found'
      and public.bluedeck_finish_checklist(mert, list) ->> 'reason'
        = 'not_found'
      and public.bluedeck_finish_checklist(elif, gen_random_uuid())
        ->> 'reason' = 'not_found',
    'only the person who got a list works on it'
  );

  -- How a task looks now.
  perform pg_temp.photo(yacht || '/' || first_task || '/after-1.webp', elif);
  perform pg_temp.photo(yacht || '/' || first_task || '/after-2.webp', elif);
  perform pg_temp.as_site();
  answer := public.bluedeck_set_checklist_task_photo(
    elif, list, first_task, yacht || '/' || first_task || '/after-1.webp'
  );
  perform pg_temp.as_database();
  perform pg_temp.expect(
    answer = '{"ok":true}'::jsonb
      and pg_temp.note_of(first_task) = jsonb_build_object(
        'before_photo_url', before_path,
        'after_photo_url', yacht || '/' || first_task || '/after-1.webp'
      )
      and pg_temp.waiting_to_go() = '{}',
    'a task shows both photos'
  );
  perform public.bluedeck_set_checklist_task_photo(
    elif, list, first_task, yacht || '/' || first_task || '/after-1.webp'
  );
  perform pg_temp.expect(
    pg_temp.waiting_to_go() = '{}', 'the same photo sent twice stays'
  );
  perform public.bluedeck_set_checklist_task_photo(
    elif, list, first_task, yacht || '/' || first_task || '/after-2.webp'
  );
  perform pg_temp.expect(
    pg_temp.waiting_to_go()
        = array[yacht || '/' || first_task || '/after-1.webp']
      and pg_temp.note_of(first_task) ->> 'before_photo_url' = before_path
      and pg_temp.note_of(first_task) ->> 'after_photo_url'
        = yacht || '/' || first_task || '/after-2.webp',
    'the photo it replaces goes'
  );

  -- The first version of the site wrote both photos in another way.
  update public.yacht_checklist_items
  set note = jsonb_build_object('photos', jsonb_build_object(
    'before', before_path,
    'after', yacht || '/' || first_task || '/after-2.webp'
  ))::text
  where id = first_task;
  perform pg_temp.photo(yacht || '/' || first_task || '/after-3.webp', elif);
  perform public.bluedeck_set_checklist_task_photo(
    elif, list, first_task, yacht || '/' || first_task || '/after-3.webp'
  );
  perform pg_temp.expect(
    pg_temp.note_of(first_task) = jsonb_build_object(
        'photos', jsonb_build_object('before', before_path),
        'after_photo_url', yacht || '/' || first_task || '/after-3.webp'
      )
      and cardinality(pg_temp.waiting_to_go()) = 2,
    'an older note keeps the photo of the captain'
  );

  foreach bad_path in array array[
    null,
    '',
    before_path,
    yacht || '/' || first_task || '/missing.webp',
    pg_temp.photo(yacht || '/' || first_task || '/his.webp', mert),
    pg_temp.photo(yacht || '/' || second_task || '/hers.webp', elif),
    pg_temp.photo(other_yacht || '/' || first_task || '/hers.webp', elif)
  ]
  loop
    perform pg_temp.expect(
      public.bluedeck_set_checklist_task_photo(
        elif, list, first_task, bad_path
      ) ->> 'reason' = 'file_missing',
      'a photo lies with its task: ' || coalesce(bad_path, 'none')
    );
  end loop;
  perform pg_temp.expect(
    public.bluedeck_set_checklist_task_photo(
      mert, list, first_task, yacht || '/' || first_task || '/his.webp'
    ) ->> 'reason' = 'not_found',
    'nobody else adds a photo'
  );

  -- 3. Handing it back ------------------------------------------------------

  perform public.bluedeck_tick_checklist_task(elif, list, first_task, true);
  perform pg_temp.expect(
    public.bluedeck_finish_checklist(elif, list) ->> 'reason' = 'tasks_left',
    'a list with open tasks is not finished'
  );
  perform public.bluedeck_tick_checklist_task(elif, list, id, true)
  from public.yacht_checklist_items
  where checklist_id = list;
  delete from private.bluedeck_notifications where user_id = kaan;
  perform pg_temp.as_site();
  answer := public.bluedeck_finish_checklist(elif, list);
  perform pg_temp.as_database();
  perform pg_temp.expect(
    answer = '{"ok":true}'::jsonb
      and (
        select status = 'completed' and completed_at = statement_timestamp()
        from public.yacht_checklists where id = list
      )
      and (
        select array_agg(kind) = array['checklist_done']
        from private.bluedeck_notifications where user_id = kaan
      ),
    'a finished list reaches its captain'
  );
  update public.yacht_checklists
  set completed_at = now() - interval '23 hours'
  where id = list;
  perform pg_temp.expect(
    public.bluedeck_finish_checklist(elif, list) = '{"ok":true}'::jsonb
      and (
        select completed_at = now() - interval '23 hours'
        from public.yacht_checklists where id = list
      )
      and (
        select count(*) = 1
        from private.bluedeck_notifications where user_id = kaan
      ),
    'finishing twice changes nothing'
  );
  perform pg_temp.expect(
    public.bluedeck_tick_checklist_task(elif, list, first_task, false)
      ->> 'reason' = 'not_open',
    'a finished list keeps its ticks'
  );
  perform pg_temp.photo(yacht || '/' || second_task || '/late.webp', elif);
  perform pg_temp.expect(
    public.bluedeck_set_checklist_task_photo(
      elif, list, second_task, yacht || '/' || second_task || '/late.webp'
    ) = '{"ok":true}'::jsonb,
    'photos can follow for a day'
  );
  update public.yacht_checklists
  set completed_at = now() - interval '25 hours'
  where id = list;
  perform pg_temp.expect(
    public.bluedeck_set_checklist_task_photo(
      elif, list, second_task, yacht || '/' || second_task || '/late.webp'
    ) ->> 'reason' = 'too_late',
    'and not after it'
  );

  -- 4. A list that repeats --------------------------------------------------

  perform pg_temp.photo(before_path || '2.webp', kaan);
  list := pg_temp.send(
    kaan, yacht, elif,
    jsonb_build_array(jsonb_build_object(
      'id', gen_random_uuid(), 'text', 'Raise the flag',
      'before_photo', before_path || '2.webp'
    )),
    'daily'
  );
  select recurrence_template into template
  from public.yacht_checklists where id = list;
  select id into first_task
  from public.yacht_checklist_items where checklist_id = list;
  perform pg_temp.expect(
    template #>> '{0,task_text}' = 'Raise the flag'
      and template #>> '{0,before_photo_url}' = before_path || '2.webp',
    'a repeating list knows what it hands out next'
  );
  perform pg_temp.expect(
    pg_temp.send(kaan, yacht, elif, '[{"text":"Raise the flag"}]', 'daily')
      = '23505',
    'the same list repeats only once'
  );
  perform pg_temp.photo(yacht || '/' || first_task || '/up.webp', elif);
  perform public.bluedeck_tick_checklist_task(elif, list, first_task, true);
  perform public.bluedeck_set_checklist_task_photo(
    elif, list, first_task, yacht || '/' || first_task || '/up.webp'
  );
  perform public.bluedeck_finish_checklist(elif, list);
  perform pg_temp.expect(
    (
      select recurrence_template = template and recurrence_enabled
        and status = 'completed'
      from public.yacht_checklists where id = list
    ),
    'the work of the crew does not change it'
  );

  -- 5. After the last day on board ------------------------------------------

  perform public.bluedeck_end_yacht_membership(kaan, stay);
  select id into second_task
  from public.yacht_checklist_items where checklist_id = other_list;
  perform pg_temp.photo(yacht || '/' || second_task || '/after.webp', elif);
  perform pg_temp.expect(
    public.bluedeck_tick_checklist_task(elif, other_list, second_task, true)
        ->> 'reason' = 'not_found'
      and public.bluedeck_finish_checklist(elif, other_list)
        ->> 'reason' = 'not_found'
      and public.bluedeck_set_checklist_task_photo(
        elif, other_list, second_task,
        yacht || '/' || second_task || '/after.webp'
      ) ->> 'reason' = 'not_found',
    'the lists stay with the yacht'
  );

  -- 6. Couples and teams ----------------------------------------------------

  insert into public.crew_team_relationships (
    requester_user_id, recipient_user_id, status
  )
  values (elif, mert, 'pending');
  perform pg_temp.expect(
    (
      select array_agg(link) = array['/portal/team']
      from private.bluedeck_notifications
      where user_id = mert and kind = 'team_invited'
    ),
    'a request leads to the page about it'
  );
end;
$$;

-- Nobody but the site calls these functions.
do $$
declare
  signature regprocedure;
begin
  foreach signature in array array[
    'public.bluedeck_tick_checklist_task(uuid,uuid,uuid,boolean)',
    'public.bluedeck_set_checklist_task_photo(uuid,uuid,uuid,text)',
    'public.bluedeck_finish_checklist(uuid,uuid)',
    'public.bluedeck_create_checklist(uuid,jsonb,jsonb)'
  ]::regprocedure[]
  loop
    perform pg_temp.expect(
      has_function_privilege('service_role', signature, 'execute')
        and not has_function_privilege('authenticated', signature, 'execute')
        and not has_function_privilege('anon', signature, 'execute'),
      signature || ' is only for the site'
    );
  end loop;
  perform pg_temp.expect(
    not has_function_privilege(
      'service_role', 'private.bluedeck_lock_own_checklist(uuid,uuid)',
      'execute'
    ),
    'the helper is for the database only'
  );
end;
$$;

rollback;
