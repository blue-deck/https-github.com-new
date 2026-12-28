-- Transactional check of the limits of checklists and of what stays behind when
-- one of their tasks goes. Isolated rows are rolled back at the end.

begin;

create function pg_temp.expect(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then
    raise exception '%', p_message;
  end if;
end;
$$;

-- The code of the refusal, or "taken".
create function pg_temp.answer_to(p_statement text) returns text
language plpgsql as $$
begin
  execute p_statement;
  return 'taken';
exception when others then
  return sqlstate;
end;
$$;

create function pg_temp.list_of(
  p_yacht uuid,
  p_person uuid,
  p_title text default 'Morning round',
  p_items jsonb default '{"frequency":"one-time"}'
)
returns uuid
language sql as $$
  insert into public.yacht_checklists (
    yacht_id, title, department, checklist_type, assigned_to, items, status
  )
  values (p_yacht, p_title, 'Deck', 'Safety', p_person, p_items, 'open')
  returning id;
$$;

create function pg_temp.task_of(
  p_list uuid,
  p_text text default 'Rinse the deck',
  p_note text default null,
  p_id uuid default gen_random_uuid()
)
returns uuid
language sql as $$
  insert into public.yacht_checklist_items (id, checklist_id, task_text, note)
  values (p_id, p_list, p_text, p_note)
  returning id;
$$;

do $$
declare
  captain uuid := gen_random_uuid();
  crew uuid := gen_random_uuid();
  profile uuid := gen_random_uuid();
  yacht uuid := gen_random_uuid();
  other_yacht uuid := gen_random_uuid();
  photo text := yacht || '/manual-checklist/' || gen_random_uuid()
    || '/before.webp';
  list uuid;
  task uuid;
begin
  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  select
    person.id, 'authenticated', 'authenticated',
    'limits-' || person.id || '@example.invalid', '', now(), '{}',
    jsonb_build_object('role', person.role, 'full_name', person.name),
    now(), now()
  from (values
    (captain, 'captain', 'Limits Captain'), (crew, 'crew', 'Limits Crew')
  ) as person (id, role, name);
  insert into public.crew_profiles (
    id, user_id, public_crew_id, full_name, email, current_position, status
  )
  values (
    profile, crew, 'SMOKE-LIM-' || left(profile::text, 8), 'Limits Crew',
    'limits-' || crew || '@example.invalid', 'Deckhand', 'active'
  );
  insert into public.yachts (id, name, owner_id)
  values (yacht, 'Limits Yacht', captain), (other_yacht, 'Full Yacht', captain);
  insert into public.yacht_crew_memberships (
    yacht_id, crew_profile_id, position, department, status
  )
  values
    (yacht, profile, 'Deckhand', 'Deck', 'active'),
    (other_yacht, profile, 'Deckhand', 'Deck', 'active');

  -- 1. How long and how many ------------------------------------------------

  list := pg_temp.list_of(yacht, profile);
  perform pg_temp.expect(
    pg_temp.answer_to(format(
      'select pg_temp.list_of(%L, %L, %L)', yacht, profile, repeat('x', 513)
    )) = '23514'
      and pg_temp.answer_to(format(
        'select pg_temp.list_of(%L, %L, ''Long'', %L)', yacht, profile,
        jsonb_build_object('blob', repeat('x', 131073))
      )) = '23514'
      and pg_temp.answer_to(format(
        'select pg_temp.task_of(%L, %L)', list, repeat('x', 2001)
      )) = '23514'
      and pg_temp.answer_to(format(
        'select pg_temp.task_of(%L, ''Long'', %L)', list, repeat('x', 16385)
      )) = '23514',
    'nothing in a checklist grows without end'
  );
  perform pg_temp.expect(
    pg_temp.answer_to(format(
      'update public.yacht_checklists set status = ''completed'' where id = %L',
      list
    )) = '23514'
      and pg_temp.answer_to(format(
        'update public.yacht_checklists set completed_at = now() where id = %L',
        list
      )) = '23514'
      and pg_temp.answer_to(format(
        'update public.yacht_checklists set status = ''half done'' '
          || 'where id = %L',
        list
      )) = '23514',
    'a completed checklist says when, an open one does not'
  );

  perform pg_temp.task_of(list, 'Task ' || number)
  from generate_series(1, 200) as number;
  perform pg_temp.expect(
    pg_temp.answer_to(format(
      'select pg_temp.task_of(%L, ''Task 201'')', list
    )) = '54000',
    'a checklist has room for 200 tasks'
  );
  perform pg_temp.list_of(other_yacht, profile, 'Round ' || number)
  from generate_series(1, 250) as number;
  perform pg_temp.expect(
    pg_temp.answer_to(format(
      'select pg_temp.list_of(%L, %L, ''Round 251'')', other_yacht, profile
    )) = '54000',
    'a yacht has room for 250 open checklists'
  );

  -- 2. What a task leaves behind --------------------------------------------

  list := pg_temp.list_of(yacht, profile, 'Evening round');
  task := pg_temp.task_of(list);
  delete from public.yacht_checklist_items where id = task;
  perform pg_temp.expect(
    exists (
      select 1
      from private.bluedeck_checklist_item_tombstones
      where item_id = task and source = 'item-delete'
    )
      and pg_temp.answer_to(format(
        'select pg_temp.task_of(%L, ''Again'', null, %L)', list, task
      )) = '23505',
    'the number of a deleted task is never used again'
  );

  -- 3. A photo that waited for its task -------------------------------------

  insert into storage.objects (bucket_id, name, owner_id, metadata)
  values ('task-photos', photo, captain::text, '{"size": 1000}');
  task := pg_temp.task_of(
    list, 'Check the anchor',
    jsonb_build_object('before_photo_url', photo)::text
  );
  perform pg_temp.expect(
    (
      select array_agg(item_id) = array[task]
      from private.bluedeck_task_photo_bindings
      where object_name = photo
    ),
    'a photo belongs to the task that shows it'
  );
  delete from public.yacht_checklists where id = list;
  perform pg_temp.expect(
    not exists (
      select 1
      from private.bluedeck_task_photo_bindings
      where object_name = photo
    )
      and exists (
        select 1
        from private.bluedeck_checklist_item_tombstones
        where item_id = task
      ),
    'a deleted checklist lets go of its photos'
  );
end;
$$;

rollback;
