-- Transactional check of the shared yacht and its defects and work: who opens
-- it, who may change what, who is told, and what goes when somebody leaves.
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
  select set_config('work.' || p_name, p_value::text, true)::uuid;
$$;

create function pg_temp.kept(p_name text) returns uuid
language sql as $$
  select current_setting('work.' || p_name)::uuid;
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
    'work-' || person_id || '@example.invalid', '', now(), '{}',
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

create function pg_temp.board(p_yacht uuid, p_person uuid) returns uuid
language sql as $$
  insert into public.yacht_crew_memberships (
    yacht_id, crew_profile_id, position, department, status
  )
  values (p_yacht, pg_temp.profile_of(p_person), 'Deckhand', 'Deck', 'active')
  returning id;
$$;

-- The answer to a new entry: its reason, or its number.
create function pg_temp.add(
  p_person uuid, p_work jsonb, p_id uuid default gen_random_uuid()
)
returns text
language sql as $$
  select coalesce(answer ->> 'reason', answer ->> 'number')
  from public.bluedeck_add_work_order(
    p_person, pg_temp.kept('yacht'), p_id,
    '{"kind": "defect", "title": "Pump is leaking"}'::jsonb || p_work
  ) as answer;
$$;

create function pg_temp.change(p_person uuid, p_id uuid, p_change jsonb)
returns text
language sql as $$
  select coalesce(answer ->> 'reason', 'done')
  from public.bluedeck_change_work_order(p_person, p_id, p_change) as answer;
$$;

create function pg_temp.told(p_person uuid) returns text[]
language sql as $$
  select coalesce(array_agg(entry.kind order by entry.kind), '{}')
  from private.bluedeck_notifications as entry
  where entry.user_id = p_person;
$$;

create function pg_temp.photo(p_person uuid, p_work uuid, p_id uuid, p_stored boolean)
returns text
language plpgsql as $$
begin
  if p_stored then
    insert into storage.objects (bucket_id, name, metadata)
    values (
      'yacht-records', pg_temp.kept('yacht') || '/' || p_id || '.webp',
      '{"size": 1000, "mimetype": "image/webp"}'
    )
    on conflict do nothing;
  end if;
  return coalesce(
    public.bluedeck_add_record_photo(p_person, p_id, p_work, 'before')
      ->> 'reason',
    'done'
  );
end;
$$;

do $people$
declare
  captain uuid := pg_temp.keep('captain', pg_temp.account('captain', 'Kay Captain'));
  yacht uuid := pg_temp.keep('yacht', gen_random_uuid());
begin
  perform pg_temp.keep('crew', pg_temp.account('crew', 'Cleo Crew'));
  perform pg_temp.keep('mate', pg_temp.account('crew', 'Max Mate'));
  perform pg_temp.keep('stranger', pg_temp.account('captain', 'Sam Stranger'));
  insert into public.yachts (id, name, owner_id) values (yacht, 'M/Y Work', captain);
  perform pg_temp.keep('place', pg_temp.board(yacht, pg_temp.kept('crew')));
  perform pg_temp.board(yacht, pg_temp.kept('mate'));
end;
$people$;

do $rights$
declare
  callable text;
  hidden text;
begin
  foreach callable in array array[
    'public.bluedeck_open_yacht(uuid,uuid)',
    'public.bluedeck_add_work_order(uuid,uuid,uuid,jsonb)',
    'public.bluedeck_change_work_order(uuid,uuid,jsonb)',
    'public.bluedeck_write_work_note(uuid,uuid,uuid,text)',
    'public.bluedeck_delete_work_order(uuid,uuid)',
    'public.bluedeck_add_record_photo(uuid,uuid,uuid,text)',
    'public.bluedeck_delete_record_photo(uuid,uuid)'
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
    'private.bluedeck_place_on_yacht(uuid,uuid)',
    'private.bluedeck_is_on_board(uuid,uuid)',
    'private.bluedeck_queue_record_photo()',
    'private.bluedeck_note_work_order()',
    'private.bluedeck_note_work_note()'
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
    'public.yacht_work_orders', 'public.yacht_work_notes',
    'public.yacht_record_photos'
  ]
  loop
    perform pg_temp.expect(
      (select relrowsecurity from pg_class where oid = hidden::regclass)
        and has_table_privilege('service_role', hidden, 'select')
        and not has_table_privilege('service_role', hidden, 'insert')
        and not has_table_privilege('service_role', hidden, 'update')
        and not has_table_privilege('service_role', hidden, 'delete')
        and not has_table_privilege('authenticated', hidden, 'select')
        and not has_table_privilege('anon', hidden, 'select'),
      hidden || ' is open to somebody.'
    );
  end loop;
  perform pg_temp.expect(
    (
      select not public and allowed_mime_types = array['image/webp']
      from storage.buckets where id = 'yacht-records'
    ),
    'The photos of the records are public, or anything can be stored there.'
  );
end;
$rights$;

do $opening$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  yacht uuid := pg_temp.kept('yacht');
begin
  perform pg_temp.expect(
    public.bluedeck_open_yacht(captain, yacht) ->> 'place' = 'captain'
      and public.bluedeck_open_yacht(captain, yacht) -> 'membership' = 'null'
      and public.bluedeck_open_yacht(crew, yacht) ->> 'place' = 'crew'
      and public.bluedeck_open_yacht(crew, yacht) #>> '{membership,position}'
        = 'Deckhand'
      and public.bluedeck_open_yacht(crew, yacht) #>> '{yacht,name}'
        = 'M/Y Work'
      and public.bluedeck_open_yacht(pg_temp.kept('stranger'), yacht) is null
      and public.bluedeck_open_yacht(crew, gen_random_uuid()) is null,
    'A yacht opens for the wrong people.'
  );
  perform pg_temp.expect(
    public.bluedeck_open_account(captain) -> 'yachts'
        = jsonb_build_array(jsonb_build_object('id', yacht, 'name', 'M/Y Work'))
      and public.bluedeck_open_account(crew) -> 'yachts'
        = public.bluedeck_open_account(captain) -> 'yachts'
      and public.bluedeck_open_account(pg_temp.kept('stranger')) -> 'yachts'
        = '[]',
    'An account does not know its yachts.'
  );
end;
$opening$;

do $adding$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  mate uuid := pg_temp.kept('mate');
  leak uuid := pg_temp.keep('leak', gen_random_uuid());
  urgent uuid := pg_temp.keep('urgent', gen_random_uuid());
begin
  perform pg_temp.expect(
    pg_temp.add(crew, '{"title": "  Pump is leaking ", "place": "Engine room"}', leak) = '1'
      and pg_temp.add(crew, '{"title": "Once more"}', leak) = '1'
      and pg_temp.add(mate, '{}', leak) = 'not_found'
      and pg_temp.add(crew, '{"priority": "urgent"}', urgent) = '2'
      and pg_temp.add(pg_temp.kept('stranger'), '{}') = 'not_found',
    'A defect is not written down once, or by somebody who is not on board.'
  );
  perform pg_temp.expect(
    (
      select title = 'Pump is leaking' and place = 'Engine room'
        and status = 'open' and priority = 'normal' and created_by = crew
      from public.yacht_work_orders where id = leak
    )
      and pg_temp.told(captain) = array['work_reported', 'work_urgent']
      and pg_temp.told(crew) = '{}',
    'The captain does not hear of a defect.'
  );
  -- The crew takes work on, and does not give it to others.
  perform pg_temp.expect(
    pg_temp.add(crew, jsonb_build_object('assigned_to', pg_temp.profile_of(mate)))
        = 'not_allowed'
      and pg_temp.add(crew, jsonb_build_object('assigned_to', pg_temp.profile_of(crew)))
        = '3'
      and pg_temp.add(
        captain,
        jsonb_build_object('assigned_to', pg_temp.profile_of(pg_temp.kept('stranger')))
      ) = 'person_left'
      and pg_temp.add(
        captain,
        jsonb_build_object(
          'kind', 'work', 'title', 'Polish the rails',
          'assigned_to', pg_temp.profile_of(mate), 'due_date', current_date
        ),
        pg_temp.keep('polish', gen_random_uuid())
      ) = '4',
    'Work goes to the wrong people.'
  );
  perform pg_temp.expect(
    pg_temp.told(mate) = array['work_assigned'],
    'Whoever is to do something does not hear of it.'
  );
end;
$adding$;

do $changing$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  mate uuid := pg_temp.kept('mate');
  leak uuid := pg_temp.kept('leak');
  polish uuid := pg_temp.kept('polish');
begin
  delete from private.bluedeck_notifications;
  perform pg_temp.expect(
    pg_temp.change(mate, leak, '{"title": "Something else"}') = 'not_allowed'
      and pg_temp.change(crew, leak, '{"title": "Bilge pump is leaking"}') = 'done'
      and pg_temp.change(captain, leak, '{"priority": "urgent"}') = 'done'
      and pg_temp.change(pg_temp.kept('stranger'), leak, '{"status": "done"}')
        = 'not_found'
      and pg_temp.change(crew, gen_random_uuid(), '{}') = 'not_found',
    'The wrong people change what was written.'
  );
  -- Taking work on, giving it back, and taking it from nobody else.
  perform pg_temp.expect(
    pg_temp.change(mate, leak, jsonb_build_object('assigned_to', pg_temp.profile_of(mate)))
      = 'done',
    'Nobody can take work on.'
  );
  perform pg_temp.expect(
    pg_temp.change(crew, leak, jsonb_build_object('assigned_to', pg_temp.profile_of(crew)))
        = 'not_allowed'
      and pg_temp.change(crew, leak, '{"assigned_to": null}') = 'not_allowed'
      and pg_temp.change(mate, leak, '{"assigned_to": null}') = 'done'
      and pg_temp.change(captain, leak, jsonb_build_object('assigned_to', pg_temp.profile_of(crew)))
        = 'done',
    'Somebody takes work away from others.'
  );
  perform pg_temp.expect(
    pg_temp.told(crew) = array['work_assigned'] and pg_temp.told(captain) = '{}',
    'The wrong people hear of a change.'
  );

  -- Finished: both who care about it hear of it, and it can be opened again.
  perform pg_temp.expect(
    pg_temp.change(mate, leak, '{"status": "doing"}') = 'done'
      and pg_temp.change(mate, leak, '{"status": "done", "outcome": "New seal"}')
        = 'done',
    'Work cannot be finished.'
  );
  perform pg_temp.expect(
    (
      select status = 'done' and done_by = mate and done_at is not null
        and outcome = 'New seal'
      from public.yacht_work_orders where id = leak
    )
      and pg_temp.told(captain) = array['work_done']
      and pg_temp.told(crew) = array['work_done']
      and pg_temp.told(mate) = '{}',
    'The end of the work is not written down, or nobody hears of it.'
  );
  perform pg_temp.change(captain, leak, '{"status": "open"}');
  perform pg_temp.expect(
    (
      select status = 'open' and done_by is null and done_at is null
        and outcome = ''
      from public.yacht_work_orders where id = leak
    )
      and pg_temp.told(crew) = array['work_assigned']
      and (
        select array_agg(kind order by created_at) = array[
          'priority', 'person', 'person', 'person', 'status', 'status', 'status'
        ]
          and bool_or(body = 'New seal' and facts ->> 'to' = 'done')
        from public.yacht_work_notes where work_order_id = leak
      ),
    'What happened before is forgotten when work is opened again.'
  );

  -- On its day the work is on the phone in the morning, once.
  delete from private.bluedeck_notifications;
  perform private.bluedeck_note_what_is_due();
  perform private.bluedeck_note_what_is_due();
  perform pg_temp.expect(
    pg_temp.told(mate) = array['work_due'] and pg_temp.told(captain) = '{}',
    'Nobody hears of the work of the day.'
  );
  perform pg_temp.change(mate, polish, '{"status": "done"}');
  perform pg_temp.expect(
    pg_temp.told(mate) = '{}', 'Finished work is still due.'
  );
end;
$changing$;

do $notes$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  mate uuid := pg_temp.kept('mate');
  leak uuid := pg_temp.kept('leak');
  note_id uuid := gen_random_uuid();
begin
  delete from private.bluedeck_notifications;
  perform pg_temp.expect(
    public.bluedeck_write_work_note(mate, leak, note_id, ' Seal is ordered ')
        = '{"ok": true}'
      and public.bluedeck_write_work_note(mate, leak, note_id, 'Again')
        = '{"ok": true}'
      and public.bluedeck_write_work_note(
        pg_temp.kept('stranger'), leak, gen_random_uuid(), 'Hi'
      ) ->> 'reason' = 'not_found',
    'A note is refused, or written by somebody who is not on board.'
  );
  perform pg_temp.expect(
    (
      select count(*) = 1 and max(body) = 'Seal is ordered'
      from public.yacht_work_notes where work_order_id = leak and kind = 'note'
    )
      and pg_temp.told(captain) = array['work_noted']
      and pg_temp.told(crew) = array['work_noted']
      and pg_temp.told(mate) = '{}'
      and (
        select facts ->> 'text' = 'Seal is ordered' and facts ->> 'name' = 'Max Mate'
        from private.bluedeck_notifications where user_id = captain
      ),
    'A note does not reach whoever takes part.'
  );
  begin
    perform public.bluedeck_write_work_note(mate, leak, gen_random_uuid(), 'fuck you');
    perform pg_temp.expect(false, 'A note may contain anything.');
  exception when sqlstate 'BD010' then null;
  end;
end;
$notes$;

do $photos$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  mate uuid := pg_temp.kept('mate');
  leak uuid := pg_temp.kept('leak');
  yacht uuid := pg_temp.kept('yacht');
  first uuid := gen_random_uuid();
  second uuid := gen_random_uuid();
begin
  perform pg_temp.expect(
    pg_temp.photo(crew, leak, first, false) = 'file_missing'
      and pg_temp.photo(crew, leak, first, true) = 'done'
      and pg_temp.photo(crew, leak, first, true) = 'done'
      and pg_temp.photo(mate, leak, second, true) = 'done'
      and pg_temp.photo(pg_temp.kept('stranger'), leak, gen_random_uuid(), true)
        = 'not_found',
    'A photo is not added as it should be.'
  );
  perform pg_temp.expect(
    private.bluedeck_stored_file_is_used('yacht-records', yacht || '/' || first || '.webp')
      and not private.bluedeck_stored_file_is_used('yacht-records', yacht || '/x.webp'),
    'The nightly job does not know the photos of the records.'
  );
  perform pg_temp.expect(
    public.bluedeck_delete_record_photo(crew, second) ->> 'reason' = 'not_allowed'
      and public.bluedeck_delete_record_photo(crew, first) = '{"ok": true}'
      and public.bluedeck_delete_record_photo(captain, second) = '{"ok": true}'
      and public.bluedeck_delete_record_photo(captain, second) ->> 'reason'
        = 'not_found',
    'The wrong people delete photos.'
  );
  perform pg_temp.expect(
    (
      select count(*) = 2 from private.bluedeck_storage_deletion_queue
      where bucket_id = 'yacht-records' and reason = 'photo_deleted'
        and object_name in (
          yacht || '/' || first || '.webp', yacht || '/' || second || '.webp'
        )
    ),
    'The file of a deleted photo stays.'
  );
  for number in 1..12 loop
    perform pg_temp.photo(crew, leak, gen_random_uuid(), true);
  end loop;
  perform pg_temp.expect(
    pg_temp.photo(crew, leak, gen_random_uuid(), true) = 'limit',
    'A defect has photos without an end.'
  );
end;
$photos$;

do $leaving$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  mate uuid := pg_temp.kept('mate');
  leak uuid := pg_temp.kept('leak');
  yacht uuid := pg_temp.kept('yacht');
  copied jsonb;
  taken uuid := gen_random_uuid();
begin
  copied := public.bluedeck_export_account(crew);
  perform pg_temp.expect(
    jsonb_array_length(copied -> 'work') = 3
      and copied #>> '{work,2,title}' = 'Bilge pump is leaking'
      and jsonb_array_length(copied -> 'yachtPhotos') = 12
      and copied #>> '{yachtPhotos,0,file,bucket}' = 'yacht-records'
      and public.bluedeck_export_account(mate) #>> '{workNotes,0,message}'
        = 'Seal is ordered',
    'The copy of the own data leaves out the work: ' || copied::text
  );

  -- Whoever leaves the yacht leaves open work to the others.
  perform pg_temp.expect(
    (public.bluedeck_end_yacht_membership(crew, pg_temp.kept('place')) ->> 'ok')::boolean,
    'Somebody cannot leave.'
  );
  perform pg_temp.expect(
    (select assigned_to is null from public.yacht_work_orders where id = leak)
      and pg_temp.change(crew, leak, '{"status": "done"}') = 'not_found'
      and public.bluedeck_open_yacht(crew, yacht) is null,
    'Somebody who left still has a hand in the work.'
  );
  -- And whoever leaves BlueDeck leaves it without a name.
  perform pg_temp.change(captain, leak, jsonb_build_object('assigned_to', pg_temp.profile_of(mate)));
  perform public.bluedeck_delete_account(mate);
  perform public.bluedeck_delete_account(crew);
  perform pg_temp.expect(
    (
      select assigned_to is null and created_by is null
      from public.yacht_work_orders where id = leak
    )
      and exists (
        select 1 from public.yacht_work_notes
        where work_order_id = leak and body = 'Seal is ordered'
          and created_by is null
      ),
    'The yacht loses its records with a person, or keeps the name.'
  );

  -- Deleting an entry takes everything about it along; a number stays given.
  delete from private.bluedeck_storage_deletion_queue where bucket_id = 'yacht-records';
  perform pg_temp.expect(
    public.bluedeck_delete_work_order(captain, leak) = '{"ok": true}'
      and pg_temp.add(captain, '{}', taken) = '5',
    'An entry cannot be deleted, or its number is given out again.'
  );
  perform pg_temp.expect(
    not exists (select 1 from public.yacht_work_notes where work_order_id = leak)
      and (
        select count(*) = 12 from private.bluedeck_storage_deletion_queue
        where bucket_id = 'yacht-records'
      ),
    'Something of a deleted entry is left.'
  );

  -- The yacht goes with all of it.
  perform pg_temp.photo(captain, taken, gen_random_uuid(), true);
  perform public.bluedeck_delete_yacht(captain, yacht, 'M/Y Work');
  perform pg_temp.expect(
    not exists (select 1 from public.yacht_work_orders where yacht_id = yacht)
      and not exists (
        select 1 from storage.objects as stored
        where stored.bucket_id = 'yacht-records'
          and stored.name like yacht || '/%'
          and not exists (
            select 1 from private.bluedeck_storage_deletion_queue as queue
            where queue.storage_object_id = stored.id
          )
      ),
    'The records of a deleted yacht stay.'
  );
end;
$leaving$;

rollback;
